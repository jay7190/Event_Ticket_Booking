import pytest
from django.contrib.auth import get_user_model

from accounts.tests.helpers import assert_error_payload

User = get_user_model()
REGISTER_URL = "/api/auth/register"


@pytest.mark.django_db
def test_register_success_returns_201_and_excludes_password(api_client):
    """Valid registration creates a non-staff user and hides password in response."""
    payload = {
        "username": "alice",
        "email": "alice@example.com",
        "password": "StrongPassword123!",
    }

    response = api_client.post(REGISTER_URL, payload, format="json")

    assert response.status_code == 201
    data = response.json()
    assert "id" in data
    assert data["username"] == "alice"
    assert data["email"] == "alice@example.com"
    assert "password" not in data

    user = User.objects.get(username="alice")
    assert user.email == "alice@example.com"
    assert user.check_password("StrongPassword123!")
    assert user.is_staff is False
    assert user.is_superuser is False


@pytest.mark.django_db
def test_register_ignores_client_privilege_flags(api_client):
    """Client-supplied is_staff and is_superuser flags must be ignored."""
    payload = {
        "username": "mallory",
        "email": "mallory@example.com",
        "password": "StrongPassword123!",
        "is_staff": True,
        "is_superuser": True,
    }

    response = api_client.post(REGISTER_URL, payload, format="json")

    assert response.status_code == 201
    user = User.objects.get(username="mallory")
    assert user.is_staff is False
    assert user.is_superuser is False


@pytest.mark.django_db
def test_register_duplicate_username_returns_400(api_client):
    """Registering with an existing username returns 400 with {"error": ...}."""
    User.objects.create_user(
        username="alice",
        email="alice1@example.com",
        password="StrongPassword123!",
    )

    response = api_client.post(
        REGISTER_URL,
        {
            "username": "alice",
            "email": "alice2@example.com",
            "password": "StrongPassword123!",
        },
        format="json",
    )

    assert_error_payload(response, 400)


@pytest.mark.django_db
def test_register_duplicate_email_returns_400(api_client):
    """Registering with an existing email returns 400 with {"error": ...}."""
    User.objects.create_user(
        username="alice1",
        email="alice@example.com",
        password="StrongPassword123!",
    )

    response = api_client.post(
        REGISTER_URL,
        {
            "username": "alice2",
            "email": "alice@example.com",
            "password": "StrongPassword123!",
        },
        format="json",
    )

    assert_error_payload(response, 400)


@pytest.mark.django_db
@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"email": "alice@example.com", "password": "StrongPassword123!"},
        {"username": "alice", "password": "StrongPassword123!"},
        {"username": "alice", "email": "alice@example.com"},
    ],
)
def test_register_missing_fields_returns_400(api_client, payload):
    """Missing required registration fields return 400 with {"error": ...}."""
    response = api_client.post(REGISTER_URL, payload, format="json")

    assert_error_payload(response, 400)


@pytest.mark.django_db
def test_register_invalid_email_returns_400(api_client):
    """Malformed email returns 400 with {"error": ...}."""
    response = api_client.post(
        REGISTER_URL,
        {
            "username": "alice",
            "email": "not-an-email",
            "password": "StrongPassword123!",
        },
        format="json",
    )

    assert_error_payload(response, 400)


@pytest.mark.django_db
def test_register_weak_password_returns_400(api_client):
    """Weak password rejected by Django validators returns 400 with {"error": ...}."""
    response = api_client.post(
        REGISTER_URL,
        {
            "username": "alice",
            "email": "alice@example.com",
            "password": "123",
        },
        format="json",
    )

    assert_error_payload(response, 400)
