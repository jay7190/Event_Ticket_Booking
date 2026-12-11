from datetime import datetime, time
from decimal import Decimal, InvalidOperation

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone
from django.utils.dateparse import parse_date, parse_datetime
from rest_framework.exceptions import NotFound, ValidationError

from config.validators import require_positive_int
from events.models import Event, EventPass

SORT_FIELDS = {
    "date_asc": ("date_time", "id"),
    "price_asc": ("price", "date_time", "id"),
    "price_desc": ("-price", "date_time", "id"),
    "seats_desc": ("-seats_available", "date_time", "id"),
}


def _parse_date(raw_value: str, param_name: str, *, end_of_day: bool) -> datetime:
    """Convert a YYYY-MM-DD or ISO-8601 string into an aware datetime."""
    try:
        dt = parse_datetime(raw_value)
        if dt is not None:
            return dt if timezone.is_aware(dt) else timezone.make_aware(dt)

        date_only = parse_date(raw_value)
        if date_only is not None:
            boundary = time.max if end_of_day else time.min
            return timezone.make_aware(datetime.combine(date_only, boundary))
    except ValueError:
        pass

    raise ValidationError(
        {param_name: f"Invalid date '{raw_value}'. Expected YYYY-MM-DD or ISO-8601 datetime."}
    )


def _parse_price(raw_value: str, param_name: str) -> Decimal:
    """Convert a price query param to a finite Decimal."""
    try:
        price = Decimal(raw_value)
    except (InvalidOperation, ValueError, TypeError):
        raise ValidationError({param_name: f"Invalid price '{raw_value}'. Must be a number."})

    if not price.is_finite():
        raise ValidationError({param_name: f"Invalid price '{raw_value}'. Must be a finite number."})
    return price


def list_upcoming_events():
    """Return future events ordered soonest first."""
    return (
        Event.objects.filter(date_time__gt=timezone.now())
        .prefetch_related("passes")
        .order_by("date_time", "id")
    )


def search_events(params):
    """Filter and sort events using query parameters."""
    sort_key = params.get("sort") or "date_asc"
    if sort_key not in SORT_FIELDS:
        allowed = ", ".join(SORT_FIELDS.keys())
        raise ValidationError({"sort": f"Invalid sort option. Expected one of: {allowed}."})

    qs = Event.objects.prefetch_related("passes").all().order_by(*SORT_FIELDS[sort_key])

    if params.get("name"):
        qs = qs.filter(name__icontains=params["name"])
    if params.get("venue"):
        qs = qs.filter(venue__icontains=params["venue"])
    if params.get("category"):
        qs = qs.filter(category=params["category"])
    if params.get("date_from"):
        qs = qs.filter(date_time__gte=_parse_date(params["date_from"], "date_from", end_of_day=False))
    if params.get("date_to"):
        qs = qs.filter(date_time__lte=_parse_date(params["date_to"], "date_to", end_of_day=True))
    if params.get("min_price"):
        qs = qs.filter(price__gte=_parse_price(params["min_price"], "min_price"))
    if params.get("max_price"):
        qs = qs.filter(price__lte=_parse_price(params["max_price"], "max_price"))

    return qs


def get_event_by_id(event_id: int, *, lock: bool = False) -> Event:
    """Fetch an event by ID, optionally locking the DB row until commit."""
    qs = Event.objects.select_for_update() if lock else Event.objects.prefetch_related("passes")
    try:
        return qs.get(pk=event_id)
    except Event.DoesNotExist:
        raise NotFound("Event not found.")


def _sync_event_passes(event: Event, passes_data) -> None:
    if passes_data is None:
        return

    existing_by_name = {p.name.lower(): p for p in event.passes.all()}
    kept_ids = []

    for item in passes_data:
        existing = existing_by_name.get(item["name"].lower())
        if existing:
            existing.name = item["name"]
            existing.seating_location = item["seating_location"]
            existing.price = item["price"]
            existing.seats_available = item["seats_available"]
            existing.save()
            kept_ids.append(existing.id)
        else:
            created = EventPass.objects.create(event=event, **item)
            kept_ids.append(created.id)

    event.passes.exclude(id__in=kept_ids).delete()


def _save_event(event: Event, passes_data=None) -> Event:
    """Save an event and optional pass tiers inside a transaction."""
    try:
        with transaction.atomic():
            event.save()
            _sync_event_passes(event, passes_data)
            return event
    except IntegrityError:
        raise ValidationError({"code": "An event with this code already exists."})


def create_event(validated_data: dict) -> Event:
    """Create and persist a new event with optional pass tiers."""
    data = dict(validated_data)
    passes_data = data.pop("passes", None)
    return _save_event(Event(**data), passes_data)


def update_event(event: Event, validated_data: dict) -> Event:
    """Update an existing event's fields and optional pass tiers."""
    data = dict(validated_data)
    passes_data = data.pop("passes", None)
    for field, value in data.items():
        setattr(event, field, value)
    return _save_event(event, passes_data)


def delete_event(event: Event) -> None:
    """Delete an event."""
    event.delete()


def add_seats(*, event_id: int, seats: int, pass_id=None) -> Event:
    """Safely add seats to an event (and specific pass tier if supplied) using a row lock."""
    added = require_positive_int(seats, "seats")

    with transaction.atomic():
        event = get_event_by_id(event_id, lock=True)
        if pass_id is not None:
            try:
                event_pass = EventPass.objects.select_for_update().get(pk=pass_id, event=event)
            except EventPass.DoesNotExist:
                raise ValidationError({"pass_id": "Selected pass tier was not found for this event."})
            event_pass.seats_available += added
            event_pass.save(update_fields=["seats_available"])

        event.seats_available += added
        event.save(update_fields=["seats_available"])
        return event


def get_event_summary() -> dict:
    """Return event inventory stats for the admin dashboard."""
    upcoming = Event.objects.filter(date_time__gt=timezone.now())
    total_seats = upcoming.aggregate(total=Sum("seats_available"))["total"] or 0
    return {
        "total_events": Event.objects.count(),
        "upcoming_events": upcoming.count(),
        "sold_out_events": upcoming.filter(seats_available=0).count(),
        "total_seats_available": total_seats,
    }
