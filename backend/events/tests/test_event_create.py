from decimal import Decimal

import pytest

from events.models import Event
from events.tests.helpers import assert_error_payload

EVENTS_URL = "/api/events"


@pytest.mark.django_db
def test_create_event_anonymous_returns_401(api_client, valid_event_payload):
    """Anonymous requests to create an event must be rejected with 401."""
    response = api_client.post(EVENTS_URL, valid_event_payload, format="json")

    assert_error_payload(response, 401)


@pytest.mark.django_db
def test_create_event_non_admin_returns_403(user_client, valid_event_payload):
    """Authenticated non-admin users cannot create events and receive 403."""
    response = user_client.post(EVENTS_URL, valid_event_payload, format="json")

    assert_error_payload(response, 403)


@pytest.mark.django_db
def test_create_event_admin_returns_201(admin_client, valid_event_payload):
    """Admin can create an event and receives 201 with all event fields."""
    response = admin_client.post(EVENTS_URL, valid_event_payload, format="json")

    assert response.status_code == 201
    data = response.json()
    assert "id" in data
    assert data["code"] == valid_event_payload["code"]
    assert data["name"] == valid_event_payload["name"]
    assert data["venue"] == valid_event_payload["venue"]
    assert data["category"] == "concert"
    assert Decimal(str(data["price"])) == Decimal("75.50")
    assert data["seats_available"] == 100
    assert Event.objects.filter(code=valid_event_payload["code"]).exists()


@pytest.mark.django_db
def test_create_event_duplicate_code_returns_400(admin_client, future_event, valid_event_payload):
    """Creating an event with an already-used code returns 400 with clear error."""
    valid_event_payload["code"] = future_event.code

    response = admin_client.post(EVENTS_URL, valid_event_payload, format="json")

    assert_error_payload(response, 400)


@pytest.mark.django_db
@pytest.mark.parametrize("bad_price", ["-1.00", "-0.01"])
def test_create_event_negative_price_returns_400(admin_client, valid_event_payload, bad_price):
    """Negative ticket prices are rejected with 400."""
    valid_event_payload["price"] = bad_price

    response = admin_client.post(EVENTS_URL, valid_event_payload, format="json")

    assert_error_payload(response, 400)


@pytest.mark.django_db
def test_create_event_negative_seats_returns_400(admin_client, valid_event_payload):
    """Negative seats_available is rejected with 400."""
    valid_event_payload["seats_available"] = -1

    response = admin_client.post(EVENTS_URL, valid_event_payload, format="json")

    assert_error_payload(response, 400)


@pytest.mark.django_db
def test_create_event_invalid_category_returns_400(admin_client, valid_event_payload):
    """Categories outside concert/conference/sports/theatre are rejected with 400."""
    valid_event_payload["category"] = "webinar"

    response = admin_client.post(EVENTS_URL, valid_event_payload, format="json")

    assert_error_payload(response, 400)


@pytest.mark.django_db
@pytest.mark.parametrize(
    "missing_field",
    ["code", "name", "venue", "category", "date_time", "price", "seats_available"],
)
def test_create_event_missing_required_field_returns_400(
    admin_client, valid_event_payload, missing_field
):
    """Omitting any required event field returns 400."""
    valid_event_payload.pop(missing_field)

    response = admin_client.post(EVENTS_URL, valid_event_payload, format="json")

    assert_error_payload(response, 400)
