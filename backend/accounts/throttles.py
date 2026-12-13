from rest_framework.throttling import ScopedRateThrottle


class LoginRateThrottle(ScopedRateThrottle):
    """Throttle login attempts per IP and normalized username.

    Prevents brute-force attempts on one account from an IP while allowing
    multiple distinct users behind a shared NAT/Wi-Fi IP to log in concurrently.
    """

    def get_cache_key(self, request, view):
        ident = self.get_ident(request)
        username = ""
        if isinstance(getattr(request, "data", None), dict):
            raw_username = request.data.get("username")
            if isinstance(raw_username, str):
                username = raw_username.strip().lower()
        key_ident = f"{ident}:{username}" if username else ident
        return self.cache_format % {"scope": self.scope, "ident": key_ident}
