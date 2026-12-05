"""Territories, spatial features, search, and dataset sources router."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_
from ..database import get_db
from ..models import Territory, SpatialFeature, DatasetSource

router = APIRouter(prefix="/api", tags=["territories"])


def _territory_to_dict(t: Territory) -> dict:
    return {
        "id": t.id,
        "parent_id": t.parent_id,
        "level": t.level,
        "name_ru": t.name_ru,
        "name_kk": t.name_kk,
        "center_lon": t.center_lon,
        "center_lat": t.center_lat,
        "default_zoom": t.default_zoom,
        "bbox": t.bbox,
        "boundary_geojson": t.boundary_geojson,
        "population": t.population,
        "school_access_score": t.school_access_score,
        "transit_access_score": t.transit_access_score,
        "data_coverage_pct": t.data_coverage_pct,
        "has_calculated_scenarios": t.has_calculated_scenarios,
        "available_layers": t.available_layers,
        "available_calculations": t.available_calculations,
        "data_source": t.data_source,
        "updated_date": t.updated_date,
        "data_type": t.data_type,
    }


def _feature_to_dict(f: SpatialFeature) -> dict:
    return {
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


@router.get("/territories")
def list_territories(
    level: Optional[str] = None,
    min_school_access: float = 0.0,
    min_transit_access: float = 0.0,
    min_coverage: float = 0.0,
    only_with_scenarios: bool = False,
    db: Session = Depends(get_db),
):
    q = db.query(Territory)
    if level:
        q = q.filter(Territory.level == level)
    if min_school_access > 0:
        q = q.filter(Territory.school_access_score >= min_school_access)
    if min_transit_access > 0:
        q = q.filter(Territory.transit_access_score >= min_transit_access)
    if min_coverage > 0:
        q = q.filter(Territory.data_coverage_pct >= min_coverage)
    if only_with_scenarios:
        q = q.filter(Territory.has_calculated_scenarios == True)  # noqa: E712

    return [_territory_to_dict(t) for t in q.all()]


@router.get("/territories/{territory_id}")
def get_territory(territory_id: str, db: Session = Depends(get_db)):
    t = db.query(Territory).filter(Territory.id == territory_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Territory not found")
    datasets = db.query(DatasetSource).filter(DatasetSource.territory_id == territory_id).all()
    return {
        "territory": _territory_to_dict(t),
        "datasets": [
            {
                "id": d.id,
                "territory_id": d.territory_id,
                "name_ru": d.name_ru,
                "name_kk": d.name_kk,
                "category": d.category,
                "source_org": d.source_org,
                "source_url": d.source_url,
                "updated_date": d.updated_date,
                "data_type": d.data_type,
                "coverage_pct": d.coverage_pct,
                "record_count": d.record_count,
                "assumptions_ru": d.assumptions_ru,
                "assumptions_kk": d.assumptions_kk,
                "version_tag": d.version_tag,
            }
            for d in datasets
        ],
    }


@router.get("/territories/{territory_id}/features")
def get_territory_features(
    territory_id: str,
    feature_type: Optional[str] = None,
    db: Session = Depends(get_db),
):
    q = db.query(SpatialFeature).filter(SpatialFeature.territory_id == territory_id)
    if feature_type:
        q = q.filter(SpatialFeature.feature_type == feature_type)
    items = [_feature_to_dict(f) for f in q.all()]

    # When viewing city, also include pilot zone features so city level feels cohesive
    if territory_id == "city_kyzylorda" and not feature_type:
        pilot_items = db.query(SpatialFeature).filter(
            SpatialFeature.territory_id == "pilot_kyzylorda_center",
            SpatialFeature.feature_type.in_(["building", "school", "street", "bus_stop", "bus_route"]),
        ).all()
        items.extend([_feature_to_dict(f) for f in pilot_items])
    elif territory_id == "region_kyzylorda" and not feature_type:
        # Include all district & city schools and main streets at region level
        reg_items = db.query(SpatialFeature).filter(
            SpatialFeature.territory_id != "region_kyzylorda",
            SpatialFeature.feature_type.in_(["school", "street", "bus_route"]),
        ).all()
        items.extend([_feature_to_dict(f) for f in reg_items])

    return {"territory_id": territory_id, "count": len(items), "features": items}


@router.get("/directory")
def get_regional_directory(
    feature_type: str = Query(..., pattern="^(school|street|bus_route|building|bus_stop)$"),
    territory_id: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Return full regional + city + pilot directory for schools, buildings, streets, stops, or routes."""
    q = db.query(SpatialFeature).filter(SpatialFeature.feature_type == feature_type)
    if territory_id and territory_id != "region_kyzylorda":
        if territory_id == "city_kyzylorda":
            q = q.filter(SpatialFeature.territory_id.in_(["city_kyzylorda", "pilot_kyzylorda_center"]))
        else:
            q = q.filter(SpatialFeature.territory_id == territory_id)
    return [_feature_to_dict(f) for f in q.all()]


@router.get("/search")
def search_features(
    q: str = Query(..., min_length=1),
    territory_id: Optional[str] = None,
    db: Session = Depends(get_db),
):
    like_pat = f"%{q.strip()}%"
    query = db.query(SpatialFeature).filter(
        or_(
            SpatialFeature.name_ru.ilike(like_pat),
            SpatialFeature.name_kk.ilike(like_pat),
            SpatialFeature.address_ru.ilike(like_pat),
            SpatialFeature.address_kk.ilike(like_pat),
        )
    )
    if territory_id and territory_id != "region_kyzylorda":
        if territory_id == "city_kyzylorda":
            query = query.filter(SpatialFeature.territory_id.in_(["city_kyzylorda", "pilot_kyzylorda_center"]))
        else:
            query = query.filter(SpatialFeature.territory_id == territory_id)

    results = query.limit(30).all()
    return [_feature_to_dict(f) for f in results]


@router.get("/datasets")
def list_datasets(territory_id: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(DatasetSource)
    if territory_id:
        q = q.filter(DatasetSource.territory_id == territory_id)
    return [
        {
            "id": d.id,
            "territory_id": d.territory_id,
            "name_ru": d.name_ru,
            "name_kk": d.name_kk,
            "category": d.category,
            "source_org": d.source_org,
            "source_url": d.source_url,
            "updated_date": d.updated_date,
            "data_type": d.data_type,
            "coverage_pct": d.coverage_pct,
            "record_count": d.record_count,
            "assumptions_ru": d.assumptions_ru,
            "assumptions_kk": d.assumptions_kk,
            "version_tag": d.version_tag,
        }
        for d in q.all()
    ]
