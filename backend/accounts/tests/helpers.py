def assert_error_payload(response, expected_status: int) -> None:
    """Verify consistent error response format {"error": "<clear message>"}."""
    assert response.status_code == expected_status
    data = response.json()
    assert "error" in data
    assert isinstance(data["error"], str)
    assert len(data["error"].strip()) > 0
