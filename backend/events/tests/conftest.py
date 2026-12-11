from datetime import timedelta
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from events.models import Event

User = get_user_model()


@pytest.fixture
def api_client():
    """Return an unauthenticated DRF APIClient."""
    return APIClient()


@pytest.fixture
def regular_user():
    """Create and return a standard authenticated non-admin user."""
    return User.objects.create_user(
        username="regular_user",
        email="user@example.com",
        password="StrongPassword123!",
        is_staff=False,
    )


@pytest.fixture
def admin_user():
    """Create and return an admin (staff) user."""
    return User.objects.create_user(
        username="admin_user",
        email="admin@example.com",
        password="StrongPassword123!",
        is_staff=True,
    )


@pytest.fixture
def user_client(regular_user):
    """Return an APIClient authenticated as a regular non-admin user."""
    client = APIClient()
    client.force_authenticate(user=regular_user)
    return client


@pytest.fixture
def admin_client(admin_user):
    """Return an APIClient authenticated as an admin user."""
    client = APIClient()
    client.force_authenticate(user=admin_user)
    return client


@pytest.fixture
def valid_event_payload():
    """Return a valid upcoming event payload dictionary."""
    return {
        "code": "EVT-CONCERT-001",
        "name": "Summer Rock Festival",
        "venue": "National Stadium",
        "category": "concert",
        "date_time": (timezone.now() + timedelta(days=10)).isoformat(),
        "price": "75.50",
        "seats_available": 100,
    }


@pytest.fixture
def future_event():
    """Persist and return an upcoming event."""
    return Event.objects.create(
        code="EVT-FUTURE-001",
        name="Tech Summit 2027",
        venue="Convention Center",
        category="conference",
        date_time=timezone.now() + timedelta(days=30),
        price=Decimal("120.00"),
        seats_available=200,
    )


@pytest.fixture
def past_event():
    """Persist and return an event whose date_time is in the past."""
    return Event.objects.create(
        code="EVT-PAST-001",
        name="Archived Jazz Night",
        venue="Blue Note Hall",
        category="concert",
        date_time=timezone.now() - timedelta(days=2),
        price=Decimal("45.00"),
        seats_available=50,
    )
