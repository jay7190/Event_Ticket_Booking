import pytest

from events.tests.helpers import assert_error_payload

EVENTS_URL = "/api/events"


@pytest.mark.django_db
def test_list_events_anonymous_returns_401(api_client):
    """Anonymous users cannot list events and receive 401."""
    response = api_client.get(EVENTS_URL)

    assert_error_payload(response, 401)


@pytest.mark.django_db
def test_list_events_returns_only_upcoming_events(user_client, future_event, past_event):
    """Authenticated users receive only upcoming events (date_time in the future)."""
    response = user_client.get(EVENTS_URL)

    assert response.status_code == 200
    data = response.json()
    returned_ids = [item["id"] for item in data]
    assert future_event.id in returned_ids
    assert past_event.id not in returned_ids
