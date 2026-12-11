def assert_error_payload(response, expected_status: int | tuple[int, ...]) -> None:
    """Verify consistent error response format {"error": "<clear message>"}."""
    allowed = (expected_status,) if isinstance(expected_status, int) else expected_status
    assert response.status_code in allowed
    data = response.json()
    assert "error" in data
    assert isinstance(data["error"], str)
    assert len(data["error"].strip()) > 0
