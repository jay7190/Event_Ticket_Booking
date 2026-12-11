from drf_spectacular.utils import OpenApiExample, OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from bookings import services
from bookings.serializers import (
    AdminBookingSerializer,
    AttendanceOverviewSerializer,
    BookTicketsRequestSerializer,
    BookingSerializer,
    VerifyTicketRequestSerializer,
    VerifyTicketResponseSerializer,
)
from config.exceptions import ErrorResponseSerializer
from config.permissions import IsAdminUser, IsScannerUser


class BookEventTicketsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary="Book tickets for an upcoming event",
        request=BookTicketsRequestSerializer,
        responses={
            201: BookingSerializer,
            400: OpenApiResponse(
                response=ErrorResponseSerializer,
                description="Invalid ticket count, insufficient seats, or past event.",
            ),
            401: OpenApiResponse(response=ErrorResponseSerializer, description="Unauthorized"),
            404: OpenApiResponse(response=ErrorResponseSerializer, description="Event not found"),
        },
        examples=[
            OpenApiExample(
                "Book 2 tickets",
                value={"tickets": 2, "mobile_number": "+919876543210"},
                request_only=True,
            ),
            OpenApiExample(
                "Booking confirmed",
                value={
                    "id": 12,
                    "user": 3,
                    "event": 5,
                    "event_details": {
                        "id": 5,
                        "code": "SEED-CON-01",
                        "name": "Sunset Rooftop Acoustic Session",
                        "venue": "Skyline Terrace",
                        "category": "concert",
                        "date_time": "2027-06-01T18:00:00Z",
                        "price": "25.00",
                    },
                    "tickets": 2,
                    "mobile_number": "+919876543210",
                    "total_price": "50.00",
                    "booked_at": "2027-05-20T14:30:00Z",
                    "status": "confirmed",
                },
                response_only=True,
                status_codes=["201"],
            ),
            OpenApiExample(
                "Insufficient seats error",
                value={"error": "tickets: Only 1 seats available."},
                response_only=True,
                status_codes=["400"],
            ),
        ],
    )
    def post(self, request, event_id):
        serializer = BookTicketsRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        booking = services.book_tickets(
            user=request.user,
            event_id=event_id,
            tickets=serializer.validated_data["tickets"],
            mobile_number=serializer.validated_data["mobile_number"],
            pass_id=serializer.validated_data.get("pass_id"),
        )
        return Response(BookingSerializer(booking).data, status=status.HTTP_201_CREATED)


class MyBookingsListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary="List logged-in user's bookings",
        responses={200: BookingSerializer(many=True)},
    )
    def get(self, request):
        bookings = services.list_user_bookings(user=request.user)
        return Response(BookingSerializer(bookings, many=True).data, status=status.HTTP_200_OK)


class CancelBookingView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary="Cancel an upcoming booking",
        description="Marks the booking as cancelled and returns its tickets to the event. No request body is required.",
        request=None,
        responses={
            200: BookingSerializer,
            400: OpenApiResponse(
                response=ErrorResponseSerializer,
                description="Cannot cancel after the event has started.",
            ),
            401: OpenApiResponse(response=ErrorResponseSerializer, description="Unauthorized"),
            403: OpenApiResponse(
                response=ErrorResponseSerializer,
                description="Only the booking owner can cancel.",
            ),
            404: OpenApiResponse(response=ErrorResponseSerializer, description="Booking not found"),
            409: OpenApiResponse(
                response=ErrorResponseSerializer,
                description="Booking has already been cancelled.",
            ),
        },
        examples=[
            OpenApiExample(
                "Booking cancelled",
                value={
                    "id": 12,
                    "user": 3,
                    "event": 5,
                    "event_details": {
                        "id": 5,
                        "code": "SEED-CON-01",
                        "name": "Sunset Rooftop Acoustic Session",
                        "venue": "Skyline Terrace",
                        "category": "concert",
                        "date_time": "2027-06-01T18:00:00Z",
                        "price": "25.00",
                    },
                    "tickets": 2,
                    "total_price": "50.00",
                    "booked_at": "2027-05-20T14:30:00Z",
                    "status": "cancelled",
                },
                response_only=True,
                status_codes=["200"],
            ),
            OpenApiExample(
                "Already cancelled error",
                value={"error": "Booking has already been cancelled."},
                response_only=True,
                status_codes=["409"],
            ),
        ],
    )
    def post(self, request, booking_id):
        booking = services.cancel_booking(user=request.user, booking_id=booking_id)
        return Response(BookingSerializer(booking).data, status=status.HTTP_200_OK)


class AdminBookingsListView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    @extend_schema(
        summary="List all customer bookings and ticket details (Admin only)",
        responses={200: AdminBookingSerializer(many=True)},
    )
    def get(self, request):
        event_id = request.query_params.get("event_id")
        status_filter = request.query_params.get("status")
        bookings = services.list_all_bookings(
            event_id=event_id if event_id and event_id.isdigit() else None,
            status_filter=status_filter,
        )
        return Response(
            AdminBookingSerializer(bookings, many=True).data,
            status=status.HTTP_200_OK,
        )


class VerifyTicketView(APIView):
    permission_classes = [IsAuthenticated, IsScannerUser]

    @extend_schema(
        summary="Scan and admit a ticket QR code once (Gate Scanner / Admin)",
        request=VerifyTicketRequestSerializer,
        responses={
            200: VerifyTicketResponseSerializer,
            404: ErrorResponseSerializer,
            409: ErrorResponseSerializer,
        },
    )
    def post(self, request):
        serializer = VerifyTicketRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = services.verify_ticket_qr(
            serializer.validated_data["ticket_code"],
            scanner_user=request.user,
        )
        return Response(result, status=status.HTTP_200_OK)


class TicketAttendanceView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    @extend_schema(
        summary="Get sold vs entered ticket attendance and scan audit logs (Admin only)",
        responses={200: AttendanceOverviewSerializer},
    )
    def get(self, request):
        return Response(services.get_attendance_report(), status=status.HTTP_200_OK)
