from django.urls import path

from accounts.views import CurrentUserView, LoginView, RefreshView, RegisterView

urlpatterns = [
    path("auth/register", RegisterView.as_view(), name="auth-register"),
    path("auth/login", LoginView.as_view(), name="auth-login"),
    path("auth/refresh", RefreshView.as_view(), name="auth-refresh"),
    path("auth/me", CurrentUserView.as_view(), name="auth-me"),
]
