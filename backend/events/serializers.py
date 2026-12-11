from decimal import Decimal

from rest_framework import serializers
from rest_framework.validators import UniqueValidator

from events.models import Event, EventPass


class EventPassSerializer(serializers.ModelSerializer):
    price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("0.00"),
    )
    seats_available = serializers.IntegerField(min_value=0)

    class Meta:
        model = EventPass
        fields = ["id", "name", "seating_location", "price", "seats_available"]
        read_only_fields = ["id"]

    def validate_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Pass tier name is required.")
        return cleaned

    def validate_seating_location(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Seating location is required.")
        return cleaned


class EventSerializer(serializers.ModelSerializer):
    code = serializers.CharField(
        max_length=50,
        validators=[
            UniqueValidator(
                queryset=Event.objects.all(),
                message="An event with this code already exists.",
            )
        ],
    )
    poster_url = serializers.URLField(
        max_length=500,
        required=False,
        allow_blank=True,
        default="",
    )
    price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("0.00"),
        required=False,
    )
    seats_available = serializers.IntegerField(min_value=0, required=False)
    passes = EventPassSerializer(many=True, required=False)

    class Meta:
        model = Event
        fields = [
            "id",
            "code",
            "name",
            "description",
            "poster_url",
            "venue",
            "category",
            "date_time",
            "price",
            "seats_available",
            "passes",
        ]
        read_only_fields = ["id"]

    def validate(self, attrs):
        passes = attrs.get("passes")
        if passes:
            seen_names = set()
            for item in passes:
                key = item["name"].lower()
                if key in seen_names:
                    raise serializers.ValidationError(
                        {"passes": f"Duplicate pass tier '{item['name']}'."}
                    )
                seen_names.add(key)

            attrs["price"] = min(item["price"] for item in passes)
            attrs["seats_available"] = sum(item["seats_available"] for item in passes)
            return attrs

        if "price" not in attrs:
            raise serializers.ValidationError({"price": "This field is required."})
        if "seats_available" not in attrs:
            raise serializers.ValidationError({"seats_available": "This field is required."})
        return attrs


class AddSeatsSerializer(serializers.Serializer):
    seats = serializers.IntegerField(min_value=1)
    pass_id = serializers.IntegerField(min_value=1, required=False, allow_null=True, default=None)


class EventSummarySerializer(serializers.Serializer):
    total_events = serializers.IntegerField()
    upcoming_events = serializers.IntegerField()
    sold_out_events = serializers.IntegerField()
    total_seats_available = serializers.IntegerField()
    confirmed_bookings = serializers.IntegerField()
    tickets_sold = serializers.IntegerField()
    total_revenue = serializers.DecimalField(max_digits=14, decimal_places=2)
