from django.urls import path

from events.views import (
    EventAddSeatsView,
    EventDetailView,
    EventListCreateView,
    EventSearchView,
    EventSummaryView,
)

urlpatterns = [
    path("events", EventListCreateView.as_view(), name="event-list-create"),
    # Static paths must be registered before events/<int:event_id>.
    path("events/search", EventSearchView.as_view(), name="event-search"),
    path("events/summary", EventSummaryView.as_view(), name="event-summary"),
    path("events/<int:event_id>", EventDetailView.as_view(), name="event-detail"),
    path(
        "events/<int:event_id>/add-seats",
        EventAddSeatsView.as_view(),
        name="event-add-seats",
    ),
]
