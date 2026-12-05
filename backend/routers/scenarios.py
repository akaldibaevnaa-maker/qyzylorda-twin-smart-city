"""Scenarios, versions, graph calculation, routing preview, and comparison router."""

import uuid
from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import Scenario, ScenarioVersion, Territory, SpatialFeature, AuditLog, User
from ..schemas import (
    ScenarioCreate,
    ScenarioUpdate,
    ScenarioDuplicate,
    ScenarioPublishToggle,
    CompareRequest,
)
from ..auth import get_current_user, require_role
from ..engine.calculator import calculate_scenario_metrics, apply_changes_to_features
from ..engine.routing import build_pedestrian_graph, compute_transit_trip

router = APIRouter(prefix="/api/scenarios", tags=["scenarios"])


def _load_territory_and_features(db: Session, territory_id: str):
    t = db.query(Territory).filter(Territory.id == territory_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Territory not found")
    feats = db.query(SpatialFeature).filter(SpatialFeature.territory_id == territory_id).all()
    feat_dicts = [
        {
            "id": f.id,
            "territory_id": f.territory_id,
            "feature_type": f.feature_type,
            "name_ru": f.name_ru,
            "name_kk": f.name_kk,
            "address_ru": f.address_ru,
            "address_kk": f.address_kk,
            "geometry": f.geometry,
            "properties": f.properties,
            "data_source": f.data_source,
            "updated_date": f.updated_date,
            "data_type": f.data_type,
        }
        for f in feats
    ]
    t_dict = {
        "id": t.id,
        "bbox": t.bbox,
        "name_ru": t.name_ru,
        "name_kk": t.name_kk,
    }
    return t_dict, feat_dicts


def _get_baseline_metrics(db: Session, territory_id: str) -> Optional[dict]:
    base = db.query(Scenario).filter(
        Scenario.territory_id == territory_id,
        Scenario.is_baseline == True,  # noqa: E712
    ).first()
    if base and base.metrics_result:
        return base.metrics_result
    return None


def _scenario_to_dict(s: Scenario, include_versions: bool = False) -> dict:
    data = {
        "id": s.id,
        "territory_id": s.territory_id,
        "name_ru": s.name_ru,
        "name_kk": s.name_kk,
        "description_ru": s.description_ru,
        "description_kk": s.description_kk,
        "is_baseline": s.is_baseline,
        "is_published": s.is_published,
        "preset_code": s.preset_code,
        "created_by": s.created_by,
        "dataset_version": s.dataset_version,
        "changes": s.changes,
        "parameters": s.parameters,
        "metrics_result": s.metrics_result,
        "created_at": s.created_at.isoformat() if s.created_at else None,
        "updated_at": s.updated_at.isoformat() if s.updated_at else None,
    }
    if include_versions:
        data["versions"] = [
            {
                "id": v.id,
                "version_number": v.version_number,
                "note_ru": v.note_ru,
                "note_kk": v.note_kk,
                "dataset_version": v.dataset_version,
                "changes_snapshot": v.changes_snapshot,
                "parameters_snapshot": v.parameters_snapshot,
                "created_by": v.created_by,
                "created_at": v.created_at.isoformat() if v.created_at else None,
            }
            for v in sorted(s.versions, key=lambda x: x.version_number, reverse=True)
        ]
    return data


@router.get("")
def list_scenarios(
    territory_id: Optional[str] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Scenario)
    if territory_id:
        q = q.filter(Scenario.territory_id == territory_id)
    if user.role == "resident":
        q = q.filter(Scenario.is_published == True)  # noqa: E712
    items = q.order_by(Scenario.is_baseline.desc(), Scenario.created_at.asc()).all()
    return [_scenario_to_dict(s, include_versions=True) for s in items]


@router.get("/{scenario_id}")
def get_scenario(
    scenario_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    s = db.query(Scenario).filter(Scenario.id == scenario_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Scenario not found")
    if user.role == "resident" and not s.is_published:
        raise HTTPException(status_code=403, detail="Unpublished scenario is hidden for residents")
    return _scenario_to_dict(s, include_versions=True)


@router.post("")
def create_scenario(
    payload: ScenarioCreate,
    user: User = Depends(require_role("analyst")),
    db: Session = Depends(get_db),
):
    t_dict, feats = _load_territory_and_features(db, payload.territory_id)
    base_metrics = _get_baseline_metrics(db, payload.territory_id)
    metrics = calculate_scenario_metrics(
        t_dict, feats, payload.changes, payload.parameters, baseline_metrics=base_metrics
    )

    sid = f"scen_{uuid.uuid4().hex[:8]}"
    scen = Scenario(
        id=sid,
        territory_id=payload.territory_id,
        name_ru=payload.name_ru,
        name_kk=payload.name_kk or payload.name_ru,
        description_ru=payload.description_ru,
        description_kk=payload.description_kk or payload.description_ru,
        is_baseline=False,
        is_published=payload.is_published if user.role == "admin" else False,
        preset_code="CUSTOM",
        created_by=user.id,
        dataset_version="v2026.11",
        changes=payload.changes,
        parameters=payload.parameters or {
            "walk_threshold_min": 15,
            "stop_walk_threshold_min": 6,
            "departure_time": "07:45",
            "use_schedule": True,
        },
        metrics_result=metrics,
    )
    db.add(scen)
    ver = ScenarioVersion(
        id=f"ver_{uuid.uuid4().hex[:8]}",
        scenario_id=sid,
        version_number=1,
        note_ru="Начальная версия",
        note_kk="Бастапқы нұсқа",
        dataset_version=scen.dataset_version,
        changes_snapshot=scen.changes,
        parameters_snapshot=scen.parameters,
        metrics_snapshot=metrics,
        created_by=user.id,
    )
    db.add(ver)
    db.add(AuditLog(actor_id=user.id, actor_role=user.role, action="create_scenario", target_id=sid, details={"name": payload.name_ru}))
    db.commit()
    db.refresh(scen)
    return _scenario_to_dict(scen, include_versions=True)


@router.put("/{scenario_id}")
def update_scenario(
    scenario_id: str,
    payload: ScenarioUpdate,
    user: User = Depends(require_role("analyst")),
    db: Session = Depends(get_db),
):
    scen = db.query(Scenario).filter(Scenario.id == scenario_id).first()
    if not scen:
        raise HTTPException(status_code=404, detail="Scenario not found")
    if scen.is_baseline and payload.changes is not None and len(payload.changes) > 0:
        raise HTTPException(status_code=400, detail="Cannot add modifications directly to Baseline scenario; duplicate it first.")

    if payload.name_ru is not None:
        scen.name_ru = payload.name_ru
    if payload.name_kk is not None:
        scen.name_kk = payload.name_kk
    if payload.description_ru is not None:
        scen.description_ru = payload.description_ru
    if payload.description_kk is not None:
        scen.description_kk = payload.description_kk
    if payload.changes is not None:
        scen.changes = payload.changes
    if payload.parameters is not None:
        scen.parameters = payload.parameters

    t_dict, feats = _load_territory_and_features(db, scen.territory_id)
    base_metrics = None if scen.is_baseline else _get_baseline_metrics(db, scen.territory_id)
    metrics = calculate_scenario_metrics(
        t_dict, feats, scen.changes, scen.parameters, baseline_metrics=base_metrics
    )
    scen.metrics_result = metrics
    scen.updated_at = datetime.utcnow()

    next_ver_num = max([v.version_number for v in scen.versions], default=0) + 1
    db.add(ScenarioVersion(
        id=f"ver_{uuid.uuid4().hex[:8]}",
        scenario_id=scen.id,
        version_number=next_ver_num,
        note_ru=payload.note_ru,
        note_kk=payload.note_kk,
        dataset_version=scen.dataset_version,
        changes_snapshot=scen.changes,
        parameters_snapshot=scen.parameters,
        metrics_snapshot=metrics,
        created_by=user.id,
    ))
    db.add(AuditLog(actor_id=user.id, actor_role=user.role, action="update_scenario", target_id=scen.id, details={"version": next_ver_num}))
    db.commit()
    db.refresh(scen)
    return _scenario_to_dict(scen, include_versions=True)


@router.post("/{scenario_id}/calculate")
def recalculate_scenario(
    scenario_id: str,
    user: User = Depends(require_role("analyst")),
    db: Session = Depends(get_db),
):
    scen = db.query(Scenario).filter(Scenario.id == scenario_id).first()
    if not scen:
        raise HTTPException(status_code=404, detail="Scenario not found")
    t_dict, feats = _load_territory_and_features(db, scen.territory_id)
    base_metrics = None if scen.is_baseline else _get_baseline_metrics(db, scen.territory_id)
    metrics = calculate_scenario_metrics(
        t_dict, feats, scen.changes, scen.parameters, baseline_metrics=base_metrics
    )
    scen.metrics_result = metrics
    scen.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(scen)
    return _scenario_to_dict(scen, include_versions=True)


@router.post("/{scenario_id}/duplicate")
def duplicate_scenario(
    scenario_id: str,
    payload: ScenarioDuplicate,
    user: User = Depends(require_role("analyst")),
    db: Session = Depends(get_db),
):
    src = db.query(Scenario).filter(Scenario.id == scenario_id).first()
    if not src:
        raise HTTPException(status_code=404, detail="Scenario not found")
    sid = f"scen_{uuid.uuid4().hex[:8]}"
    copy_scen = Scenario(
        id=sid,
        territory_id=src.territory_id,
        name_ru=payload.name_ru or f"{src.name_ru} (копия)",
        name_kk=payload.name_kk or f"{src.name_kk} (көшірме)",
        description_ru=src.description_ru,
        description_kk=src.description_kk,
        is_baseline=False,
        is_published=False,
        preset_code="CUSTOM",
        created_by=user.id,
        dataset_version=src.dataset_version,
        changes=src.changes,
        parameters=src.parameters,
        metrics_result=src.metrics_result,
    )
    db.add(copy_scen)
    db.add(ScenarioVersion(
        id=f"ver_{uuid.uuid4().hex[:8]}",
        scenario_id=sid,
        version_number=1,
        note_ru=f"Копия из «{src.name_ru}»",
        note_kk=f"«{src.name_kk}» көшірмесі",
        dataset_version=copy_scen.dataset_version,
        changes_snapshot=copy_scen.changes,
        parameters_snapshot=copy_scen.parameters,
        metrics_snapshot=copy_scen.metrics_result,
        created_by=user.id,
    ))
    db.commit()
    db.refresh(copy_scen)
    return _scenario_to_dict(copy_scen, include_versions=True)


@router.post("/{scenario_id}/revert/{version_id}")
def revert_scenario_version(
    scenario_id: str,
    version_id: str,
    user: User = Depends(require_role("analyst")),
    db: Session = Depends(get_db),
):
    scen = db.query(Scenario).filter(Scenario.id == scenario_id).first()
    ver = db.query(ScenarioVersion).filter(
        ScenarioVersion.id == version_id,
        ScenarioVersion.scenario_id == scenario_id,
    ).first()
    if not scen or not ver:
        raise HTTPException(status_code=404, detail="Scenario or version not found")

    scen.changes = ver.changes_snapshot
    scen.parameters = ver.parameters_snapshot
    t_dict, feats = _load_territory_and_features(db, scen.territory_id)
    base_metrics = None if scen.is_baseline else _get_baseline_metrics(db, scen.territory_id)
    scen.metrics_result = calculate_scenario_metrics(
        t_dict, feats, scen.changes, scen.parameters, baseline_metrics=base_metrics
    )
    scen.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(scen)
    return _scenario_to_dict(scen, include_versions=True)


@router.post("/{scenario_id}/publish")
def publish_scenario(
    scenario_id: str,
    payload: ScenarioPublishToggle,
    user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    scen = db.query(Scenario).filter(Scenario.id == scenario_id).first()
    if not scen:
        raise HTTPException(status_code=404, detail="Scenario not found")
    scen.is_published = payload.is_published
    db.add(AuditLog(actor_id=user.id, actor_role=user.role, action="publish_scenario", target_id=scenario_id, details={"is_published": payload.is_published}))
    db.commit()
    db.refresh(scen)
    return _scenario_to_dict(scen, include_versions=True)


@router.delete("/{scenario_id}")
def delete_scenario(
    scenario_id: str,
    user: User = Depends(require_role("analyst")),
    db: Session = Depends(get_db),
):
    scen = db.query(Scenario).filter(Scenario.id == scenario_id).first()
    if not scen:
        raise HTTPException(status_code=404, detail="Scenario not found")
    if scen.is_baseline:
        raise HTTPException(status_code=400, detail="Cannot delete Baseline scenario")
    db.delete(scen)
    db.add(AuditLog(actor_id=user.id, actor_role=user.role, action="delete_scenario", target_id=scenario_id, details={}))
    db.commit()
    return {"deleted": True, "id": scenario_id}


@router.post("/compare")
def compare_scenarios(
    payload: CompareRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    scenarios = db.query(Scenario).filter(Scenario.id.in_(payload.scenario_ids)).all()
    if user.role == "resident":
        scenarios = [s for s in scenarios if s.is_published]
    if not scenarios:
        raise HTTPException(status_code=404, detail="No scenarios found to compare")

    # Sort in requested order
    by_id = {s.id: s for s in scenarios}
    ordered = [by_id[sid] for sid in payload.scenario_ids if sid in by_id]

    items = []
    for s in ordered:
        kpis = (s.metrics_result or {}).get("kpis", {})
        items.append({
            "id": s.id,
            "name_ru": s.name_ru,
            "name_kk": s.name_kk,
            "preset_code": s.preset_code,
            "is_baseline": s.is_baseline,
            "kpis": kpis,
            "deltas_vs_baseline": (s.metrics_result or {}).get("deltas_vs_baseline", {}),
            "schools_load": (s.metrics_result or {}).get("schools_load", []),
            "quarters": (s.metrics_result or {}).get("quarters", []),
        })

    # Determine winners per metric & per quarter
    winners = {}
    if items:
        winners["fastest_walk"] = min(items, key=lambda x: x["kpis"].get("avg_walk_to_school_min", 999))["id"]
        winners["highest_15min_coverage"] = max(items, key=lambda x: x["kpis"].get("buildings_within_15min_pct", 0))["id"]
        winners["lowest_max_school_load"] = min(items, key=lambda x: x["kpis"].get("max_school_load_pct", 999))["id"]
        winners["best_transit_time"] = min(items, key=lambda x: x["kpis"].get("avg_transit_trip_min", 999))["id"]

    # Quarter winners across compared non-baseline scenarios
    quarter_winners = []
    if items and items[0]["quarters"]:
        for qi, q in enumerate(items[0]["quarters"]):
            qid = q["id"]
            best_sc = min(
                items,
                key=lambda sc: (
                    sc["quarters"][qi]["avg_walk_min"] + sc["quarters"][qi]["avg_stop_walk_min"]
                    if qi < len(sc["quarters"])
                    else 999
                ),
            )
            quarter_winners.append({
                "quarter_id": qid,
                "name_ru": q["name_ru"],
                "name_kk": q["name_kk"],
                "winner_scenario_id": best_sc["id"],
                "winner_name_ru": best_sc["name_ru"],
                "winner_name_kk": best_sc["name_kk"],
            })

    return {"scenarios": items, "winners": winners, "quarter_winners": quarter_winners}


@router.get("/{scenario_id}/routing-preview")
def preview_point_routing(
    scenario_id: str,
    lon: float = Query(...),
    lat: float = Query(...),
    db: Session = Depends(get_db),
):
    scen = db.query(Scenario).filter(Scenario.id == scenario_id).first()
    if not scen:
        raise HTTPException(status_code=404, detail="Scenario not found")
    _, feats = _load_territory_and_features(db, scen.territory_id)
    eff_features, _ = apply_changes_to_features(feats, scen.changes)
    graph = build_pedestrian_graph(eff_features, scen.changes)

    schools = [f for f in eff_features if f["feature_type"] == "school"]
    stops = [f for f in eff_features if f["feature_type"] == "bus_stop"]
    routes = [f for f in eff_features if f["feature_type"] == "bus_route"]
    stops_by_id = {s["id"]: s for s in stops}

    best_school = None
    best_school_path = {"time_min": 999.0, "coordinates": []}
    for sch in schools:
        sx, sy = sch["properties"]["centroid"]
        sp = graph.shortest_path(lon, lat, sx, sy)
        if sp["time_min"] < best_school_path["time_min"]:
            best_school_path = sp
            best_school = sch

    best_stop = None
    best_stop_path = {"time_min": 999.0, "coordinates": []}
    for st in stops:
        stx, sty = st["geometry"]["coordinates"]
        sp = graph.shortest_path(lon, lat, stx, sty)
        if sp["time_min"] < best_stop_path["time_min"]:
            best_stop_path = sp
            best_stop = st

    params = scen.parameters or {}
    transit = compute_transit_trip(
        graph, lon, lat, 65.4995, 44.8525, stops_by_id, routes,
        departure_time=str(params.get("departure_time", "07:45")),
        use_schedule=bool(params.get("use_schedule", True)),
    )

    return {
        "nearest_school": {
            "id": best_school["id"] if best_school else None,
            "name_ru": best_school["name_ru"] if best_school else "",
            "name_kk": best_school["name_kk"] if best_school else "",
            **best_school_path,
        },
        "nearest_stop": {
            "id": best_stop["id"] if best_stop else None,
            "name_ru": best_stop["name_ru"] if best_stop else "",
            "name_kk": best_stop["name_kk"] if best_stop else "",
            **best_stop_path,
        },
        "transit_trip": transit,
    }
