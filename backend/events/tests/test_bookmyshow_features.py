from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from bookings.models import Booking
from events.models import Event
from events.tests.helpers import assert_error_payload


@pytest.mark.django_db
def test_event_detail_get_authenticated_returns_200_with_description(
    user_client, future_event
):
    """Authenticated users can retrieve a single event's details including description."""
    future_event.description = "Live acoustic set with guest artists."
    future_event.save()

    response = user_client.get(f"/api/events/{future_event.id}")

    assert response.status_code == 200
    data = response.json()
    assert data["id"] == future_event.id
    assert data["description"] == "Live acoustic set with guest artists."


@pytest.mark.django_db
def test_event_detail_get_anonymous_and_unknown_id(api_client, user_client):
    """GET /api/events/:id rejects anonymous (401) and unknown ID (404)."""
    assert_error_payload(api_client.get("/api/events/1"), 401)
    assert_error_payload(user_client.get("/api/events/99999"), 404)


@pytest.mark.django_db
def test_search_events_supports_sorting_and_rejects_invalid_sort(user_client):
    """GET /api/events/search supports price_asc, price_desc, seats_desc, and rejects invalid sort."""
    now = timezone.now()
    cheap = Event.objects.create(
        code="EVT-SORT-1",
        name="Budget Show",
        venue="Hall A",
        category=Event.Category.CONCERT,
        date_time=now + timedelta(days=3),
        price=Decimal("20.00"),
        seats_available=10,
    )
    expensive = Event.objects.create(
        code="EVT-SORT-2",
        name="VIP Gala",
        venue="Hall B",
        category=Event.Category.CONCERT,
        date_time=now + timedelta(days=2),
        price=Decimal("200.00"),
        seats_available=50,
    )

    asc_resp = user_client.get("/api/events/search", {"sort": "price_asc"})
    assert asc_resp.status_code == 200
    assert [e["id"] for e in asc_resp.json()] == [cheap.id, expensive.id]

    desc_resp = user_client.get("/api/events/search", {"sort": "price_desc"})
    assert desc_resp.status_code == 200
    assert [e["id"] for e in desc_resp.json()] == [expensive.id, cheap.id]

    seats_resp = user_client.get("/api/events/search", {"sort": "seats_desc"})
    assert seats_resp.status_code == 200
    assert [e["id"] for e in seats_resp.json()] == [expensive.id, cheap.id]

    bad_resp = user_client.get("/api/events/search", {"sort": "unknown_sort"})
    assert_error_payload(bad_resp, 400)


@pytest.mark.django_db
def test_admin_event_summary_metrics(
    api_client, user_client, admin_client, regular_user, future_event, past_event
):
    """GET /api/events/summary is admin-only and aggregates inventory & confirmed revenue."""
    assert_error_payload(api_client.get("/api/events/summary"), 401)
    assert_error_payload(user_client.get("/api/events/summary"), 403)

    Event.objects.create(
        code="EVT-SOLDOUT-SUM",
        name="Sold Out Show",
        venue="Arena",
        category=Event.Category.SPORTS,
        date_time=timezone.now() + timedelta(days=5),
        price=Decimal("30.00"),
        seats_available=0,
    )
    Booking.objects.create(
        user=regular_user,
        event=future_event,
        tickets=2,
        total_price=Decimal("240.00"),
        status=Booking.Status.CONFIRMED,
    )
    Booking.objects.create(
        user=regular_user,
        event=future_event,
        tickets=1,
        total_price=Decimal("120.00"),
        status=Booking.Status.CANCELLED,
    )

    response = admin_client.get("/api/events/summary")

    assert response.status_code == 200
    assert response.json() == {
        "total_events": 3,
        "upcoming_events": 2,
        "sold_out_events": 1,
        "total_seats_available": 200,
        "confirmed_bookings": 1,
        "tickets_sold": 2,
        "total_revenue": "240.00",
    }


