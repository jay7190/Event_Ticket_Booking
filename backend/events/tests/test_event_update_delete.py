from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from events.models import Event
from events.tests.helpers import assert_error_payload


def _event_detail_url(event_id: int) -> str:
    return f"/api/events/{event_id}"


@pytest.mark.django_db
def test_update_event_anonymous_returns_401(api_client, future_event, valid_event_payload):
    """Anonymous PUT requests return 401."""
    response = api_client.put(
        _event_detail_url(future_event.id), valid_event_payload, format="json"
    )

    assert_error_payload(response, 401)


@pytest.mark.django_db
def test_update_event_non_admin_returns_403(user_client, future_event, valid_event_payload):
    """Non-admin users cannot update events and receive 403."""
    response = user_client.put(
        _event_detail_url(future_event.id), valid_event_payload, format="json"
    )

    assert_error_payload(response, 403)


@pytest.mark.django_db
def test_update_event_unknown_id_returns_404(admin_client, valid_event_payload):
    """Updating a non-existent event id returns 404."""
    response = admin_client.put(_event_detail_url(99999), valid_event_payload, format="json")

    assert_error_payload(response, 404)


@pytest.mark.django_db
def test_update_event_admin_success_returns_200(admin_client, future_event):
    """Admin can update an existing event's details (including keeping same code)."""
    payload = {
        "code": future_event.code,
        "name": "Updated Tech Summit",
        "venue": "Grand Arena",
        "category": "conference",
        "date_time": (timezone.now() + timedelta(days=45)).isoformat(),
        "price": "150.00",
        "seats_available": 250,
    }

    response = admin_client.put(
        _event_detail_url(future_event.id), payload, format="json"
    )

    assert response.status_code == 200
    data = response.json()
    assert data["name"] == "Updated Tech Summit"
    assert data["venue"] == "Grand Arena"
    assert Decimal(str(data["price"])) == Decimal("150.00")
    assert data["seats_available"] == 250
    future_event.refresh_from_db()
    assert future_event.name == "Updated Tech Summit"


@pytest.mark.django_db
def test_update_event_duplicate_code_returns_400(admin_client, future_event, past_event):
    """Changing an event's code to another event's existing code returns 400."""
    payload = {
        "code": past_event.code,
        "name": future_event.name,
        "venue": future_event.venue,
        "category": future_event.category,
        "date_time": future_event.date_time.isoformat(),
        "price": str(future_event.price),
        "seats_available": future_event.seats_available,
    }

    response = admin_client.put(
        _event_detail_url(future_event.id), payload, format="json"
    )

    assert_error_payload(response, 400)
    future_event.refresh_from_db()
    assert future_event.code != past_event.code


@pytest.mark.django_db
@pytest.mark.parametrize(
    "field,value",
    [
        ("price", "-5.00"),
        ("seats_available", -10),
    ],
)
def test_update_event_invalid_values_return_400(
    admin_client, future_event, valid_event_payload, field, value
):
    """Updating an event with negative price or negative seats returns 400."""
    valid_event_payload[field] = value

    response = admin_client.put(
        _event_detail_url(future_event.id), valid_event_payload, format="json"
    )

    assert_error_payload(response, 400)


@pytest.mark.django_db
def test_update_event_missing_field_returns_400(
    admin_client, future_event, valid_event_payload
):
    """PUT without required fields returns 400."""
    valid_event_payload.pop("name")

    response = admin_client.put(
        _event_detail_url(future_event.id), valid_event_payload, format="json"
    )

    assert_error_payload(response, 400)


@pytest.mark.django_db
def test_delete_event_anonymous_returns_401(api_client, future_event):
    """Anonymous DELETE requests return 401."""
    response = api_client.delete(_event_detail_url(future_event.id))

    assert_error_payload(response, 401)
    assert Event.objects.filter(id=future_event.id).exists()


@pytest.mark.django_db
def test_delete_event_non_admin_returns_403(user_client, future_event):
    """Non-admin users cannot delete events and receive 403."""
    response = user_client.delete(_event_detail_url(future_event.id))

    assert_error_payload(response, 403)
    assert Event.objects.filter(id=future_event.id).exists()


@pytest.mark.django_db
def test_delete_event_unknown_id_returns_404(admin_client):
    """Deleting a non-existent event returns 404."""
    response = admin_client.delete(_event_detail_url(99999))

    assert_error_payload(response, 404)


@pytest.mark.django_db
def test_delete_event_admin_returns_204(admin_client, future_event):
    """Admin can delete an existing event and it is removed from the database."""
    response = admin_client.delete(_event_detail_url(future_event.id))

    assert response.status_code == 204
    assert not Event.objects.filter(id=future_event.id).exists()
