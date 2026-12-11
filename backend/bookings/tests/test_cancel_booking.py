from datetime import timedelta
from decimal import Decimal

import pytest

from bookings.models import Booking
from bookings.tests.helpers import assert_error_payload
from events.models import Event


def _cancel_url(booking_id: int) -> str:
    return f"/api/bookings/{booking_id}/cancel"


def _create_boundary_booking(user, code: str, date_time) -> tuple[Event, Booking]:
    event = Event.objects.create(
        code=code,
        name="Boundary Cancel Show",
        venue="Clockwork Hall",
        category=Event.Category.CONCERT,
        date_time=date_time,
        price=Decimal("50.00"),
        seats_available=8,
    )
    booking = Booking.objects.create(
        user=user,
        event=event,
        tickets=2,
        total_price=Decimal("100.00"),
        status=Booking.Status.CONFIRMED,
    )
    return event, booking


@pytest.mark.django_db
def test_cancel_booking_unauthenticated_returns_401(api_client, regular_user, upcoming_event):
    """Anonymous requests to cancel a booking return 401."""
    booking = Booking.objects.create(
        user=regular_user,
        event=upcoming_event,
        tickets=2,
        total_price=Decimal("100.00"),
        status=Booking.Status.CONFIRMED,
    )

    response = api_client.post(_cancel_url(booking.id))

    assert_error_payload(response, 401)
    booking.refresh_from_db()
    assert booking.status == Booking.Status.CONFIRMED


@pytest.mark.django_db
def test_cancel_booking_owner_cancels_and_returns_seats(
    user_client, regular_user, upcoming_event
):
    """Owner can cancel an upcoming booking, marking it cancelled and restoring seats."""
    upcoming_event.seats_available = 7
    upcoming_event.save()
    booking = Booking.objects.create(
        user=regular_user,
        event=upcoming_event,
        tickets=3,
        total_price=Decimal("150.00"),
        status=Booking.Status.CONFIRMED,
    )

    response = user_client.post(_cancel_url(booking.id))

    assert response.status_code == 200
    assert response.json()["status"] == Booking.Status.CANCELLED
    booking.refresh_from_db()
    assert booking.status == Booking.Status.CANCELLED
    upcoming_event.refresh_from_db()
    assert upcoming_event.seats_available == 10


@pytest.mark.django_db
def test_cancel_booking_other_user_is_rejected(
    other_user_client, regular_user, upcoming_event
):
    """A different user cannot cancel someone else's booking (403 or 404)."""
    upcoming_event.seats_available = 8
    upcoming_event.save()
    booking = Booking.objects.create(
        user=regular_user,
        event=upcoming_event,
        tickets=2,
        total_price=Decimal("100.00"),
        status=Booking.Status.CONFIRMED,
    )

    response = other_user_client.post(_cancel_url(booking.id))

    assert_error_payload(response, (403, 404))
    booking.refresh_from_db()
    assert booking.status == Booking.Status.CONFIRMED
    upcoming_event.refresh_from_db()
    assert upcoming_event.seats_available == 8


@pytest.mark.django_db
def test_cancel_booking_non_owner_admin_cannot_cancel(
    admin_client, regular_user, upcoming_event
):
    """Even an admin who did not make the booking cannot cancel it."""
    upcoming_event.seats_available = 8
    upcoming_event.save()
    booking = Booking.objects.create(
        user=regular_user,
        event=upcoming_event,
        tickets=2,
        total_price=Decimal("100.00"),
        status=Booking.Status.CONFIRMED,
    )

    response = admin_client.post(_cancel_url(booking.id))

    assert_error_payload(response, (403, 404))
    booking.refresh_from_db()
    assert booking.status == Booking.Status.CONFIRMED
    upcoming_event.refresh_from_db()
    assert upcoming_event.seats_available == 8


@pytest.mark.django_db
def test_cancel_booking_after_event_started_returns_400(
    user_client, regular_user, past_event
):
    """Cancelling a booking whose event has already started returns 400."""
    past_event.seats_available = 8
    past_event.save()
    booking = Booking.objects.create(
        user=regular_user,
        event=past_event,
        tickets=2,
        total_price=Decimal("80.00"),
        status=Booking.Status.CONFIRMED,
    )

    response = user_client.post(_cancel_url(booking.id))

    assert_error_payload(response, 400)
    booking.refresh_from_db()
    assert booking.status == Booking.Status.CONFIRMED
    past_event.refresh_from_db()
    assert past_event.seats_available == 8


@pytest.mark.django_db
def test_cancel_booking_one_second_before_event_starts_succeeds(
    user_client, regular_user, frozen_now
):
    """Cancelling a booking 1 second before the event starts succeeds and restores seats."""
    event, booking = _create_boundary_booking(
        regular_user,
        "EVT-CANCEL-FUTURE-1S",
        frozen_now + timedelta(seconds=1),
    )

    response = user_client.post(_cancel_url(booking.id))

    assert response.status_code == 200
    booking.refresh_from_db()
    assert booking.status == Booking.Status.CANCELLED
    event.refresh_from_db()
    assert event.seats_available == 10


@pytest.mark.django_db
@pytest.mark.parametrize("offset_seconds", [0, -1])
def test_cancel_booking_at_or_one_second_after_start_returns_400(
    user_client, regular_user, frozen_now, offset_seconds
):
    """Cancelling at exact start time (0s) or 1 second after (-1s) returns 400."""
    event, booking = _create_boundary_booking(
        regular_user,
        f"EVT-CANCEL-{offset_seconds}S",
        frozen_now + timedelta(seconds=offset_seconds),
    )

    response = user_client.post(_cancel_url(booking.id))

    assert_error_payload(response, 400)
    booking.refresh_from_db()
    assert booking.status == Booking.Status.CONFIRMED
    event.refresh_from_db()
    assert event.seats_available == 8


@pytest.mark.django_db
def test_cancel_booking_twice_is_rejected_without_double_refunding_seats(
    user_client, regular_user, upcoming_event
):
    """Cancelling an already-cancelled booking returns 400/409 and does not re-add seats."""
    upcoming_event.seats_available = 7
    upcoming_event.save()
    booking = Booking.objects.create(
        user=regular_user,
        event=upcoming_event,
        tickets=3,
        total_price=Decimal("150.00"),
        status=Booking.Status.CONFIRMED,
    )

    first_response = user_client.post(_cancel_url(booking.id))
    assert first_response.status_code == 200

    second_response = user_client.post(_cancel_url(booking.id))

    assert_error_payload(second_response, (400, 409))
    upcoming_event.refresh_from_db()
    assert upcoming_event.seats_available == 10


@pytest.mark.django_db
def test_cancel_booking_unknown_id_returns_404(user_client):
    """Cancelling a non-existent booking ID returns 404."""
    response = user_client.post(_cancel_url(99999))

    assert_error_payload(response, 404)