@pytest.mark.django_db
def test_event_poster_url_saved_and_validated(admin_client, user_client):
    """Events accept a valid poster_url (or blank) and reject invalid URL strings."""
    future_iso = (timezone.now() + timedelta(days=3)).isoformat()

    bad = admin_client.post(
        "/api/events",
        {
            "code": "EVT-BAD-POSTER",
            "name": "Bad Poster",
            "venue": "Main Hall",
            "category": "concert",
            "date_time": future_iso,
            "price": "50.00",
            "seats_available": 20,
            "poster_url": "not-a-valid-url",
        },
        format="json",
    )
    assert_error_payload(bad, 400)

    created = admin_client.post(
        "/api/events",
        {
            "code": "EVT-GOOD-POSTER",
            "name": "Poster Concert",
            "venue": "Main Hall",
            "category": "concert",
            "date_time": future_iso,
            "price": "50.00",
            "seats_available": 20,
            "poster_url": "https://cdn.example.com/posters/concert.jpg",
        },
        format="json",
    )
    assert created.status_code == 201
    event_id = created.json()["id"]
    assert created.json()["poster_url"] == "https://cdn.example.com/posters/concert.jpg"

    detail = user_client.get(f"/api/events/{event_id}")
    assert detail.status_code == 200
    assert detail.json()["poster_url"] == "https://cdn.example.com/posters/concert.jpg"


@pytest.mark.django_db
def test_event_pass_tiers_create_book_add_seats_and_cancel(admin_client, user_client):
    """Multi-pass events track per-tier pricing, seating locations, and atomic seat counts."""
    future_iso = (timezone.now() + timedelta(days=6)).isoformat()

    # Reject duplicate pass names in the same event payload.
    dup_resp = admin_client.post(
        "/api/events",
        {
            "code": "EVT-DUP-TIER",
            "name": "Dup Tiers",
            "venue": "Stadium",
            "category": "concert",
            "date_time": future_iso,
            "passes": [
                {"name": "Gold", "seating_location": "Upper", "price": "500.00", "seats_available": 10},
                {"name": "gold", "seating_location": "Lower", "price": "800.00", "seats_available": 5},
            ],
        },
        format="json",
    )
    assert_error_payload(dup_resp, 400)

    created = admin_client.post(
        "/api/events",
        {
            "code": "EVT-PASSES-01",
            "name": "Mega Live Tour",
            "venue": "DY Patil Stadium",
            "category": "concert",
            "date_time": future_iso,
            "passes": [
                {"name": "Gold", "seating_location": "Upper Gallery - Wing A", "price": "999.00", "seats_available": 20},
                {"name": "Platinum", "seating_location": "Main Floor - Row D-F", "price": "1999.00", "seats_available": 10},
                {"name": "Diamond", "seating_location": "VIP Front Row - Row A-C", "price": "3499.00", "seats_available": 4},
                {"name": "Fan Pit", "seating_location": "Front Stage Standing Zone", "price": "4999.00", "seats_available": 2},
            ],
        },
        format="json",
    )
    assert created.status_code == 201
    event_data = created.json()
    assert event_data["price"] == "999.00"
    assert event_data["seats_available"] == 36
    assert len(event_data["passes"]) == 4

    fanpit = next(p for p in event_data["passes"] if p["name"] == "Fan Pit")
    diamond = next(p for p in event_data["passes"] if p["name"] == "Diamond")

    # Booking without pass_id on a multi-tier event is rejected.
    missing_tier = user_client.post(
        f"/api/events/{event_data['id']}/book",
        {"tickets": 1, "mobile_number": "+919876543210"},
        format="json",
    )
    assert_error_payload(missing_tier, 400)

    # Cannot book more tickets than available in the chosen tier even if total event seats are larger.
    too_many = user_client.post(
        f"/api/events/{event_data['id']}/book",
        {"tickets": 3, "mobile_number": "+919876543210", "pass_id": fanpit["id"]},
        format="json",
    )
    assert_error_payload(too_many, 400)

    # Book 2 Diamond passes.
    booked = user_client.post(
        f"/api/events/{event_data['id']}/book",
        {"tickets": 2, "mobile_number": "+919876543210", "pass_id": diamond["id"]},
        format="json",
    )
    assert booked.status_code == 201
    booking_data = booked.json()
    assert booking_data["pass_name"] == "Diamond"
    assert booking_data["seating_location"] == "VIP Front Row - Row A-C"
    assert booking_data["total_price"] == "6998.00"

    after_book = user_client.get(f"/api/events/{event_data['id']}").json()
    assert after_book["seats_available"] == 34
    diamond_after = next(p for p in after_book["passes"] if p["id"] == diamond["id"])
    assert diamond_after["seats_available"] == 2

    # Admin adds 5 seats specifically to Fan Pit.
    added = admin_client.post(
        f"/api/events/{event_data['id']}/add-seats",
        {"seats": 5, "pass_id": fanpit["id"]},
        format="json",
    )
    assert added.status_code == 200
    assert added.json()["seats_available"] == 39
    fanpit_after = next(p for p in added.json()["passes"] if p["id"] == fanpit["id"])
    assert fanpit_after["seats_available"] == 7

    # Cancelling restores seats to both the Diamond tier and the overall event.
    cancelled = user_client.post(f"/api/bookings/{booking_data['id']}/cancel")
    assert cancelled.status_code == 200
    after_cancel = user_client.get(f"/api/events/{event_data['id']}").json()
    assert after_cancel["seats_available"] == 41
    diamond_restored = next(p for p in after_cancel["passes"] if p["id"] == diamond["id"])
    assert diamond_restored["seats_available"] == 4


