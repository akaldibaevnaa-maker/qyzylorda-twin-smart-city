"""Server-side Role-Based Access Control (RBAC) for Qyzylorda Twin."""

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session
from .database import get_db
from .models import User


ROLE_HIERARCHY = {
    "resident": 1,
    "carrier": 2,
    "dispatcher": 2,
    "analyst": 2,
    "admin": 3,
}


def get_current_user(
    x_user_id: str = Header(default="analyst_1", alias="X-User-Id"),
    db: Session = Depends(get_db),
) -> User:
    """Resolve authenticated user from DB; never trust client-asserted role strings."""
    user = db.query(User).filter(User.id == x_user_id, User.is_active == True).first()  # noqa: E712
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unknown or inactive user account",
        )
    return user


def require_role(min_role: str):
    """Dependency enforcing minimum server-verified role level."""
    min_level = ROLE_HIERARCHY[min_role]

    def _checker(user: User = Depends(get_current_user)) -> User:
        user_level = ROLE_HIERARCHY.get(user.role, 0)
        if user_level < min_level:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Permission denied: role '{user.role}' cannot perform this action (requires '{min_role}').",
            )
        return user

    return _checker


def require_roles(*allowed_roles: str):
    """Dependency enforcing exact membership in allowed roles (admin always allowed)."""
    allowed = set(allowed_roles) | {"admin"}

    def _checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Permission denied: role '{user.role}' is not in {sorted(allowed)}.",
            )
        return user

    return _checker
