from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from decimal import Decimal
import threading

import pytest
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import connections
from django.db.models import Sum
from django.utils import timezone
from rest_framework.test import APIClient

from bookings.models import Booking, Ticket
from bookings.tests.helpers import assert_error_payload
from events.models import Event

User = get_user_model()
VALID_MOBILE = "+919876543210"


def _book_url(event_id: int) -> str:
    return f"/api/events/{event_id}/book"


def _create_boundary_event(code: str, date_time) -> Event:
    return Event.objects.create(
        code=code,
        name="Boundary Timing Show",
        venue="Clockwork Hall",
        category=Event.Category.CONCERT,
        date_time=date_time,
        price=Decimal("50.00"),
        seats_available=10,
    )


@pytest.mark.django_db
def test_use_tz_enabled_and_datetimes_are_timezone_aware(
    user_client, upcoming_event, frozen_now
):
    """USE_TZ=True is enabled and stored event/booking datetimes are timezone-aware."""
    assert settings.USE_TZ is True

    response = user_client.post(
        _book_url(upcoming_event.id),
        {"tickets": 1, "mobile_number": VALID_MOBILE},
        format="json",
    )
    assert response.status_code == 201

    booking = Booking.objects.get(id=response.json()["id"])
    assert timezone.is_aware(upcoming_event.date_time)
    assert timezone.is_aware(booking.booked_at)
    assert booking.booked_at == frozen_now


@pytest.mark.django_db
def test_book_tickets_unauthenticated_returns_401(api_client, upcoming_event):
    """Anonymous users cannot book tickets and receive 401."""
    response = api_client.post(
        _book_url(upcoming_event.id),
        {"tickets": 2, "mobile_number": VALID_MOBILE},
        format="json",
    )

    assert_error_payload(response, 401)
    upcoming_event.refresh_from_db()
    assert upcoming_event.seats_available == 10


@pytest.mark.django_db
def test_book_tickets_unknown_event_returns_404(user_client):
    """Booking for a non-existent event id returns 404."""
    response = user_client.post(
        _book_url(99999),
        {"tickets": 2, "mobile_number": VALID_MOBILE},
        format="json",
    )

    assert_error_payload(response, 404)


@pytest.mark.django_db
def test_book_tickets_success_decreases_seats_and_creates_booking(
    user_client, regular_user, upcoming_event, frozen_now
):
    """Booking valid tickets returns 201, decrements seats, and saves mobile_number & price."""
    response = user_client.post(
        _book_url(upcoming_event.id),
        {"tickets": 3, "mobile_number": "+91 98765-43210"},
        format="json",
    )

    assert response.status_code == 201
    data = response.json()
    assert data["tickets"] == 3
    assert data["mobile_number"] == VALID_MOBILE
    assert Decimal(str(data["total_price"])) == Decimal("150.00")
    assert data["status"] == "confirmed"
    assert "booked_at" in data

    upcoming_event.refresh_from_db()
    assert upcoming_event.seats_available == 7

    booking = Booking.objects.get(id=data["id"])
    assert booking.user == regular_user
    assert booking.event == upcoming_event
    assert booking.tickets == 3
    assert booking.mobile_number == VALID_MOBILE
    assert booking.total_price == Decimal("150.00")
    assert booking.booked_at == frozen_now
    assert booking.status == "confirmed"
    assert len(data["issued_tickets"]) == 3
    codes = [item["ticket_code"] for item in data["issued_tickets"]]
    assert len(set(codes)) == 3
    assert list(
        Ticket.objects.filter(booking=booking).values_list("ticket_number", flat=True)
    ) == [1, 2, 3]


@pytest.mark.django_db
def test_book_two_tickets_creates_two_unique_qr_ticket_codes(
    user_client, upcoming_event
):
    """Buying 2 tickets issues 2 individual tickets with distinct unique codes."""
    response = user_client.post(
        _book_url(upcoming_event.id),
        {"tickets": 2, "mobile_number": VALID_MOBILE},
        format="json",
    )

    assert response.status_code == 201
    issued = response.json()["issued_tickets"]
    assert len(issued) == 2
    assert [t["ticket_number"] for t in issued] == [1, 2]
    assert issued[0]["ticket_code"] != issued[1]["ticket_code"]


@pytest.mark.django_db
@pytest.mark.parametrize(
    "payload",
    [
        {"tickets": 2},
        {"tickets": 2, "mobile_number": ""},
        {"tickets": 2, "mobile_number": "12345"},
        {"tickets": 2, "mobile_number": "not-a-phone"},
    ],
)
def test_book_tickets_missing_or_invalid_mobile_number_returns_400(
    user_client, upcoming_event, payload
):
    """Missing or malformed mobile_number returns 400 and leaves seats unchanged."""
    response = user_client.post(_book_url(upcoming_event.id), payload, format="json")

    assert_error_payload(response, 400)
    upcoming_event.refresh_from_db()
    assert upcoming_event.seats_available == 10
    assert Booking.objects.count() == 0


@pytest.mark.django_db
def test_book_exact_remaining_seats_leaves_zero(user_client, upcoming_event):
    """Booking all remaining seats succeeds and leaves seats_available at 0."""
    response = user_client.post(
        _book_url(upcoming_event.id),
        {"tickets": 10, "mobile_number": VALID_MOBILE},
        format="json",
    )

    assert response.status_code == 201
    upcoming_event.refresh_from_db()
    assert upcoming_event.seats_available == 0


