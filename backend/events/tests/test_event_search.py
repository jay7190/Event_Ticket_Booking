from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from events.models import Event
from events.tests.helpers import assert_error_payload

SEARCH_URL = "/api/events/search"


@pytest.fixture
def searchable_events():
    """Seed upcoming events across distinct names, venues, categories, dates, and prices."""
    now = timezone.now()
    return {
        "concert": Event.objects.create(
            code="EVT-SEARCH-01",
            name="Midnight Jazz Concert",
            venue="Blue Note Arena",
            category=Event.Category.CONCERT,
            date_time=now + timedelta(days=5),
            price=Decimal("50.00"),
            seats_available=100,
        ),
        "conference": Event.objects.create(
            code="EVT-SEARCH-02",
            name="PyCon Global",
            venue="Metro Convention Center",
            category=Event.Category.CONFERENCE,
            date_time=now + timedelta(days=15),
            price=Decimal("150.00"),
            seats_available=200,
        ),
        "sports": Event.objects.create(
            code="EVT-SEARCH-03",
            name="Championship Finals",
            venue="Blue Ridge Stadium",
            category=Event.Category.SPORTS,
            date_time=now + timedelta(days=30),
            price=Decimal("250.00"),
            seats_available=500,
        ),
        "theatre": Event.objects.create(
            code="EVT-SEARCH-04",
            name="Hamlet Live",
            venue="Royal Theatre",
            category=Event.Category.THEATRE,
            date_time=now + timedelta(days=45),
            price=Decimal("80.00"),
            seats_available=80,
        ),
    }


@pytest.mark.django_db
def test_search_events_anonymous_returns_401(api_client):
    """Anonymous users cannot search events and receive 401."""
    response = api_client.get(SEARCH_URL, {"name": "Jazz"})

    assert_error_payload(response, 401)


@pytest.mark.django_db
def test_search_events_by_name_case_insensitive_partial(user_client, searchable_events):
    """Filtering by name performs a case-insensitive partial match."""
    response = user_client.get(SEARCH_URL, {"name": "jazz"})

    assert response.status_code == 200
    ids = [item["id"] for item in response.json()]
    assert ids == [searchable_events["concert"].id]


@pytest.mark.django_db
def test_search_events_by_venue_partial(user_client, searchable_events):
    """Filtering by venue performs a partial match."""
    response = user_client.get(SEARCH_URL, {"venue": "Blue"})

    assert response.status_code == 200
    ids = {item["id"] for item in response.json()}
    assert ids == {
        searchable_events["concert"].id,
        searchable_events["sports"].id,
    }


@pytest.mark.django_db
def test_search_events_by_category_exact(user_client, searchable_events):
    """Filtering by category matches exact category values."""
    response = user_client.get(SEARCH_URL, {"category": "sports"})

    assert response.status_code == 200
    ids = [item["id"] for item in response.json()]
    assert ids == [searchable_events["sports"].id]


@pytest.mark.django_db
def test_search_events_by_date_from(user_client, searchable_events):
    """Filtering by date_from returns events on or after that date."""
    date_from = (timezone.now() + timedelta(days=25)).date().isoformat()
    response = user_client.get(SEARCH_URL, {"date_from": date_from})

    assert response.status_code == 200
    ids = {item["id"] for item in response.json()}
    assert ids == {
        searchable_events["sports"].id,
        searchable_events["theatre"].id,
    }


@pytest.mark.django_db
def test_search_events_by_date_to(user_client, searchable_events):
    """Filtering by date_to returns events on or before that date."""
    date_to = (timezone.now() + timedelta(days=10)).date().isoformat()
    response = user_client.get(SEARCH_URL, {"date_to": date_to})

    assert response.status_code == 200
    ids = [item["id"] for item in response.json()]
    assert ids == [searchable_events["concert"].id]


@pytest.mark.django_db
def test_search_events_by_min_price(user_client, searchable_events):
    """Filtering by min_price returns events with price >= min_price."""
    response = user_client.get(SEARCH_URL, {"min_price": "150"})

    assert response.status_code == 200
    ids = {item["id"] for item in response.json()}
    assert ids == {
        searchable_events["conference"].id,
        searchable_events["sports"].id,
    }


@pytest.mark.django_db
def test_search_events_by_max_price(user_client, searchable_events):
    """Filtering by max_price returns events with price <= max_price."""
    response = user_client.get(SEARCH_URL, {"max_price": "80"})

    assert response.status_code == 200
    ids = {item["id"] for item in response.json()}
    assert ids == {
        searchable_events["concert"].id,
        searchable_events["theatre"].id,
    }


@pytest.mark.django_db
def test_search_events_combined_filters(user_client, searchable_events):
    """Multiple query params combine with AND semantics."""
    now = timezone.now()
    response = user_client.get(
        SEARCH_URL,
        {
            "venue": "Metro",
            "category": "conference",
            "date_from": (now + timedelta(days=10)).date().isoformat(),
            "date_to": (now + timedelta(days=20)).date().isoformat(),
            "min_price": "100",
            "max_price": "200",
        },
    )

    assert response.status_code == 200
    ids = [item["id"] for item in response.json()]
    assert ids == [searchable_events["conference"].id]


@pytest.mark.django_db
def test_search_events_no_matches_returns_empty_list(user_client, searchable_events):
    """Search with no matching events returns 200 with an empty list."""
    response = user_client.get(SEARCH_URL, {"name": "Nonexistent Show"})

    assert response.status_code == 200
    assert response.json() == []


@pytest.mark.django_db
@pytest.mark.parametrize(
    "params",
    [
        {"date_from": "not-a-date"},
        {"date_to": "2027-99-99"},
        {"min_price": "abc"},
        {"max_price": "twelve"},
    ],
)
def test_search_events_invalid_params_return_400(user_client, params):
    """Malformed date or non-numeric price query params return 400 with {"error": ...}."""
    response = user_client.get(SEARCH_URL, params)

    assert_error_payload(response, 400)
