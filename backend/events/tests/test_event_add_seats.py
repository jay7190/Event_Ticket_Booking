import pytest

from events.tests.helpers import assert_error_payload


def _add_seats_url(event_id: int) -> str:
    return f"/api/events/{event_id}/add-seats"


@pytest.mark.django_db
def test_add_seats_anonymous_returns_401(api_client, future_event):
    """Anonymous users cannot add seats and receive 401."""
    initial_seats = future_event.seats_available

    response = api_client.post(_add_seats_url(future_event.id), {"seats": 50}, format="json")

    assert_error_payload(response, 401)
    future_event.refresh_from_db()
    assert future_event.seats_available == initial_seats


@pytest.mark.django_db
def test_add_seats_non_admin_returns_403(user_client, future_event):
    """Non-admin authenticated users cannot add seats and receive 403."""
    initial_seats = future_event.seats_available

    response = user_client.post(_add_seats_url(future_event.id), {"seats": 50}, format="json")

    assert_error_payload(response, 403)
    future_event.refresh_from_db()
    assert future_event.seats_available == initial_seats


@pytest.mark.django_db
def test_add_seats_unknown_event_returns_404(admin_client):
    """Adding seats to a non-existent event returns 404."""
    response = admin_client.post(_add_seats_url(99999), {"seats": 50}, format="json")

    assert_error_payload(response, 404)


@pytest.mark.django_db
def test_add_seats_admin_increases_seats_available(admin_client, future_event):
    """Admin can add seats and seats_available increases by the requested amount."""
    initial_seats = future_event.seats_available

    response = admin_client.post(_add_seats_url(future_event.id), {"seats": 50}, format="json")

    assert response.status_code == 200
    assert response.json()["seats_available"] == initial_seats + 50
    future_event.refresh_from_db()
    assert future_event.seats_available == initial_seats + 50


@pytest.mark.django_db
@pytest.mark.parametrize(
    "payload",
    [
        {"seats": 0},
        {"seats": -10},
        {"seats": 2.5},
        {"seats": "fifty"},
        {},
    ],
)
def test_add_seats_invalid_values_return_400_and_leave_seats_unchanged(
    admin_client, future_event, payload
):
    """Zero, negative, non-integer, or missing seats payload returns 400."""
    initial_seats = future_event.seats_available

    response = admin_client.post(_add_seats_url(future_event.id), payload, format="json")

    assert_error_payload(response, 400)
    future_event.refresh_from_db()
    assert future_event.seats_available == initial_seats
