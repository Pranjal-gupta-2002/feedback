import hashlib
import secrets
import time
from typing import Optional, Tuple
import jwt
from fastapi import Header, HTTPException, status
from .config import settings

JWT_ALGORITHM = "HS256"


def _get_jwt_secret() -> str:
    """Return JWT secret; derives from STAFF_PASSCODE if STAFF_TOKEN_SECRET is unset."""
    if settings.STAFF_TOKEN_SECRET:
        return settings.STAFF_TOKEN_SECRET
    return hashlib.sha256(f"forzaacleat-staff-jwt:{settings.STAFF_PASSCODE}".encode("utf-8")).hexdigest()


def verify_passcode(passcode: str) -> bool:
    """Constant-time check against configured staff passcode."""
    if not passcode:
        return False
    return secrets.compare_digest(passcode.strip(), settings.STAFF_PASSCODE)


def create_staff_token(role: str = "moderator") -> Tuple[str, int]:
    """Create a standard HS256 JWT (never contains the passcode)."""
    now = int(time.time())
    expires_in = settings.STAFF_TOKEN_TTL_SECONDS
    payload = {
        "role": role,
        "iat": now,
        "exp": now + expires_in,
    }
    token = jwt.encode(payload, _get_jwt_secret(), algorithm=JWT_ALGORITHM)
    return token, expires_in


def verify_staff_token(token: str) -> bool:
    """Verify JWT signature, expiry, and role."""
    if not token:
        return False
    try:
        payload = jwt.decode(token, _get_jwt_secret(), algorithms=[JWT_ALGORITHM])
        return payload.get("role") == "moderator"
    except jwt.PyJWTError:
        return False


def _extract_bearer_token(authorization: Optional[str]) -> Optional[str]:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    return parts[1].strip() or None


def is_staff_authorized(authorization: Optional[str]) -> bool:
    """Return True if the Authorization header contains a valid staff JWT."""
    token = _extract_bearer_token(authorization)
    return verify_staff_token(token or "")


def require_staff_auth(
    authorization: Optional[str] = Header(default=None),
):
    """FastAPI dependency protecting staff moderation, analytics, edit, and delete routes."""
    if not is_staff_authorized(authorization):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Staff session expired or unauthorized. Please sign in as a moderator.",
        )
