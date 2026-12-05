"""Smart City Unified API Router: Module 1 (Defects/Incidents) + Shared Read Endpoints."""

import uuid
from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import (
    DefectReport,
    Incident,
    SocialFacility,
    IntercityRoute,
    PassengerDemandRequest,
    RoadClosure,
    User,
    AuditLog,
)
from ..auth import get_current_user, require_roles
from ..engine.defects import classify_defect, find_duplicate_candidates, CATEGORY_LABELS
from ..engine.auylbus import (
    build_demand_analytics,
    generate_schedule_options,
    time_to_min,
    min_to_time,
)
from ..engine.jolimpact import evaluate_closure_impact, compare_closure_priorities

router = APIRouter(prefix="/api/smart-city", tags=["smart_city"])


class DefectCreate(BaseModel):
    lon: float
    lat: float
    address_ru: str
    address_kk: Optional[str] = None
    description: str
    language: str = "ru"
    photo_data: Optional[str] = None


class IncidentMergeRequest(BaseModel):
    report_ids: List[str] = Field(..., min_length=1)
    title_ru: Optional[str] = None
    title_kk: Optional[str] = None
    priority: str = "high"
    assigned_crew: str = "Бригада №1 (Дорсервис Кызылорда)"


class IncidentStatusUpdate(BaseModel):
    status: str  # new | assigned | in_progress | resolved
    assigned_crew: Optional[str] = None


def _defect_to_dict(d: DefectReport, incident: Optional[Incident] = None) -> dict:
    return {
        "id": d.id,
        "reporter_id": d.reporter_id,
        "reporter_name": d.reporter_name,
        "lon": d.lon,
        "lat": d.lat,
        "address_ru": d.address_ru,
        "address_kk": d.address_kk,
        "description": d.description,
        "language": d.language,
        "has_photo": bool(d.photo_data),
        "photo_data": d.photo_data,
        "visual_signature": d.visual_signature,
        "ai_category": d.ai_category,
        "ai_confidence": d.ai_confidence,
        "ai_reason_ru": d.ai_reason_ru,
        "ai_reason_kk": d.ai_reason_kk,
        "duplicate_group_key": d.duplicate_group_key,
        "incident_id": d.incident_id,
        "incident_status": incident.status if incident else None,
        "incident_crew": incident.assigned_crew if incident else None,
        "status": d.status,
        "created_at": d.created_at.isoformat() if d.created_at else None,
    }


@router.get("/defects")
def list_defects(db: Session = Depends(get_db)):
    """List all defect reports alongside suggested duplicate clusters and unified incident status."""
    reports = db.query(DefectReport).order_by(DefectReport.created_at.desc()).all()
    incidents = {i.id: i for i in db.query(Incident).all()}

    items = [_defect_to_dict(r, incidents.get(r.incident_id) if r.incident_id else None) for r in reports]

    # Build ungrouped duplicate clusters for the Dispatcher panel
    clusters_map = {}
    for r in items:
        if r["incident_id"] is None and r["duplicate_group_key"]:
            clusters_map.setdefault(r["duplicate_group_key"], []).append(r)

    suggested_clusters = [
        {
            "group_key": gk,
            "ai_category": grp[0]["ai_category"],
            "count": len(grp),
            "address_ru": grp[0]["address_ru"],
            "address_kk": grp[0]["address_kk"],
            "lon": grp[0]["lon"],
            "lat": grp[0]["lat"],
            "report_ids": [g["id"] for g in grp],
            "reports": grp,
        }
        for gk, grp in clusters_map.items()
    ]

    return {
        "reports": items,
        "suggested_clusters": suggested_clusters,
        "incidents": [
            {
                "id": inc.id,
                "category": inc.category,
                "title_ru": inc.title_ru,
                "title_kk": inc.title_kk,
                "address_ru": inc.address_ru,
                "address_kk": inc.address_kk,
                "lon": inc.lon,
                "lat": inc.lat,
                "status": inc.status,
                "priority": inc.priority,
                "assigned_crew": inc.assigned_crew,
                "report_count": sum(1 for r in reports if r.incident_id == inc.id),
                "created_at": inc.created_at.isoformat() if inc.created_at else None,
            }
            for inc in sorted(incidents.values(), key=lambda x: x.created_at, reverse=True)
        ],
    }


