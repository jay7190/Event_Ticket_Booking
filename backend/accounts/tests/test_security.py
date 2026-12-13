from datetime import timedelta
from decimal import Decimal

import pytest
from django.conf import settings
from django.contrib.auth import get_user_model
from django.utils import timezone

from accounts.tests.helpers import assert_error_payload
from bookings.models import Booking
from events.models import Event

User = get_user_model()


@pytest.mark.django_db
def test_login_endpoint_is_rate_limited(api_client):
    """Repeated login attempts exceed the auth throttle limit and return 429."""
    statuses = []
    for _ in range(15):
        response = api_client.post(
            "/api/auth/login",
            {"username": "nobody", "password": "wrong"},
            format="json",
        )
        statuses.append(response.status_code)
        if response.status_code == 429:
            assert_error_payload(response, 429)
            break

    assert 429 in statuses


@pytest.mark.django_db
def test_register_endpoint_is_rate_limited(api_client):
    """Repeated registration requests exceed the auth throttle limit and return 429."""
    statuses = []
    for idx in range(15):
        response = api_client.post(
            "/api/auth/register",
            {
                "username": f"spammer_{idx}",
                "email": f"spammer_{idx}@example.com",
                "password": "StrongPassword123!",
            },
            format="json",
        )
        statuses.append(response.status_code)
        if response.status_code == 429:
            assert_error_payload(response, 429)
            break

    assert 429 in statuses


@pytest.mark.django_db
def test_refresh_endpoint_is_rate_limited(api_client):
    """Repeated token refresh attempts exceed the auth throttle limit and return 429."""
    statuses = []
    for _ in range(15):
        response = api_client.post(
            "/api/auth/refresh",
            {"refresh": "invalid.token"},
            format="json",
        )
        statuses.append(response.status_code)
        if response.status_code == 429:
            assert_error_payload(response, 429)
            break

    assert 429 in statuses


@pytest.mark.django_db
def test_cors_allows_frontend_origin_and_blocks_unknown_origin(api_client):
    """CORS headers allow localhost:5173 and omit untrusted origins."""
    allowed_resp = api_client.get(
        "/api/events", HTTP_ORIGIN="http://localhost:5173"
    )
    assert allowed_resp.headers.get("Access-Control-Allow-Origin") == "http://localhost:5173"

    blocked_resp = api_client.get(
        "/api/events", HTTP_ORIGIN="https://evil.example.com"
    )
    assert "Access-Control-Allow-Origin" not in blocked_resp.headers
    assert getattr(settings, "CORS_ALLOW_ALL_ORIGINS", False) is False


def test_jwt_lifetimes_and_secret_key_settings():
    """JWT lifetimes are bounded and SECRET_KEY does not use Django's insecure default."""
    assert settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"] <= timedelta(hours=1)
    assert settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"] <= timedelta(days=7)
    assert not settings.SECRET_KEY.startswith("django-insecure-")


@pytest.mark.django_db
def test_my_bookings_ignores_user_query_param_injection(api_client):
    """Passing ?user=<other_id> to /api/bookings/me never exposes another user's bookings."""
    alice = User.objects.create_user(
        username="sec_alice", email="sec_alice@example.com", password="StrongPassword123!"
    )
    bob = User.objects.create_user(
        username="sec_bob", email="sec_bob@example.com", password="StrongPassword123!"
    )
    event = Event.objects.create(
        code="EVT-SEC-001",
        name="Security Test Concert",
        venue="Vault Hall",
        category=Event.Category.CONCERT,
        date_time=timezone.now() + timedelta(days=3),
        price=Decimal("40.00"),
        seats_available=20,
    )
    alice_booking = Booking.objects.create(
        user=alice,
        event=event,
        tickets=1,
        total_price=Decimal("40.00"),
        status=Booking.Status.CONFIRMED,
    )
    bob_booking = Booking.objects.create(
        user=bob,
        event=event,
        tickets=2,
        total_price=Decimal("80.00"),
        status=Booking.Status.CONFIRMED,
    )

    api_client.force_authenticate(user=alice)
    response = api_client.get(f"/api/bookings/me?user={bob.id}")

    assert response.status_code == 200
    returned_ids = [item["id"] for item in response.json()]
    assert returned_ids == [alice_booking.id]
    assert bob_booking.id not in returned_ids


@pytest.mark.django_db
def test_distinct_users_from_same_ip_can_log_in_without_hitting_shared_throttle(api_client):
    """20 different users on a shared NAT IP can all log in without tripping single-account throttle."""
    for idx in range(20):
        username = f"nat_user_{idx:02d}"
        User.objects.create_user(
            username=username,
            email=f"{username}@example.com",
            password="StrongPassword123!",
        )

    statuses = []
    for idx in range(20):
        resp = api_client.post(
            "/api/auth/login",
            {"username": f"nat_user_{idx:02d}", "password": "StrongPassword123!"},
            format="json",
        )
        statuses.append(resp.status_code)

    assert all(code == 200 for code in statuses)
