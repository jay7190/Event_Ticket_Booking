from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models


class Event(models.Model):
    """Ticketed event with unique code and available seat count."""

    class Category(models.TextChoices):
        CONCERT = "concert", "Concert"
        CONFERENCE = "conference", "Conference"
        SPORTS = "sports", "Sports"
        THEATRE = "theatre", "Theatre"

    code = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    poster_url = models.URLField(max_length=500, blank=True, default="")
    venue = models.CharField(max_length=255)
    category = models.CharField(max_length=20, choices=Category.choices)
    date_time = models.DateTimeField()
    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    seats_available = models.PositiveIntegerField()

    class Meta:
        ordering = ["date_time", "id"]

    def __str__(self):
        return f"{self.code} - {self.name}"


class EventPass(models.Model):
    """Ticket tier for an event (e.g., Gold, Platinum, Diamond, Fan Pit) with price and seating zone."""

    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name="passes",
    )
    name = models.CharField(max_length=50)
    seating_location = models.CharField(max_length=120)
    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    seats_available = models.PositiveIntegerField()

    class Meta:
        ordering = ["price", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["event", "name"],
                name="unique_pass_name_per_event",
            )
        ]

    def __str__(self):
        return f"{self.event.code} - {self.name} ({self.seating_location})"
