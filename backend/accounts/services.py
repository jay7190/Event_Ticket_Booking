from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from rest_framework.exceptions import ValidationError

User = get_user_model()


def register_user(*, username: str, email: str, password: str):
    """Create a standard user after checking uniqueness and password strength."""
    if User.objects.filter(username=username).exists():
        raise ValidationError({"username": "A user with this username already exists."})
    if User.objects.filter(email=email).exists():
        raise ValidationError({"email": "A user with this email already exists."})

    try:
        validate_password(password, user=User(username=username, email=email))
    except DjangoValidationError as exc:
        raise ValidationError({"password": list(exc.messages)})

    try:
        with transaction.atomic():
            return User.objects.create_user(
                username=username,
                email=email,
                password=password,
                is_staff=False,
                is_superuser=False,
            )
    except IntegrityError:
        raise ValidationError({"username": "A user with these details already exists."})


def register_scanner_user(*, username: str, email: str, password: str):
    """Create a dedicated venue gate scanner account (non-admin)."""
    with transaction.atomic():
        user = register_user(username=username, email=email, password=password)
        scanner_group, _ = Group.objects.get_or_create(name="scanner")
        user.groups.add(scanner_group)
        return user


def list_scanner_users():
    """List all gate scanner accounts."""
    return User.objects.filter(groups__name="scanner").order_by("id")
