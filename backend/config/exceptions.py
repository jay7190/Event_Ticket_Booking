from rest_framework import serializers, status
from rest_framework.exceptions import APIException
from rest_framework.views import exception_handler


class ErrorResponseSerializer(serializers.Serializer):
    error = serializers.CharField()


class ConflictError(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "Action conflicts with the current state of the resource."
    default_code = "conflict"


def _extract_error_message(detail):
    if isinstance(detail, list):
        return _extract_error_message(detail[0]) if detail else "Invalid request."

    if isinstance(detail, dict):
        if "error" in detail:
            return _extract_error_message(detail["error"])
        if "detail" in detail:
            return _extract_error_message(detail["detail"])
        for field, value in detail.items():
            msg = _extract_error_message(value)
            return msg if field == "non_field_errors" else f"{field}: {msg}"
        return "Invalid request."

    return str(detail)


def custom_exception_handler(exc, context):
    """Normalize all DRF error responses to {"error": "<message>"}."""
    response = exception_handler(exc, context)
    if response is None:
        return None

    response.data = {"error": _extract_error_message(response.data)}
    return response
