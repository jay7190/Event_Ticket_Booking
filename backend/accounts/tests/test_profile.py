import pytest

from accounts.tests.helpers import assert_error_payload


@pytest.mark.django_db
def test_current_user_me_unauthenticated_returns_401(api_client):
    """Anonymous requests to /api/auth/me receive 401."""
    response = api_client.get("/api/auth/me")

    assert_error_payload(response, 401)


@pytest.mark.django_db
def test_current_user_me_returns_profile_and_admin_flag(api_client, django_user_model):
    """Authenticated users receive their id, username, email, and is_staff flag."""
    user = django_user_model.objects.create_user(
        username="profile_admin",
        email="profile_admin@example.com",
        password="StrongPassword123!",
        is_staff=True,
    )
    api_client.force_authenticate(user=user)

    response = api_client.get("/api/auth/me")

    assert response.status_code == 200
    assert response.json() == {
        "id": user.id,
        "username": "profile_admin",
        "email": "profile_admin@example.com",
        "is_staff": True,
    }
