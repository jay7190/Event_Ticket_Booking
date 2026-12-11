from datetime import timedelta
from decimal import Decimal

from decouple import config
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from events.models import Event, EventPass

User = get_user_model()


def _build_demo_events(now):
    """Return 12 deterministic upcoming events spanning all categories and price tiers."""
    return [
        # Concerts
        {
            "code": "SEED-CON-01",
            "name": "Sunset Rooftop Acoustic Session",
            "venue": "Skyline Terrace",
            "category": Event.Category.CONCERT,
            "date_time": now + timedelta(minutes=35),  # Starting within the hour
            "price": Decimal("499.00"),
            "seats_available": 40,
        },
        {
            "code": "SEED-CON-02",
            "name": "Midnight Electronic Odyssey",
            "venue": "Pulse Arena",
            "category": Event.Category.CONCERT,
            "date_time": now + timedelta(days=5),
            "price": Decimal("999.00"),
            "seats_available": 0,  # Sold-out event
        },
        {
            "code": "SEED-CON-03",
            "name": "Symphony Under the Stars",
            "venue": "Grand Amphitheatre",
            "category": Event.Category.CONCERT,
            "date_time": now + timedelta(days=18),
            "price": Decimal("1499.00"),
            "seats_available": 150,
        },
        # Conferences
        {
            "code": "SEED-CNF-01",
            "name": "Open Source Community Meetup",
            "venue": "Tech Hub Loft",
            "category": Event.Category.CONFERENCE,
            "date_time": now + timedelta(days=2),
            "price": Decimal("0.00"),
            "seats_available": 80,
        },
        {
            "code": "SEED-CNF-02",
            "name": "Cloud & AI Architecture Summit",
            "venue": "Metro Convention Center",
            "category": Event.Category.CONFERENCE,
            "date_time": now + timedelta(days=14),
            "price": Decimal("1999.00"),
            "seats_available": 250,
        },
        {
            "code": "SEED-CNF-03",
            "name": "Product Craft & UX Forum",
            "venue": "Harbor Innovation Hall",
            "category": Event.Category.CONFERENCE,
            "date_time": now + timedelta(days=27),
            "price": Decimal("1299.00"),
            "seats_available": 120,
        },
        # Sports
        {
            "code": "SEED-SPT-01",
            "name": "City Derby Basketball Qualifier",
            "venue": "Downtown Sports Dome",
            "category": Event.Category.SPORTS,
            "date_time": now + timedelta(days=4),
            "price": Decimal("599.00"),
            "seats_available": 320,
        },
        {
            "code": "SEED-SPT-02",
            "name": "National Premier Cup Final",
            "venue": "Olympic National Stadium",
            "category": Event.Category.SPORTS,
            "date_time": now + timedelta(days=21),
            "price": Decimal("2499.00"),
            "seats_available": 500,
        },
        {
            "code": "SEED-SPT-03",
            "name": "Riverside 10K Night Run",
            "venue": "Waterfront Park",
            "category": Event.Category.SPORTS,
            "date_time": now + timedelta(days=35),
            "price": Decimal("399.00"),
            "seats_available": 200,
        },
        # Theatre
        {
            "code": "SEED-THE-01",
            "name": "Hamlet: Modern Revival",
            "venue": "Royal Lyric Theatre",
            "category": Event.Category.THEATRE,
            "date_time": now + timedelta(days=7),
            "price": Decimal("699.00"),
            "seats_available": 90,
        },
        {
            "code": "SEED-THE-02",
            "name": "The Clockmaker's Mystery",
            "venue": "Blackbox Playhouse",
            "category": Event.Category.THEATRE,
            "date_time": now + timedelta(days=11),
            "price": Decimal("449.00"),
            "seats_available": 55,
        },
        {
            "code": "SEED-THE-03",
            "name": "Phantom Gala Matinee",
            "venue": "Grand Opera House",
            "category": Event.Category.THEATRE,
            "date_time": now + timedelta(days=42),
            "price": Decimal("1799.00"),
            "seats_available": 110,
        },
    ]


