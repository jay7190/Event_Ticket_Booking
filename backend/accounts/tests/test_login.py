import pytest
from django.contrib.auth import get_user_model

from accounts.tests.helpers import assert_error_payload

User = get_user_model()
LOGIN_URL = "/api/auth/login"


@pytest.mark.django_db
def test_login_valid_credentials_returns_jwt_tokens(api_client):
    """Valid username and password return 200 with access and refresh JWT tokens."""
    User.objects.create_user(
        username="alice",
        email="alice@example.com",
        password="StrongPassword123!",
    )

    response = api_client.post(
        LOGIN_URL,
        {"username": "alice", "password": "StrongPassword123!"},
        format="json",
    )

    assert response.status_code == 200
    data = response.json()
    assert isinstance(data.get("access"), str) and len(data["access"]) > 0
    assert isinstance(data.get("refresh"), str) and len(data["refresh"]) > 0


@pytest.mark.django_db
def test_login_wrong_password_returns_401(api_client):
    """Incorrect password returns 401 with {"error": ...}."""
    User.objects.create_user(
        username="alice",
        email="alice@example.com",
        password="StrongPassword123!",
    )

    response = api_client.post(
        LOGIN_URL,
        {"username": "alice", "password": "WrongPassword999!"},
        format="json",
    )

    assert_error_payload(response, 401)


@pytest.mark.django_db
def test_login_unknown_user_returns_401(api_client):
    """Unknown username returns 401 with {"error": ...}."""
    response = api_client.post(
        LOGIN_URL,
        {"username": "nonexistent", "password": "StrongPassword123!"},
        format="json",
    )

    assert_error_payload(response, 401)


@pytest.mark.django_db
@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"username": "alice"},
        {"password": "StrongPassword123!"},
    ],
)
def test_login_missing_fields_returns_400(api_client, payload):
    """Missing login credentials return 400 with {"error": ...}."""
    response = api_client.post(LOGIN_URL, payload, format="json")

    assert_error_payload(response, 400)


@pytest.mark.django_db
def test_refresh_valid_token_returns_new_access_token(api_client):
    """Valid refresh token returns 200 with a new access token."""
    User.objects.create_user(
        username="alice",
        email="alice@example.com",
        password="StrongPassword123!",
    )
    login_response = api_client.post(
        LOGIN_URL,
        {"username": "alice", "password": "StrongPassword123!"},
        format="json",
    )
    refresh_token = login_response.json()["refresh"]

    refresh_response = api_client.post(
        "/api/auth/refresh",
        {"refresh": refresh_token},
        format="json",
    )

    assert refresh_response.status_code == 200
    assert isinstance(refresh_response.json().get("access"), str)
    assert len(refresh_response.json()["access"]) > 0


@pytest.mark.django_db
def test_refresh_invalid_token_returns_401(api_client):
    """Invalid refresh token returns 401 with {"error": ...}."""
    response = api_client.post(
        "/api/auth/refresh",
        {"refresh": "invalid.refresh.token"},
        format="json",
    )

    assert_error_payload(response, 401)
