"""GeoJSON/CSV Import & CSV Export router."""

import csv
import io
import uuid
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import SpatialFeature, DatasetSource, Territory, Scenario, AuditLog, User
from ..schemas import ImportPayload
from ..auth import get_current_user, require_role
from ..engine.importer import validate_and_parse_geojson, validate_and_parse_csv

router = APIRouter(prefix="/api", tags=["import_export"])


@router.post("/import")
def import_dataset(
    payload: ImportPayload,
    user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    territory = db.query(Territory).filter(Territory.id == payload.territory_id).first()
    if not territory:
        raise HTTPException(status_code=404, detail="Target territory not found")

    fmt = payload.format.lower().strip()
    if fmt == "geojson":
        valid_feats, errors = validate_and_parse_geojson(
            payload.raw_content, payload.territory_id, payload.source_org, payload.updated_date, payload.data_type
        )
    elif fmt == "csv":
        valid_feats, errors = validate_and_parse_csv(
            payload.raw_content, payload.category, payload.territory_id, payload.source_org, payload.updated_date, payload.data_type
        )
    else:
        raise HTTPException(status_code=400, detail="Unsupported format: use 'geojson' or 'csv'")

    inserted = 0
    updated = 0
    for fdict in valid_feats:
        existing = db.query(SpatialFeature).filter(SpatialFeature.id == fdict["id"]).first()
        if existing:
            existing.geometry = fdict["geometry"]
            existing.properties = fdict["properties"]
            existing.name_ru = fdict["name_ru"]
            existing.name_kk = fdict["name_kk"]
            existing.data_source = fdict["data_source"]
            existing.updated_date = fdict["updated_date"]
            existing.data_type = fdict["data_type"]
            updated += 1
        else:
            db.add(SpatialFeature(**fdict))
            inserted += 1

    if valid_feats:
        ds = DatasetSource(
            id=f"ds_imp_{uuid.uuid4().hex[:8]}",
            territory_id=payload.territory_id,
            name_ru=payload.dataset_name_ru,
            name_kk=payload.dataset_name_kk,
            category=payload.category if fmt == "csv" else "geojson_layer",
            source_org=payload.source_org,
            updated_date=payload.updated_date,
            data_type=payload.data_type,
            coverage_pct=100.0 if not errors else round((len(valid_feats) / (len(valid_feats) + len(errors))) * 100.0, 1),
            record_count=len(valid_feats),
            assumptions_ru=f"Импорт {fmt.upper()} через панель администратора.",
            assumptions_kk=f"Әкімші панелі арқылы {fmt.upper()} импорты.",
            version_tag="v2026.import",
        )
        db.add(ds)
        db.add(AuditLog(
            actor_id=user.id,
            actor_role=user.role,
            action="import_dataset",
            target_id=payload.territory_id,
            details={"format": fmt, "inserted": inserted, "updated": updated, "errors": len(errors)},
        ))
        db.commit()

    return {
        "imported_count": inserted + updated,
        "inserted": inserted,
        "updated": updated,
        "error_count": len(errors),
        "errors": errors,
    }


@router.get("/export/scenario/{scenario_id}/csv")
def export_scenario_csv(
    scenario_id: str,
    lang: str = "ru",
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    scen = db.query(Scenario).filter(Scenario.id == scenario_id).first()
    if not scen:
        raise HTTPException(status_code=404, detail="Scenario not found")
    if user.role == "resident" and not scen.is_published:
        raise HTTPException(status_code=403, detail="Unpublished scenario")

    metrics = scen.metrics_result or {}
    kpis = metrics.get("kpis", {})
    quarters = metrics.get("quarters", [])
    schools = metrics.get("schools_load", [])

    output = io.StringIO()
    writer = csv.writer(output)

    if lang == "kk":
        writer.writerow(["Қызылорда цифрлық егізі — Сценарий есебі", scen.name_kk])
        writer.writerow(["Көрсеткіш", "Мәні"])
        writer.writerow(["Мектепке жаяу орташа уақыт (мин)", kpis.get("avg_walk_to_school_min", "")])
        writer.writerow(["15 мин аймағындағы үйлер (саны)", kpis.get("buildings_within_15min_count", "")])
        writer.writerow(["15 мин аймағындағы үйлер (%)", kpis.get("buildings_within_15min_pct", "")])
        writer.writerow(["Аймақтағы оқушылар (бағалау)", kpis.get("children_within_15min", "")])
        writer.writerow(["Мектептің макс. жүктемесі (%)", kpis.get("max_school_load_pct", "")])
        writer.writerow(["Аялдамаға қолжетімді үйлер", kpis.get("buildings_with_stop_access_count", "")])
        writer.writerow(["Орташа көлік сапары (мин)", kpis.get("avg_transit_trip_min", "")])
        writer.writerow(["Болжамды құны (млн KZT)", kpis.get("estimated_cost_kzt_mln", "")])
        writer.writerow([])
        writer.writerow(["Квартал", "Орт. жаяу (мин)", "Аялдамаға (мин)", "Көлік (мин)", "Өзгеріс (мин)", "Мәртебесі"])
        for q in quarters:
            writer.writerow([q["name_kk"], q["avg_walk_min"], q["avg_stop_walk_min"], q["avg_transit_min"], q["delta_walk_min"], q["status"]])
        writer.writerow([])
        writer.writerow(["Мектеп", "Сыйымдылығы", "Оқушылар", "Жүктеме (%)"])
        for s in schools:
            writer.writerow([s["name_kk"], s["capacity"], s["assigned_students"], s["load_pct"]])
    else:
        writer.writerow(["Qyzylorda Twin — Отчёт по сценарию", scen.name_ru])
        writer.writerow(["Показатель", "Значение"])
        writer.writerow(["Среднее время пешего пути до школы (мин)", kpis.get("avg_walk_to_school_min", "")])
        writer.writerow(["Жилые здания в 15-мин доступности (шт.)", kpis.get("buildings_within_15min_count", "")])
        writer.writerow(["Доля жилых зданий в 15-мин зоне (%)", kpis.get("buildings_within_15min_pct", "")])
        writer.writerow(["Школьников в 15-мин зоне (оценка)", kpis.get("children_within_15min", "")])
        writer.writerow(["Максимальная загрузка школы (%)", kpis.get("max_school_load_pct", "")])
        writer.writerow(["Зданий с доступом к остановке (шт.)", kpis.get("buildings_with_stop_access_count", "")])
        writer.writerow(["Среднее время поездки на транспорте (мин)", kpis.get("avg_transit_trip_min", "")])
        writer.writerow(["Ориентировочная стоимость (млн KZT)", kpis.get("estimated_cost_kzt_mln", "")])
        writer.writerow([])
        writer.writerow(["Квартал", "Пешком к школе (мин)", "До остановки (мин)", "Поездка (мин)", "Дельта пешком (мин)", "Статус"])
        for q in quarters:
            writer.writerow([q["name_ru"], q["avg_walk_min"], q["avg_stop_walk_min"], q["avg_transit_min"], q["delta_walk_min"], q["status"]])
        writer.writerow([])
        writer.writerow(["Школа", "Вместимость", "Учащихся", "Загрузка (%)"])
        for s in schools:
            writer.writerow([s["name_ru"], s["capacity"], s["assigned_students"], s["load_pct"]])

    csv_bytes = ("\ufeff" + output.getvalue()).encode("utf-8")
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="qyzylorda_{scenario_id}_{lang}.csv"'},
    )
