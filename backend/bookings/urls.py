from django.urls import path

from bookings.views import (
    AdminBookingsListView,
    BookEventTicketsView,
    CancelBookingView,
    MyBookingsListView,
    TicketAttendanceView,
    VerifyTicketView,
)

urlpatterns = [
    path("events/<int:event_id>/book", BookEventTicketsView.as_view(), name="event-book"),
    path("bookings", AdminBookingsListView.as_view(), name="admin-bookings"),
    path("bookings/me", MyBookingsListView.as_view(), name="my-bookings"),
    path(
        "bookings/<int:booking_id>/cancel",
        CancelBookingView.as_view(),
        name="booking-cancel",
    ),
    path("tickets/verify", VerifyTicketView.as_view(), name="ticket-verify"),
    path("tickets/attendance", TicketAttendanceView.as_view(), name="ticket-attendance"),
]
