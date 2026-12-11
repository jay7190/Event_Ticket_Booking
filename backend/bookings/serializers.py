import re

from django.contrib.auth import get_user_model
from rest_framework import serializers

from bookings.models import Booking, Ticket
from events.models import Event

User = get_user_model()

MOBILE_NUMBER_PATTERN = re.compile(r"^\+?[0-9]{10,15}$")


class BookTicketsRequestSerializer(serializers.Serializer):
    tickets = serializers.IntegerField(min_value=1)
    mobile_number = serializers.CharField(max_length=20)
    pass_id = serializers.IntegerField(min_value=1, required=False, allow_null=True, default=None)

    def validate_mobile_number(self, value):
        normalized = re.sub(r"[\s-]+", "", value.strip())
        if not MOBILE_NUMBER_PATTERN.match(normalized):
            raise serializers.ValidationError(
                "Enter a valid mobile number (10 to 15 digits, optional leading '+')."
            )
        return normalized


class BookingEventSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Event
        fields = ["id", "code", "name", "poster_url", "venue", "category", "date_time", "price"]
        read_only_fields = fields


class IssuedTicketSerializer(serializers.ModelSerializer):
    class Meta:
        model = Ticket
        fields = ["id", "ticket_number", "ticket_code"]
        read_only_fields = fields


class BookingSerializer(serializers.ModelSerializer):
    event_details = BookingEventSummarySerializer(source="event", read_only=True)
    issued_tickets = IssuedTicketSerializer(source="tickets_issued", many=True, read_only=True)

    class Meta:
        model = Booking
        fields = [
            "id",
            "user",
            "event",
            "event_pass",
            "pass_name",
            "seating_location",
            "event_details",
            "tickets",
            "issued_tickets",
            "mobile_number",
            "total_price",
            "booked_at",
            "status",
        ]
        read_only_fields = fields


class BookingBuyerSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "email"]
        read_only_fields = fields


class AdminBookingSerializer(BookingSerializer):
    buyer = BookingBuyerSerializer(source="user", read_only=True)

    class Meta(BookingSerializer.Meta):
        fields = BookingSerializer.Meta.fields + ["buyer"]
        read_only_fields = fields
