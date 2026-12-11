from datetime import datetime, timedelta, timezone as dt_timezone
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from freezegun import freeze_time
from rest_framework.test import APIClient

from events.models import Event

User = get_user_model()
FROZEN_TIMESTAMP = datetime(2027, 6, 1, 12, 0, 0, tzinfo=dt_timezone.utc)


@pytest.fixture
def frozen_now():
    """Freeze wall-clock time to a deterministic UTC instant for booking/cancel tests."""
    with freeze_time(FROZEN_TIMESTAMP):
        yield timezone.now()


@pytest.fixture
def api_client():
    """Return an unauthenticated DRF APIClient."""
    return APIClient()


@pytest.fixture
def regular_user():
    """Create and return a standard authenticated user."""
    return User.objects.create_user(
        username="booking_user",
        email="booker@example.com",
        password="StrongPassword123!",
        is_staff=False,
    )


@pytest.fixture
def user_client(regular_user):
    """Return an APIClient authenticated as regular_user."""
    client = APIClient()
    client.force_authenticate(user=regular_user)
    return client


@pytest.fixture
def other_user():
    """Create and return a second standard user for isolation/ownership tests."""
    return User.objects.create_user(
        username="other_user",
        email="other@example.com",
        password="StrongPassword123!",
        is_staff=False,
    )


@pytest.fixture
def other_user_client(other_user):
    """Return an APIClient authenticated as other_user."""
    client = APIClient()
    client.force_authenticate(user=other_user)
    return client


@pytest.fixture
def admin_user():
    """Create and return an admin (staff) user."""
    return User.objects.create_user(
        username="booking_admin",
        email="booking_admin@example.com",
        password="StrongPassword123!",
        is_staff=True,
    )


@pytest.fixture
def admin_client(admin_user):
    """Return an APIClient authenticated as admin_user."""
    client = APIClient()
    client.force_authenticate(user=admin_user)
    return client


@pytest.fixture
def upcoming_event(frozen_now):
    """Persist and return an upcoming event 7 days after frozen_now."""
    return Event.objects.create(
        code="EVT-BOOK-001",
        name="Indie Live Night",
        venue="City Hall",
        category=Event.Category.CONCERT,
        date_time=frozen_now + timedelta(days=7),
        price=Decimal("50.00"),
        seats_available=10,
    )


@pytest.fixture
def past_event(frozen_now):
    """Persist and return an event 2 hours before frozen_now."""
    return Event.objects.create(
        code="EVT-PAST-BOOK-001",
        name="Yesterday Show",
        venue="Old Theatre",
        category=Event.Category.THEATRE,
        date_time=frozen_now - timedelta(hours=2),
        price=Decimal("40.00"),
        seats_available=10,
    )
