from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.utils import timezone

from events.models import Event

User = get_user_model()


@pytest.mark.django_db
def test_seed_demo_creates_admin_user_and_diverse_upcoming_events(monkeypatch):
    """seed_demo creates env-configured admin, normal user, and 12 diverse events."""
    monkeypatch.setenv("SEED_ADMIN_USERNAME", "env_admin")
    monkeypatch.setenv("SEED_ADMIN_EMAIL", "env_admin@example.com")
    monkeypatch.setenv("SEED_ADMIN_PASSWORD", "EnvAdminPass123!")
    monkeypatch.setenv("SEED_USER_USERNAME", "env_user")
    monkeypatch.setenv("SEED_USER_EMAIL", "env_user@example.com")
    monkeypatch.setenv("SEED_USER_PASSWORD", "EnvUserPass123!")
    monkeypatch.setenv("SEED_SCANNER_USERNAME", "env_scanner")
    monkeypatch.setenv("SEED_SCANNER_EMAIL", "env_scanner@example.com")
    monkeypatch.setenv("SEED_SCANNER_PASSWORD", "EnvScannerPass123!")

    call_command("seed_demo")

    admin = User.objects.get(username="env_admin")
    assert admin.is_staff is True
    assert admin.check_password("EnvAdminPass123!")

    normal_user = User.objects.get(username="env_user")
    assert normal_user.is_staff is False
    assert normal_user.check_password("EnvUserPass123!")

    scanner_user = User.objects.get(username="env_scanner")
    assert scanner_user.is_staff is False
    assert scanner_user.groups.filter(name="scanner").exists()
    assert scanner_user.check_password("EnvScannerPass123!")

    events = Event.objects.all()
    assert events.count() == 12

    categories = set(events.values_list("category", flat=True))
    assert categories == {choice for choice, _ in Event.Category.choices}

    now = timezone.now()
    assert events.filter(date_time__gt=now).count() == 12
    assert events.filter(seats_available=0).count() >= 1
    assert events.filter(date_time__gt=now, date_time__lte=now + timedelta(hours=1)).count() >= 1

    prices = list(events.values_list("price", flat=True))
    assert max(prices) > min(prices)


@pytest.mark.django_db
def test_seed_demo_is_idempotent_when_run_twice(monkeypatch):
    """Running seed_demo twice creates no duplicates and preserves existing data."""
    monkeypatch.setenv("SEED_ADMIN_USERNAME", "seed_admin_idemp")
    monkeypatch.setenv("SEED_ADMIN_PASSWORD", "EnvAdminPass123!")
    monkeypatch.setenv("SEED_USER_USERNAME", "seed_user_idemp")
    monkeypatch.setenv("SEED_USER_PASSWORD", "EnvUserPass123!")

    call_command("seed_demo")
    first_user_count = User.objects.count()
    first_event_count = Event.objects.count()

    call_command("seed_demo")
    assert User.objects.count() == first_user_count
    assert Event.objects.count() == first_event_count