@pytest.mark.django_db
def test_admin_can_list_all_bookings_with_buyer_time_and_ticket_details(
    api_client, user_client, admin_client, regular_user, future_event
):
    """GET /api/bookings is admin-only and returns buyer info, timestamp, and issued tickets."""
    assert_error_payload(api_client.get("/api/bookings"), 401)
    assert_error_payload(user_client.get("/api/bookings"), 403)

    booked = user_client.post(
        f"/api/events/{future_event.id}/book",
        {"tickets": 2, "mobile_number": "+919876543210"},
        format="json",
    )
    assert booked.status_code == 201

    resp = admin_client.get("/api/bookings")
    assert resp.status_code == 200
    items = resp.json()
    assert len(items) == 1
    order = items[0]
    assert order["buyer"]["username"] == regular_user.username
    assert order["buyer"]["email"] == regular_user.email
    assert order["mobile_number"] == "+919876543210"
    assert order["booked_at"]
    assert len(order["issued_tickets"]) == 2


@pytest.mark.django_db
def test_cancelled_booking_deactivates_ticket_qr_and_blocks_scanning(
    user_client, admin_client, future_event
):
    """Active tickets verify (200); cancelling deactivates all ticket QRs and blocks scanning (409)."""
    booked = user_client.post(
        f"/api/events/{future_event.id}/book",
        {"tickets": 2, "mobile_number": "+919876543210"},
        format="json",
    )
    assert booked.status_code == 201
    booking_data = booked.json()
    code_1 = booking_data["issued_tickets"][0]["ticket_code"]
    code_2 = booking_data["issued_tickets"][1]["ticket_code"]
    assert booking_data["issued_tickets"][0]["is_active"] is True

    # Non-admin users cannot verify tickets at the gate.
    assert_error_payload(
        user_client.post("/api/tickets/verify", {"ticket_code": code_1}, format="json"),
        403,
    )

    # Active ticket passes verification (both code string and JSON QR payload).
    ok = admin_client.post("/api/tickets/verify", {"ticket_code": code_1}, format="json")
    assert ok.status_code == 200
    assert ok.json()["valid"] is True
    assert ok.json()["status"] == "admitted"

    # Scanning the same ticket a second time is blocked (409).
    repeat = admin_client.post("/api/tickets/verify", {"ticket_code": code_1}, format="json")
    assert repeat.status_code == 409
    assert "already scanned" in repeat.json()["error"].lower()

    ok_json = admin_client.post(
        "/api/tickets/verify",
        {"ticket_code": f'{{"ticket_code": "{code_2}", "booking_id": {booking_data["id"]}}}'},
        format="json",
    )
    assert ok_json.status_code == 200

    # Unknown code returns 404.
    assert_error_payload(
        admin_client.post("/api/tickets/verify", {"ticket_code": "SP-UNKNOWN"}, format="json"),
        404,
    )

    # Cancelling the booking deactivates every issued ticket QR.
    cancelled = user_client.post(f"/api/bookings/{booking_data['id']}/cancel")
    assert cancelled.status_code == 200
    for ticket in cancelled.json()["issued_tickets"]:
        assert ticket["is_active"] is False
        assert ticket["deactivated_at"] is not None

    # Scanning deactivated tickets is rejected with 409 Conflict.
    for code in (code_1, code_2):
        scan_blocked = admin_client.post(
            "/api/tickets/verify", {"ticket_code": code}, format="json"
        )
        assert scan_blocked.status_code == 409
        assert "deactivated" in scan_blocked.json()["error"].lower()