@router.post("/defects")
def submit_defect(
    payload: DefectCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Module 1: Submit a resident defect (with or without photo), run AI classification & geo-deduplication."""
    ai_res = classify_defect(payload.description, payload.photo_data)

    existing = db.query(DefectReport).all()
    existing_dicts = [
        {
            "id": r.id,
            "lon": r.lon,
            "lat": r.lat,
            "ai_category": r.ai_category,
            "description": r.description,
            "visual_signature": r.visual_signature,
            "duplicate_group_key": r.duplicate_group_key,
            "incident_id": r.incident_id,
            "address_ru": r.address_ru,
            "address_kk": r.address_kk,
        }
        for r in existing
    ]

    candidates = find_duplicate_candidates(
        payload.lon,
        payload.lat,
        ai_res["category"],
        payload.description,
        ai_res["visual_signature"],
        existing_dicts,
    )

    group_key = (
        candidates[0]["duplicate_group_key"]
        if candidates and candidates[0].get("duplicate_group_key")
        else f"grp_{ai_res['category']}_{uuid.uuid4().hex[:6]}"
    )

    rep = DefectReport(
        id=f"def_{uuid.uuid4().hex[:8]}",
        reporter_id=user.id,
        reporter_name=user.full_name_kk if payload.language == "kk" else user.full_name_ru,
        lon=payload.lon,
        lat=payload.lat,
        address_ru=payload.address_ru,
        address_kk=payload.address_kk or payload.address_ru,
        description=payload.description,
        language=payload.language,
        photo_data=payload.photo_data,
        visual_signature=ai_res["visual_signature"],
        ai_category=ai_res["category"],
        ai_confidence=ai_res["confidence"],
        ai_reason_ru=ai_res["reason_ru"],
        ai_reason_kk=ai_res["reason_kk"],
        duplicate_group_key=group_key,
        incident_id=None,
        status="submitted",
    )
    db.add(rep)
    db.commit()
    db.refresh(rep)

    return {
        "report": _defect_to_dict(rep),
        "duplicate_candidates": candidates,
    }


@router.post("/incidents/merge")
def merge_defects_into_incident(
    payload: IncidentMergeRequest,
    user: User = Depends(require_roles("dispatcher", "analyst")),
    db: Session = Depends(get_db),
):
    """Module 1 Dispatcher: Confirm grouping of duplicate complaints into one single incident & crew task."""
    reports = db.query(DefectReport).filter(DefectReport.id.in_(payload.report_ids)).all()
    if not reports:
        raise HTTPException(status_code=404, detail="No matching defect reports found")

    primary = reports[0]
    cat_ru, cat_kk = CATEGORY_LABELS.get(primary.ai_category, ("Дефект", "Ақау"))
    inc_id = f"inc_{uuid.uuid4().hex[:8]}"
    inc = Incident(
        id=inc_id,
        category=primary.ai_category,
        title_ru=payload.title_ru or f"{cat_ru}: {primary.address_ru}",
        title_kk=payload.title_kk or f"{cat_kk}: {primary.address_kk}",
        address_ru=primary.address_ru,
        address_kk=primary.address_kk,
        lon=sum(r.lon for r in reports) / len(reports),
        lat=sum(r.lat for r in reports) / len(reports),
        status="assigned",
        priority=payload.priority,
        assigned_crew=payload.assigned_crew,
        confirmed_by=user.id,
    )
    db.add(inc)
    db.flush()

    for r in reports:
        r.incident_id = inc_id
        r.status = "grouped"

    db.add(AuditLog(
        actor_id=user.id,
        actor_role=user.role,
        action="merge_incident",
        target_id=inc_id,
        details={"merged_count": len(reports), "report_ids": payload.report_ids},
    ))
    db.commit()
    db.refresh(inc)

    return {
        "incident": {
            "id": inc.id,
            "category": inc.category,
            "title_ru": inc.title_ru,
            "title_kk": inc.title_kk,
            "status": inc.status,
            "priority": inc.priority,
            "assigned_crew": inc.assigned_crew,
            "report_count": len(reports),
        }
    }


@router.patch("/incidents/{incident_id}")
def update_incident_status(
    incident_id: str,
    payload: IncidentStatusUpdate,
    user: User = Depends(require_roles("dispatcher", "analyst")),
    db: Session = Depends(get_db),
):
    """Module 1 Dispatcher: Update unified incident status so all grouped residents see the change."""
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")
    inc.status = payload.status
    if payload.assigned_crew:
        inc.assigned_crew = payload.assigned_crew
    inc.updated_at = datetime.utcnow()

    if payload.status == "resolved":
        for r in db.query(DefectReport).filter(DefectReport.incident_id == incident_id).all():
            r.status = "resolved"

    db.commit()
    return {"id": inc.id, "status": inc.status, "assigned_crew": inc.assigned_crew}


@router.get("/overview")
def get_smart_city_overview(db: Session = Depends(get_db)):
    """Unified read overview of СЗО, AuylBus routes, demand requests, and road closures."""
    szo = db.query(SocialFacility).all()
    routes = db.query(IntercityRoute).all()
    reqs = db.query(PassengerDemandRequest).all()
    closures = db.query(RoadClosure).all()

    return {
        "social_facilities": [
            {
                "id": f.id,
                "facility_type": f.facility_type,
                "territory_id": f.territory_id,
                "name_ru": f.name_ru,
                "name_kk": f.name_kk,
                "address_ru": f.address_ru,
                "address_kk": f.address_kk,
                "lon": f.lon,
                "lat": f.lat,
                "road_segment_id": f.road_segment_id,
            }
            for f in szo
        ],
        "intercity_routes": [
            {
                "id": rt.id,
                "route_code": rt.route_code,
                "district_id": rt.district_id,
                "origin_village_ru": rt.origin_village_ru,
                "origin_village_kk": rt.origin_village_kk,
                "dest_center_ru": rt.dest_center_ru,
                "dest_center_kk": rt.dest_center_kk,
                "bus_capacity": rt.bus_capacity,
                "fleet_count": rt.fleet_count,
                "base_duration_min": rt.base_duration_min,
                "current_departures": rt.current_departures,
                "approved_departures": rt.approved_departures,
                "temp_stop_ru": rt.temp_stop_ru,
                "temp_stop_kk": rt.temp_stop_kk,
                "stop_names_ru": rt.stop_names_ru,
                "stop_names_kk": rt.stop_names_kk,
                "road_segment_ids": rt.road_segment_ids,
                "coordinates": rt.coordinates,
                "route_coords": rt.coordinates,
                "detour_coordinates": rt.detour_coordinates,
                "detour_extra_min": rt.detour_extra_min,
            }
            for rt in routes
        ],
        "passenger_requests": [
            {
                "id": rq.id,
                "route_id": rq.route_id,
                "origin_village_ru": rq.origin_village_ru,
                "origin_village_kk": rq.origin_village_kk,
                "dest_center_ru": rq.dest_center_ru,
                "dest_center_kk": rq.dest_center_kk,
                "day_of_week": rq.day_of_week,
                "target_arrival_time": rq.target_arrival_time,
                "passengers_count": rq.passengers_count,
                "assigned_departure": rq.assigned_departure,
                "status": rq.status,
            }
            for rq in reqs
        ],
        "road_closures": [
            {
                "id": cl.id,
                "road_segment_id": cl.road_segment_id,
                "road_name_ru": cl.road_name_ru,
                "road_name_kk": cl.road_name_kk,
                "reason_ru": cl.reason_ru,
                "reason_kk": cl.reason_kk,
                "lon": cl.lon,
                "lat": cl.lat,
                "start_time": cl.start_time,
                "end_time": cl.end_time,
                "detour_available": cl.detour_available,
                "detour_extra_min": cl.detour_extra_min,
                "status": cl.status,
                "selected_mitigation": cl.selected_mitigation,
                "carrier_confirmed": cl.carrier_confirmed,
            }
            for cl in closures
        ],
    }


# ==================== MODULE 2: AUYLBUS AI ====================

class PassengerRequestCreate(BaseModel):
    route_id: str
    day_of_week: str = "tuesday"
    target_arrival_time: str = "09:00"
    passengers_count: int = Field(default=1, ge=1, le=50)


class ScheduleApproveRequest(BaseModel):
    departures: List[str] = Field(..., min_length=1)


def _routes_dicts(db: Session) -> List[dict]:
    return [
        {
            "id": rt.id,
            "route_code": rt.route_code,
            "district_id": rt.district_id,
            "origin_village_ru": rt.origin_village_ru,
            "origin_village_kk": rt.origin_village_kk,
            "dest_center_ru": rt.dest_center_ru,
            "dest_center_kk": rt.dest_center_kk,
            "bus_capacity": rt.bus_capacity,
            "fleet_count": rt.fleet_count,
            "base_duration_min": rt.base_duration_min,
            "current_departures": rt.current_departures,
            "approved_departures": rt.approved_departures,
            "temp_stop_ru": rt.temp_stop_ru,
            "temp_stop_kk": rt.temp_stop_kk,
            "stop_names_ru": rt.stop_names_ru,
            "stop_names_kk": rt.stop_names_kk,
            "road_segment_ids": rt.road_segment_ids,
            "coordinates": rt.coordinates,
            "detour_coordinates": rt.detour_coordinates,
            "detour_extra_min": rt.detour_extra_min,
        }
        for rt in db.query(IntercityRoute).all()
    ]


def _requests_dicts(db: Session) -> List[dict]:
    return [
        {
            "id": rq.id,
            "passenger_id": rq.passenger_id,
            "route_id": rq.route_id,
            "origin_village_ru": rq.origin_village_ru,
            "origin_village_kk": rq.origin_village_kk,
            "dest_center_ru": rq.dest_center_ru,
            "dest_center_kk": rq.dest_center_kk,
            "day_of_week": rq.day_of_week,
            "target_arrival_time": rq.target_arrival_time,
            "passengers_count": rq.passengers_count,
            "assigned_departure": rq.assigned_departure,
            "status": rq.status,
        }
        for rq in db.query(PassengerDemandRequest).order_by(PassengerDemandRequest.created_at.desc()).all()
    ]


@router.get("/auylbus/analytics")
def get_auylbus_analytics(day_of_week: str = "tuesday", db: Session = Depends(get_db)):
    routes = _routes_dicts(db)
    reqs = _requests_dicts(db)
    analytics = build_demand_analytics(routes, reqs)
    route_options = [generate_schedule_options(r, reqs, day_of_week=day_of_week) for r in routes]
    return {
        "analytics": analytics,
        "routes": routes,
        "requests": reqs,
        "route_options": route_options,
    }


@router.get("/auylbus/routes/{route_id}/options")
def get_auylbus_route_options(route_id: str, day_of_week: str = "tuesday", db: Session = Depends(get_db)):
    routes = _routes_dicts(db)
    rt = next((r for r in routes if r["id"] == route_id), None)
    if not rt:
        raise HTTPException(status_code=404, detail="Intercity route not found")
    reqs = _requests_dicts(db)
    return generate_schedule_options(rt, reqs, day_of_week=day_of_week)


@router.post("/auylbus/requests")
def create_passenger_request(
    payload: PassengerRequestCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rt = db.query(IntercityRoute).filter(IntercityRoute.id == payload.route_id).first()
    if not rt:
        raise HTTPException(status_code=404, detail="Intercity route not found")

    deps = sorted(rt.approved_departures or rt.current_departures, key=time_to_min)
    target_min = time_to_min(payload.target_arrival_time)
    valid_deps = [d for d in deps if time_to_min(d) + rt.base_duration_min <= target_min]
    assigned = valid_deps[-1] if valid_deps else (deps[0] if deps else None)

    rq = PassengerDemandRequest(
        id=f"req_{uuid.uuid4().hex[:8]}",
        passenger_id=user.id,
        route_id=rt.id,
        origin_village_ru=rt.origin_village_ru,
        origin_village_kk=rt.origin_village_kk,
        dest_center_ru=rt.dest_center_ru,
        dest_center_kk=rt.dest_center_kk,
        day_of_week=payload.day_of_week.lower(),
        target_arrival_time=payload.target_arrival_time,
        passengers_count=payload.passengers_count,
        assigned_departure=assigned,
        status="scheduled" if valid_deps else "pending",
    )
    db.add(rq)
    db.commit()
    db.refresh(rq)
    return {
        "id": rq.id,
        "route_id": rq.route_id,
        "day_of_week": rq.day_of_week,
        "target_arrival_time": rq.target_arrival_time,
        "passengers_count": rq.passengers_count,
        "assigned_departure": rq.assigned_departure,
        "status": rq.status,
    }


@router.post("/auylbus/routes/{route_id}/approve-schedule")
def approve_auylbus_schedule(
    route_id: str,
    payload: ScheduleApproveRequest,
    user: User = Depends(require_roles("carrier", "analyst")),
    db: Session = Depends(get_db),
):
    rt = db.query(IntercityRoute).filter(IntercityRoute.id == route_id).first()
    if not rt:
        raise HTTPException(status_code=404, detail="Intercity route not found")

    cleaned = sorted(list(dict.fromkeys(payload.departures)), key=time_to_min)
    rt.approved_departures = cleaned

    # Update all passenger requests on this route so residents see the confirmed departure
    reqs = db.query(PassengerDemandRequest).filter(PassengerDemandRequest.route_id == route_id).all()
    for rq in reqs:
        t_min = time_to_min(rq.target_arrival_time)
        valid = [d for d in cleaned if time_to_min(d) + rt.base_duration_min <= t_min]
        if valid:
            rq.assigned_departure = valid[-1]
            rq.status = "scheduled"
        elif cleaned:
            rq.assigned_departure = cleaned[0]
            rq.status = "delayed"

    db.add(AuditLog(
        actor_id=user.id,
        actor_role=user.role,
        action="approve_auylbus_schedule",
        target_id=route_id,
        details={"departures": cleaned},
    ))
    db.commit()
    return {"route_id": route_id, "approved_departures": cleaned, "updated_requests": len(reqs)}


# ==================== MODULE 3: JOLIMPACT ====================

class ClosureCreate(BaseModel):
    road_segment_id: str
    road_name_ru: str
    road_name_kk: Optional[str] = None
    reason_ru: str
    reason_kk: Optional[str] = None
    lon: float = 65.4895
    lat: float = 44.8565
    start_time: str = "2026-12-05T08:00"
    end_time: str = "2026-12-05T18:00"
    detour_available: bool = True
    detour_extra_min: int = 14
    incident_id: Optional[str] = None


class MitigationConfirmRequest(BaseModel):
    mitigation_code: str  # early_departure | temp_stop


def _closures_dicts(db: Session) -> List[dict]:
    return [
        {
            "id": cl.id,
            "road_segment_id": cl.road_segment_id,
            "road_name_ru": cl.road_name_ru,
            "road_name_kk": cl.road_name_kk,
            "reason_ru": cl.reason_ru,
            "reason_kk": cl.reason_kk,
            "lon": cl.lon,
            "lat": cl.lat,
            "start_time": cl.start_time,
            "end_time": cl.end_time,
            "detour_available": cl.detour_available,
            "detour_extra_min": cl.detour_extra_min,
            "status": cl.status,
            "selected_mitigation": cl.selected_mitigation,
            "carrier_confirmed": cl.carrier_confirmed,
        }
        for cl in db.query(RoadClosure).order_by(RoadClosure.created_at.desc()).all()
    ]


@router.get("/jolimpact")
def get_jolimpact_analysis(db: Session = Depends(get_db)):
    routes = _routes_dicts(db)
    reqs = _requests_dicts(db)
    szo = [
        {
            "id": f.id,
            "facility_type": f.facility_type,
            "territory_id": f.territory_id,
            "name_ru": f.name_ru,
            "name_kk": f.name_kk,
            "address_ru": f.address_ru,
            "address_kk": f.address_kk,
            "lon": f.lon,
            "lat": f.lat,
            "road_segment_id": f.road_segment_id,
        }
        for f in db.query(SocialFacility).all()
    ]
    closures = _closures_dicts(db)
    impacts = [evaluate_closure_impact(cl, routes, reqs, szo) for cl in closures]
    priorities = compare_closure_priorities(closures, routes, reqs, szo)
    return {
        "closures": closures,
        "impacts": impacts,
        "priority_comparison": priorities,
        "social_facilities": szo,
    }


@router.post("/closures")
def create_road_closure(
    payload: ClosureCreate,
    user: User = Depends(require_roles("dispatcher", "analyst")),
    db: Session = Depends(get_db),
):
    cl = RoadClosure(
        id=f"clos_{uuid.uuid4().hex[:8]}",
        road_segment_id=payload.road_segment_id,
        road_name_ru=payload.road_name_ru,
        road_name_kk=payload.road_name_kk or payload.road_name_ru,
        reason_ru=payload.reason_ru,
        reason_kk=payload.reason_kk or payload.reason_ru,
        lon=payload.lon,
        lat=payload.lat,
        start_time=payload.start_time,
        end_time=payload.end_time,
        detour_available=payload.detour_available,
        detour_extra_min=payload.detour_extra_min,
        status="active",
        incident_id=payload.incident_id,
        created_by=user.id,
    )
    db.add(cl)
    db.add(AuditLog(
        actor_id=user.id,
        actor_role=user.role,
        action="create_road_closure",
        target_id=cl.id,
        details={"road_segment_id": cl.road_segment_id},
    ))
    db.commit()
    db.refresh(cl)
    return {"id": cl.id, "road_segment_id": cl.road_segment_id, "status": cl.status}


@router.post("/closures/{closure_id}/confirm-mitigation")
def confirm_closure_mitigation(
    closure_id: str,
    payload: MitigationConfirmRequest,
    user: User = Depends(require_roles("carrier", "analyst")),
    db: Session = Depends(get_db),
):
    """Step 5 of JolImpact: Carrier confirms mitigation -> updates AuylBus routes & resident cards."""
    cl = db.query(RoadClosure).filter(RoadClosure.id == closure_id).first()
    if not cl:
        raise HTTPException(status_code=404, detail="Road closure not found")
    if payload.mitigation_code not in ("early_departure", "temp_stop"):
        raise HTTPException(status_code=400, detail="mitigation_code must be 'early_departure' or 'temp_stop'")

    routes = db.query(IntercityRoute).all()
    affected = [r for r in routes if cl.road_segment_id in (r.road_segment_ids or [])]

    for rt in affected:
        base_deps = rt.approved_departures or rt.current_departures
        if payload.mitigation_code == "early_departure":
            shifted = [min_to_time(time_to_min(d) - rt.detour_extra_min) for d in base_deps]
            rt.approved_departures = shifted
            rt.temp_stop_ru = None
            rt.temp_stop_kk = None
            eff_dur = rt.base_duration_min + rt.detour_extra_min
        else:
            rt.approved_departures = base_deps
            rt.temp_stop_ru = f"Врем. ост. «Перед {cl.road_name_ru}»"
            rt.temp_stop_kk = f"Уақытша аялдама «{cl.road_name_kk} алды»"
            eff_dur = rt.base_duration_min + 5

        reqs = db.query(PassengerDemandRequest).filter(PassengerDemandRequest.route_id == rt.id).all()
        for rq in reqs:
            t_min = time_to_min(rq.target_arrival_time)
            valid = [d for d in rt.approved_departures if time_to_min(d) + eff_dur <= t_min]
            if valid:
                rq.assigned_departure = valid[-1]
                rq.status = "scheduled"

    cl.selected_mitigation = payload.mitigation_code
    cl.carrier_confirmed = True
    db.add(AuditLog(
        actor_id=user.id,
        actor_role=user.role,
        action="confirm_closure_mitigation",
        target_id=closure_id,
        details={"mitigation": payload.mitigation_code, "affected_routes": len(affected)},
    ))
    db.commit()
    return {"closure_id": closure_id, "mitigation": payload.mitigation_code, "carrier_confirmed": True}


@router.patch("/closures/{closure_id}/resolve")
def resolve_road_closure(
    closure_id: str,
    user: User = Depends(require_roles("dispatcher", "analyst")),
    db: Session = Depends(get_db),
):
    cl = db.query(RoadClosure).filter(RoadClosure.id == closure_id).first()
    if not cl:
        raise HTTPException(status_code=404, detail="Road closure not found")
    cl.status = "resolved"
    db.commit()
    return {"closure_id": closure_id, "status": "resolved"}
