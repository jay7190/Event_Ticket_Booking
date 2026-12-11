import pytest


def test_swagger_ui_docs_endpoint_returns_200(api_client):
    """GET /api/docs renders Swagger UI publicly with 200."""
    response = api_client.get("/api/docs")

    assert response.status_code == 200
    assert b"swagger-ui" in response.content.lower()


def test_openapi_schema_contains_book_and_cancel_examples(api_client):
    """GET /api/schema includes request and response examples for book and cancel."""
    response = api_client.get("/api/schema", HTTP_ACCEPT="application/json")

    assert response.status_code == 200
    schema = response.json()
    paths = schema["paths"]

    book_post = paths["/api/events/{event_id}/book"]["post"]
    book_req_examples = book_post["requestBody"]["content"]["application/json"]["examples"]
    assert "Book2Tickets" in book_req_examples
    assert book_req_examples["Book2Tickets"]["value"] == {
        "tickets": 2,
        "mobile_number": "+919876543210",
    }
    book_201_examples = book_post["responses"]["201"]["content"]["application/json"]["examples"]
    assert "BookingConfirmed" in book_201_examples

    cancel_post = paths["/api/bookings/{booking_id}/cancel"]["post"]
    cancel_200_examples = cancel_post["responses"]["200"]["content"]["application/json"]["examples"]
    assert "BookingCancelled" in cancel_200_examples
    cancel_409_examples = cancel_post["responses"]["409"]["content"]["application/json"]["examples"]
    assert "AlreadyCancelledError" in cancel_409_examples