@pytest.mark.django_db
def test_gate_scanner_account_single_scan_and_admin_attendance_audit(
    api_client, user_client, admin_client, future_event
):
    """Gate scanner logs in via /api/auth/login, admits once, blocks repeats, and admin sees sold vs entered."""
    # Admin creates a dedicated gate scanner account.
    scanner_resp = admin_client.post(
        "/api/auth/scanners",
        {
            "username": "gate_staff_1",
            "email": "gate1@stagepass.local",
            "password": "GateStaffPass123!",
        },
        format="json",
    )
    assert scanner_resp.status_code == 201

    # Scanner logs in through the same /api/auth/login endpoint.
    login_resp = api_client.post(
        "/api/auth/login",
        {"username": "gate_staff_1", "password": "GateStaffPass123!"},
        format="json",
    )
    assert login_resp.status_code == 200
    scanner_token = login_resp.json()["access"]

    # User buys 2 tickets.
    booked = user_client.post(
        f"/api/events/{future_event.id}/book",
        {"tickets": 2, "mobile_number": "+919876543210"},
        format="json",
    )
    assert booked.status_code == 201
    codes = [t["ticket_code"] for t in booked.json()["issued_tickets"]]

    # Scanner user cannot access admin-only endpoints (403).
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {scanner_token}")
    assert_error_payload(api_client.get("/api/tickets/attendance"), 403)
    assert_error_payload(api_client.get("/api/bookings"), 403)

    # Gate scanner admits ticket #1 once, and cannot scan it again.
    admit = api_client.post("/api/tickets/verify", {"ticket_code": codes[0]}, format="json")
    assert admit.status_code == 200
    assert admit.json()["scanned_by_username"] == "gate_staff_1"
    assert admit.json()["scanned_at"]

    dup = api_client.post("/api/tickets/verify", {"ticket_code": codes[0]}, format="json")
    assert dup.status_code == 409
    assert "gate_staff_1" in dup.json()["error"]

    # Admin checks sold vs entered attendance records and scan audit log.
    att_resp = admin_client.get("/api/tickets/attendance")
    assert att_resp.status_code == 200
    att = att_resp.json()
    assert att["tickets_sold"] == 2
    assert att["tickets_entered"] == 1
    assert att["tickets_pending"] == 1
    assert len(att["by_event"]) == 1
    assert att["by_event"][0]["sold"] == 2
    assert att["by_event"][0]["entered"] == 1
    assert att["by_event"][0]["pending"] == 1
    assert len(att["recent_scans"]) == 1
    assert att["recent_scans"][0]["ticket_code"] == codes[0]
    assert att["recent_scans"][0]["scanned_by_username"] == "gate_staff_1"


@pytest.mark.django_db
def test_verify_ticket_accepts_lowercase_and_embedded_sp_code(
    admin_client, user_client, future_event
):
    """Scanning a confirmed ticket succeeds for lowercase codes and embedded SP-... strings."""
    booked = user_client.post(
        f"/api/events/{future_event.id}/book",
        {"tickets": 2, "mobile_number": "+919876543210"},
        format="json",
    )
    assert booked.status_code == 201
    codes = [t["ticket_code"] for t in booked.json()["issued_tickets"]]

    lowercase_resp = admin_client.post(
        "/api/tickets/verify",
        {"ticket_code": f"  {codes[0].lower()}  "},
        format="json",
    )
    assert lowercase_resp.status_code == 200
    assert lowercase_resp.json()["ticket_code"] == codes[0]

    embedded_resp = admin_client.post(
        "/api/tickets/verify",
        {"ticket_code": f"Ticket: {codes[1]}"},
        format="json",
    )
    assert embedded_resp.status_code == 200
    assert embedded_resp.json()["ticket_code"] == codes[1]
