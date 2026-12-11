from decimal import Decimal
import uuid

from django.db import transaction
from django.db.models import Count, Sum
from django.utils import timezone
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError

from bookings.models import Booking, Ticket
from config.exceptions import ConflictError
from config.validators import require_positive_int
from events.models import EventPass
from events.services import get_event_by_id


def _ensure_upcoming(event, message: str) -> None:
    """Reject booking or cancellation once an event's start time has passed."""
    if event.date_time <= timezone.now():
        raise ValidationError({"event": message})


def book_tickets(*, user, event_id: int, tickets: int, mobile_number: str = "", pass_id=None) -> Booking:
    """Book tickets for an upcoming event (and optional pass tier) safely using row locks."""
    ticket_count = require_positive_int(tickets, "tickets")
    cleaned_mobile = (mobile_number or "").strip()
    if not cleaned_mobile:
        raise ValidationError({"mobile_number": "Mobile number is required."})

    with transaction.atomic():
        # Lock the event row so simultaneous requests cannot oversell remaining seats.
        event = get_event_by_id(event_id, lock=True)
        _ensure_upcoming(event, "Cannot book tickets for an event that has already started.")

        selected_pass = None
        if pass_id is not None:
            try:
                selected_pass = EventPass.objects.select_for_update().get(pk=pass_id, event=event)
            except EventPass.DoesNotExist:
                raise ValidationError({"pass_id": "Selected pass tier is not valid for this event."})

            if ticket_count > selected_pass.seats_available:
                raise ValidationError(
                    {"tickets": f"Only {selected_pass.seats_available} seats available in {selected_pass.name}."}
                )

            selected_pass.seats_available -= ticket_count
            selected_pass.save(update_fields=["seats_available"])
            unit_price = selected_pass.price
            pass_name = selected_pass.name
            seating_location = selected_pass.seating_location
        else:
            if event.passes.exists():
                raise ValidationError({"pass_id": "Please select a pass tier for this event."})
            if ticket_count > event.seats_available:
                raise ValidationError({"tickets": f"Only {event.seats_available} seats available."})
            unit_price = event.price
            pass_name = ""
            seating_location = ""

        # Keep total event seats synced and snapshot pass price/seating at booking time.
        event.seats_available = max(0, event.seats_available - ticket_count)
        event.save(update_fields=["seats_available"])

        booking = Booking.objects.create(
            user=user,
            event=event,
            event_pass=selected_pass,
            pass_name=pass_name,
            seating_location=seating_location,
            tickets=ticket_count,
            mobile_number=cleaned_mobile,
            total_price=unit_price * ticket_count,
            status=Booking.Status.CONFIRMED,
        )

        # Create one uniquely coded Ticket row per seat so each pass has its own QR code.
        Ticket.objects.bulk_create([
            Ticket(
                booking=booking,
                ticket_number=num,
                ticket_code=f"SP-{booking.id:05d}-{num:02d}-{uuid.uuid4().hex[:6].upper()}",
            )
            for num in range(1, ticket_count + 1)
        ])
        return booking


def list_user_bookings(*, user):
    """Return bookings for the given user, newest first."""
    return (
        Booking.objects.filter(user=user)
        .select_related("event")
        .prefetch_related("tickets_issued")
        .order_by("-booked_at", "-id")
    )


def list_all_bookings(*, event_id=None, status_filter=None):
    """Return all bookings with buyer, event, pass tier, and ticket codes for admins."""
    qs = (
        Booking.objects.select_related("user", "event", "event_pass")
        .prefetch_related("tickets_issued")
        .order_by("-booked_at", "-id")
    )
    if event_id:
        qs = qs.filter(event_id=event_id)
    if status_filter in (Booking.Status.CONFIRMED, Booking.Status.CANCELLED):
        qs = qs.filter(status=status_filter)
    return qs


def cancel_booking(*, user, booking_id: int) -> Booking:
    """Cancel an upcoming booking and return its tickets to the event."""
    with transaction.atomic():
        try:
            booking = Booking.objects.select_for_update().get(pk=booking_id)
        except Booking.DoesNotExist:
            raise NotFound("Booking not found.")

        if booking.user_id != user.id:
            raise PermissionDenied("You can only cancel your own bookings.")

        if booking.status == Booking.Status.CANCELLED:
            raise ConflictError("Booking has already been cancelled.")

        event = get_event_by_id(booking.event_id, lock=True)
        _ensure_upcoming(event, "Cannot cancel a booking after the event has started.")

        if booking.event_pass_id is not None:
            event_pass = EventPass.objects.select_for_update().get(pk=booking.event_pass_id)
            event_pass.seats_available += booking.tickets
            event_pass.save(update_fields=["seats_available"])

        event.seats_available += booking.tickets
        event.save(update_fields=["seats_available"])

        booking.status = Booking.Status.CANCELLED
        booking.save(update_fields=["status"])
        return booking


def get_booking_summary() -> dict:
    """Return confirmed booking totals for the admin dashboard."""
    stats = Booking.objects.filter(status=Booking.Status.CONFIRMED).aggregate(
        confirmed_bookings=Count("id"),
        tickets_sold=Sum("tickets"),
        total_revenue=Sum("total_price"),
    )
    revenue = stats["total_revenue"] or Decimal("0.00")
    return {
        "confirmed_bookings": stats["confirmed_bookings"] or 0,
        "tickets_sold": stats["tickets_sold"] or 0,
        "total_revenue": f"{revenue:.2f}",
    }
