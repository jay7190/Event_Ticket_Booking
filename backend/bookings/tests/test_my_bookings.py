from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from bookings.models import Booking
from bookings.tests.helpers import assert_error_payload

MY_BOOKINGS_URL = "/api/bookings/me"


@pytest.mark.django_db
def test_my_bookings_unauthenticated_returns_401(api_client):
    """Anonymous users cannot view bookings and receive 401."""
    response = api_client.get(MY_BOOKINGS_URL)

    assert_error_payload(response, 401)


@pytest.mark.django_db
def test_my_bookings_returns_only_logged_in_users_bookings_newest_first(
    user_client, regular_user, other_user, upcoming_event
):
    """Returns only the authenticated user's bookings, ordered newest first."""
    now = timezone.now()
    older_booking = Booking.objects.create(
        user=regular_user,
        event=upcoming_event,
        tickets=1,
        total_price=Decimal("50.00"),
        status=Booking.Status.CONFIRMED,
    )
    Booking.objects.filter(pk=older_booking.pk).update(
        booked_at=now - timedelta(hours=2)
    )

    Booking.objects.create(
        user=other_user,
        event=upcoming_event,
        tickets=2,
        total_price=Decimal("100.00"),
        status=Booking.Status.CONFIRMED,
    )

    newer_booking = Booking.objects.create(
        user=regular_user,
        event=upcoming_event,
        tickets=3,
        total_price=Decimal("150.00"),
        status=Booking.Status.CONFIRMED,
    )
    Booking.objects.filter(pk=newer_booking.pk).update(booked_at=now)

    response = user_client.get(MY_BOOKINGS_URL)

    assert response.status_code == 200
    returned_ids = [item["id"] for item in response.json()]
    assert returned_ids == [newer_booking.id, older_booking.id]