def _default_passes_for(base_price: Decimal, total_seats: int):
    if total_seats == 0:
        return [
            {
                "name": "Gold",
                "seating_location": "Upper Gallery - Wing A & B",
                "price": base_price,
                "seats_available": 0,
            },
            {
                "name": "Platinum",
                "seating_location": "Main Floor Center - Row D to G",
                "price": base_price + Decimal("700.00"),
                "seats_available": 0,
            },
            {
                "name": "Diamond",
                "seating_location": "VIP Lounge & Front Rows A to C",
                "price": base_price + Decimal("1500.00"),
                "seats_available": 0,
            },
            {
                "name": "Fan Pit",
                "seating_location": "Front Stage Standing Zone",
                "price": base_price + Decimal("2500.00"),
                "seats_available": 0,
            },
        ]

    gold_seats = max(1, total_seats // 2)
    plat_seats = max(1, total_seats // 4)
    diamond_seats = max(1, total_seats // 6)
    fanpit_seats = max(1, total_seats - gold_seats - plat_seats - diamond_seats)

    return [
        {
            "name": "Gold",
            "seating_location": "Upper Gallery - Wing A & B",
            "price": base_price,
            "seats_available": gold_seats,
        },
        {
            "name": "Platinum",
            "seating_location": "Main Floor Center - Row D to G",
            "price": base_price + Decimal("500.00"),
            "seats_available": plat_seats,
        },
        {
            "name": "Diamond",
            "seating_location": "VIP Lounge & Front Rows A to C",
            "price": base_price + Decimal("1200.00"),
            "seats_available": diamond_seats,
        },
        {
            "name": "Fan Pit",
            "seating_location": "Front Stage Standing Zone",
            "price": base_price + Decimal("2000.00"),
            "seats_available": fanpit_seats,
        },
    ]


def _ensure_user(*, username, email, password, is_staff):
    user, created = User.objects.get_or_create(
        username=username,
        defaults={
            "email": email,
            "is_staff": is_staff,
            "is_superuser": is_staff,
        },
    )
    if created:
        user.set_password(password)
        user.save(update_fields=["password"])
    return user, created


class Command(BaseCommand):
    help = "Seed demo admin/user accounts and 12 upcoming events (safe to run multiple times)."

    @transaction.atomic
    def handle(self, *args, **options):
        admin_username = config("SEED_ADMIN_USERNAME", default="admin")
        admin_email = config("SEED_ADMIN_EMAIL", default="admin@stagepass.local")
        admin_password = config("SEED_ADMIN_PASSWORD", default="AdminPass123!")

        user_username = config("SEED_USER_USERNAME", default="demo_user")
        user_email = config("SEED_USER_EMAIL", default="user@stagepass.local")
        user_password = config("SEED_USER_PASSWORD", default="DemoPass123!")

        scanner_username = config("SEED_SCANNER_USERNAME", default="scanner")
        scanner_email = config("SEED_SCANNER_EMAIL", default="scanner@stagepass.local")
        scanner_password = config("SEED_SCANNER_PASSWORD", default="ScannerPass123!")

        _, admin_created = _ensure_user(
            username=admin_username,
            email=admin_email,
            password=admin_password,
            is_staff=True,
        )
        _, user_created = _ensure_user(
            username=user_username,
            email=user_email,
            password=user_password,
            is_staff=False,
        )
        scanner_user, scanner_created = _ensure_user(
            username=scanner_username,
            email=scanner_email,
            password=scanner_password,
            is_staff=False,
        )
        scanner_group, _ = Group.objects.get_or_create(name="scanner")
        scanner_user.groups.add(scanner_group)

        now = timezone.now()
        events_created = 0
        for item in _build_demo_events(now):
            passes = _default_passes_for(item["price"], item["seats_available"])
            defaults = {**item, "seats_available": sum(p["seats_available"] for p in passes)}
            event, created = Event.objects.get_or_create(code=item["code"], defaults=defaults)
            if created:
                events_created += 1
            if created or not event.passes.exists():
                for tier in passes:
                    EventPass.objects.get_or_create(event=event, name=tier["name"], defaults=tier)

        self.stdout.write(
            self.style.SUCCESS(
                f"seed_demo complete: admin={'created' if admin_created else 'existing'} ({admin_username}), "
                f"user={'created' if user_created else 'existing'} ({user_username}), "
                f"scanner={'created' if scanner_created else 'existing'} ({scanner_username}), "
                f"events_created={events_created}."
            )
        )
