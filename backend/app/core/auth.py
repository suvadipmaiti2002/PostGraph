import base64
import json
from typing import Optional
from uuid import UUID
from fastapi import Header
from loguru import logger


def decode_jwt_payload_safe(token: str) -> dict:
    """
    Decodes the unverified JSON payload from a JWT using Python's standard library.
    Requires zero external dependencies.
    """
    try:
        parts = token.split(".")
        if len(parts) < 2:
            return {}
        payload_b64 = parts[1]
        # Restore base64 padding
        padding = (4 - len(payload_b64) % 4) % 4
        payload_b64 += "=" * padding
        decoded_bytes = base64.urlsafe_b64decode(payload_b64.encode("utf-8"))
        return json.loads(decoded_bytes.decode("utf-8"))
    except Exception as e:
        logger.warning("Could not decode JWT payload: {}", e)
        return {}


def get_optional_user_id(authorization: Optional[str] = Header(None)) -> Optional[UUID]:
    """
    Extracts the authenticated user's UUID from the Supabase JWT Bearer token if present.
    Returns None if the request is from an anonymous guest.
    """
    if not authorization:
        return None
    try:
        token = authorization.replace("Bearer ", "").strip()
        payload = decode_jwt_payload_safe(token)
        user_uuid_str = payload.get("sub")
        return UUID(user_uuid_str) if user_uuid_str else None
    except Exception as e:
        logger.warning("Failed to parse user_id from token: {}", e)
        return None
