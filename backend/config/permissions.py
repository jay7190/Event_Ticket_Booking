from rest_framework.permissions import BasePermission


class IsAdminUser(BasePermission):
    """Allow access only to authenticated staff users."""

    message = "Admin privileges are required to perform this action."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_staff
        )


class IsScannerUser(BasePermission):
    """Allow access to venue gate scanners and admin users."""

    message = "Gate scanner privileges are required to perform this action."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.is_staff:
            return True
        return request.user.groups.filter(name="scanner").exists()
