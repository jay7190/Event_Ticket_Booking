from rest_framework.exceptions import ValidationError


def require_positive_int(value, field_name):
    """Ensure value is a whole number >= 1 (booleans are rejected)."""
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise ValidationError(
            {field_name: f"{field_name.capitalize()} must be a whole number of at least 1."}
        )
    return value
