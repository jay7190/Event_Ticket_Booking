from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from bookings.services import get_booking_summary
from config.permissions import IsAdminUser
from events import services
from events.serializers import (
    AddSeatsSerializer,
    EventSerializer,
    EventSummarySerializer,
)


class EventListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == "POST":
            return [IsAuthenticated(), IsAdminUser()]
        return [IsAuthenticated()]

    @extend_schema(
        summary="List upcoming events",
        responses={200: EventSerializer(many=True)},
    )
    def get(self, request):
        events = services.list_upcoming_events()
        return Response(EventSerializer(events, many=True).data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Create an event (Admin only)",
        request=EventSerializer,
        responses={201: EventSerializer},
    )
    def post(self, request):
        serializer = EventSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        event = services.create_event(serializer.validated_data)
        return Response(EventSerializer(event).data, status=status.HTTP_201_CREATED)


class EventSearchView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary="Search events",
        parameters=[
            OpenApiParameter("name", str, description="Case-insensitive partial event name"),
            OpenApiParameter("venue", str, description="Case-insensitive partial venue"),
            OpenApiParameter("category", str, description="Exact category"),
            OpenApiParameter("date_from", str, description="Start date/datetime (ISO-8601)"),
            OpenApiParameter("date_to", str, description="End date/datetime (ISO-8601)"),
            OpenApiParameter("min_price", str, description="Minimum ticket price"),
            OpenApiParameter("max_price", str, description="Maximum ticket price"),
            OpenApiParameter(
                "sort",
                str,
                description="Sort order: date_asc, price_asc, price_desc, or seats_desc",
            ),
        ],
        responses={200: EventSerializer(many=True)},
    )
    def get(self, request):
        events = services.search_events(request.query_params)
        return Response(EventSerializer(events, many=True).data, status=status.HTTP_200_OK)


class EventSummaryView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    @extend_schema(
        summary="Get admin dashboard summary metrics",
        responses={200: EventSummarySerializer},
    )
    def get(self, request):
        summary = {
            **services.get_event_summary(),
            **get_booking_summary(),
        }
        return Response(summary, status=status.HTTP_200_OK)


class EventDetailView(APIView):
    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated()]
        return [IsAuthenticated(), IsAdminUser()]

    @extend_schema(summary="Retrieve event details", responses={200: EventSerializer})
    def get(self, request, event_id):
        event = services.get_event_by_id(event_id)
        return Response(EventSerializer(event).data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Update an event (Admin only)",
        request=EventSerializer,
        responses={200: EventSerializer},
    )
    def put(self, request, event_id):
        event = services.get_event_by_id(event_id)
        serializer = EventSerializer(event, data=request.data)
        serializer.is_valid(raise_exception=True)
        updated_event = services.update_event(event, serializer.validated_data)
        return Response(EventSerializer(updated_event).data, status=status.HTTP_200_OK)

    @extend_schema(summary="Delete an event (Admin only)", responses={204: None})
    def delete(self, request, event_id):
        event = services.get_event_by_id(event_id)
        services.delete_event(event)
        return Response(status=status.HTTP_204_NO_CONTENT)


class EventAddSeatsView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    @extend_schema(
        summary="Add seats to an event (Admin only)",
        request=AddSeatsSerializer,
        responses={200: EventSerializer},
    )
    def post(self, request, event_id):
        serializer = AddSeatsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        event = services.add_seats(
            event_id=event_id,
            seats=serializer.validated_data["seats"],
            pass_id=serializer.validated_data.get("pass_id"),
        )
        return Response(EventSerializer(event).data, status=status.HTTP_200_OK)
