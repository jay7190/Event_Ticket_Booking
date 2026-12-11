from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

from events.models import Event, EventPass


class Booking(models.Model):
    """User ticket reservation with a snapshot of the price at booking time."""

    class Status(models.TextChoices):
        CONFIRMED = "confirmed", "Confirmed"
        CANCELLED = "cancelled", "Cancelled"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="bookings",
    )
    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name="bookings",
    )
    event_pass = models.ForeignKey(
        EventPass,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="bookings",
    )
    pass_name = models.CharField(max_length=50, blank=True, default="")
    seating_location = models.CharField(max_length=120, blank=True, default="")
    tickets = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    mobile_number = models.CharField(max_length=20, default="", blank=True)
    total_price = models.DecimalField(max_digits=12, decimal_places=2)
    booked_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.CONFIRMED,
    )

    class Meta:
        ordering = ["-booked_at", "-id"]

    def __str__(self):
        return f"Booking #{self.pk} ({self.user_id} -> {self.event_id}, {self.tickets})"


class Ticket(models.Model):
    """Individual scannable ticket pass issued under a Booking."""

    booking = models.ForeignKey(
        Booking,
        on_delete=models.CASCADE,
        related_name="tickets_issued",
    )
    ticket_number = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    ticket_code = models.CharField(max_length=64, unique=True)
    is_active = models.BooleanField(default=True)
    deactivated_at = models.DateTimeField(null=True, blank=True)
    is_checked_in = models.BooleanField(default=False)
    scanned_at = models.DateTimeField(null=True, blank=True)
    scanned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="scanned_tickets",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["ticket_number", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["booking", "ticket_number"],
                name="unique_ticket_number_per_booking",
            )
        ]

    def __str__(self):
        return self.ticket_code