@pytest.mark.django_db
def test_event_price_change_does_not_alter_existing_booking_total_price(
    user_client, upcoming_event
):
    """Updating an event's price after booking preserves the historical booking total_price."""
    response = user_client.post(
        _book_url(upcoming_event.id),
        {"tickets": 2, "mobile_number": VALID_MOBILE},
        format="json",
    )
    assert response.status_code == 201
    booking = Booking.objects.get(id=response.json()["id"])
    assert booking.total_price == Decimal("100.00")

    upcoming_event.price = Decimal("99.00")
    upcoming_event.save()

    booking.refresh_from_db()
    assert booking.total_price == Decimal("100.00")


@pytest.mark.django_db
@pytest.mark.parametrize(
    "payload",
    [
        {"tickets": 0, "mobile_number": VALID_MOBILE},
        {"tickets": -2, "mobile_number": VALID_MOBILE},
        {"tickets": 1.5, "mobile_number": VALID_MOBILE},
        {"tickets": "abc", "mobile_number": VALID_MOBILE},
        {"mobile_number": VALID_MOBILE},
    ],
)
def test_book_tickets_invalid_count_returns_400_and_leaves_seats_unchanged(
    user_client, upcoming_event, payload
):
    """Invalid ticket counts (0, negative, float, non-numeric, missing) return 400."""
    response = user_client.post(_book_url(upcoming_event.id), payload, format="json")

    assert_error_payload(response, 400)
    upcoming_event.refresh_from_db()
    assert upcoming_event.seats_available == 10
    assert Booking.objects.count() == 0


@pytest.mark.django_db
def test_book_tickets_exceeding_available_seats_returns_400(user_client, upcoming_event):
    """Requesting more tickets than seats_available returns 400 and keeps seats intact."""
    response = user_client.post(
        _book_url(upcoming_event.id),
        {"tickets": 11, "mobile_number": VALID_MOBILE},
        format="json",
    )

    assert_error_payload(response, 400)
    upcoming_event.refresh_from_db()
    assert upcoming_event.seats_available == 10
    assert Booking.objects.count() == 0


@pytest.mark.django_db
def test_book_tickets_past_event_returns_400_and_leaves_seats_unchanged(
    user_client, past_event
):
    """Booking tickets for a past event returns 400 and does not alter seats."""
    response = user_client.post(
        _book_url(past_event.id),
        {"tickets": 2, "mobile_number": VALID_MOBILE},
        format="json",
    )

    assert_error_payload(response, 400)
    past_event.refresh_from_db()
    assert past_event.seats_available == 10
    assert Booking.objects.count() == 0


@pytest.mark.django_db
def test_book_tickets_event_starting_one_second_in_future_succeeds(
    user_client, frozen_now
):
    """An event starting 1 second in the future can still be booked."""
    event = _create_boundary_event(
        "EVT-BOUNDARY-FUTURE-1S", frozen_now + timedelta(seconds=1)
    )

    response = user_client.post(
        _book_url(event.id),
        {"tickets": 2, "mobile_number": VALID_MOBILE},
        format="json",
    )

    assert response.status_code == 201
    event.refresh_from_db()
    assert event.seats_available == 8


@pytest.mark.django_db
@pytest.mark.parametrize("offset_seconds", [0, -1])
def test_book_tickets_event_starting_now_or_one_second_ago_returns_400(
    user_client, frozen_now, offset_seconds
):
    """An event starting exactly now (0s) or 1 second in the past (-1s) cannot be booked."""
    event = _create_boundary_event(
        f"EVT-BOUNDARY-{offset_seconds}S",
        frozen_now + timedelta(seconds=offset_seconds),
    )

    response = user_client.post(
        _book_url(event.id),
        {"tickets": 2, "mobile_number": VALID_MOBILE},
        format="json",
    )

    assert_error_payload(response, 400)
    event.refresh_from_db()
    assert event.seats_available == 10
    assert Booking.objects.count() == 0


@pytest.mark.django_db(transaction=True)
def test_concurrent_bookings_cannot_oversell_last_seats():
    """Simultaneous bookings for the last seats never go below zero or oversell."""
    initial_seats = 3
    num_threads = 6
    event = Event.objects.create(
        code="EVT-CONCURRENT-001",
        name="Limited Club Show",
        venue="Small Room",
        category=Event.Category.CONCERT,
        date_time=timezone.now() + timedelta(days=5),
        price=Decimal("30.00"),
        seats_available=initial_seats,
    )
    users = [
        User.objects.create_user(
            username=f"concurrent_user_{idx}",
            email=f"concurrent_{idx}@example.com",
            password="StrongPassword123!",
        )
        for idx in range(num_threads)
    ]

    barrier = threading.Barrier(num_threads, timeout=10)

    def attempt_booking(user):
        client = APIClient()
        client.force_authenticate(user=user)
        try:
            barrier.wait()
            return client.post(
                _book_url(event.id),
                {"tickets": 1, "mobile_number": VALID_MOBILE},
                format="json",
            ).status_code
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=num_threads) as executor:
        status_codes = list(executor.map(attempt_booking, users))

    event.refresh_from_db()
    total_booked = (
        Booking.objects.filter(event=event, status=Booking.Status.CONFIRMED).aggregate(
            total=Sum("tickets")
        )["total"]
        or 0
    )

    assert event.seats_available >= 0
    assert total_booked <= initial_seats
    assert event.seats_available == initial_seats - total_booked
    assert status_codes.count(201) == initial_seats
    assert status_codes.count(400) == num_threads - initial_seats
