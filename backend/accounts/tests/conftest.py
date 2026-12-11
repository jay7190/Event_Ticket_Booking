import pytest
from django.core.cache import cache
from rest_framework.test import APIClient


@pytest.fixture(autouse=True)
def clear_rate_limit_cache():
    """Reset DRF throttle counters before and after each auth test."""
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def api_client():
    """Return an unauthenticated DRF APIClient for auth endpoint tests."""
    return APIClient()
