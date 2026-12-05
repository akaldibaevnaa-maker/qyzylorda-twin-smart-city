"""Users, RBAC administration, preferences persistence, and audit log router."""

import uuid
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import User, UserPreference, AuditLog
from ..schemas import PreferenceUpdate, UserRoleUpdate, UserCreate
from ..auth import get_current_user, require_role

router = APIRouter(prefix="/api", tags=["admin_and_prefs"])


@router.get("/auth/me")
def get_me(user: User = Depends(get_current_user)):
    return {
        "id": user.id,
        "username": user.username,
        "full_name_ru": user.full_name_ru,
        "full_name_kk": user.full_name_kk,
        "role": user.role,
    }


@router.get("/auth/demo-accounts")
def list_demo_accounts(db: Session = Depends(get_db)):
    users = db.query(User).filter(User.is_active == True).all()  # noqa: E712
    return [
        {
            "id": u.id,
            "username": u.username,
            "full_name_ru": u.full_name_ru,
            "full_name_kk": u.full_name_kk,
            "role": u.role,
        }
        for u in users
    ]


@router.get("/preferences")
def get_preferences(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    if not pref:
        pref = UserPreference(
            id=f"pref_{user.id}",
            user_id=user.id,
            language="ru",
            low_detail_mode=False,
            reduced_motion=False,
            active_territory_id="pilot_kyzylorda_center",
            active_scenario_id="scen_baseline",
        )
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return {
        "user_id": pref.user_id,
        "language": pref.language,
        "low_detail_mode": pref.low_detail_mode,
        "reduced_motion": pref.reduced_motion,
        "active_territory_id": pref.active_territory_id,
        "active_scenario_id": pref.active_scenario_id,
    }


@router.put("/preferences")
def update_preferences(
    payload: PreferenceUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    if not pref:
        pref = UserPreference(id=f"pref_{user.id}", user_id=user.id)
        db.add(pref)

    if payload.language is not None and payload.language in ("ru", "kk"):
        pref.language = payload.language
    if payload.low_detail_mode is not None:
        pref.low_detail_mode = payload.low_detail_mode
    if payload.reduced_motion is not None:
        pref.reduced_motion = payload.reduced_motion
    if payload.active_territory_id is not None:
        pref.active_territory_id = payload.active_territory_id
    if payload.active_scenario_id is not None:
        pref.active_scenario_id = payload.active_scenario_id

    db.commit()
    db.refresh(pref)
    return {
        "user_id": pref.user_id,
        "language": pref.language,
        "low_detail_mode": pref.low_detail_mode,
        "reduced_motion": pref.reduced_motion,
        "active_territory_id": pref.active_territory_id,
        "active_scenario_id": pref.active_scenario_id,
    }


@router.get("/admin/users")
def admin_list_users(
    user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return [
        {
            "id": u.id,
            "username": u.username,
            "full_name_ru": u.full_name_ru,
            "full_name_kk": u.full_name_kk,
            "role": u.role,
            "is_active": u.is_active,
        }
        for u in db.query(User).all()
    ]


@router.post("/admin/users")
def admin_create_user(
    payload: UserCreate,
    user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    if payload.role not in ("resident", "analyst", "admin"):
        raise HTTPException(status_code=400, detail="Invalid role")
    if db.query(User).filter(User.username == payload.username).first():
        raise HTTPException(status_code=409, detail="Username already exists")

    new_u = User(
        id=f"usr_{uuid.uuid4().hex[:8]}",
        username=payload.username,
        full_name_ru=payload.full_name_ru,
        full_name_kk=payload.full_name_kk,
        role=payload.role,
        is_active=True,
    )
    db.add(new_u)
    db.add(AuditLog(actor_id=user.id, actor_role=user.role, action="create_user", target_id=new_u.id, details={"role": payload.role}))
    db.commit()
    db.refresh(new_u)
    return {"id": new_u.id, "username": new_u.username, "role": new_u.role}


@router.patch("/admin/users/{target_user_id}")
def admin_update_user(
    target_user_id: str,
    payload: UserRoleUpdate,
    user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    if payload.role not in ("resident", "analyst", "admin"):
        raise HTTPException(status_code=400, detail="Invalid role")
    target = db.query(User).filter(User.id == target_user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    target.role = payload.role
    if payload.is_active is not None:
        target.is_active = payload.is_active
    db.add(AuditLog(actor_id=user.id, actor_role=user.role, action="update_user_role", target_id=target_user_id, details={"role": payload.role}))
    db.commit()
    return {"id": target.id, "role": target.role, "is_active": target.is_active}


@router.get("/admin/audit")
def admin_audit_log(
    user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(50).all()
    return [
        {
            "id": l.id,
            "actor_id": l.actor_id,
            "actor_role": l.actor_role,
            "action": l.action,
            "target_id": l.target_id,
            "details": l.details,
            "created_at": l.created_at.isoformat() if l.created_at else None,
        }
        for l in logs
    ]
