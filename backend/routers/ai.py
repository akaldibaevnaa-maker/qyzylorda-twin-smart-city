"""AI Forecast & Bilingual Scenario Assistant router."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import Scenario, SpatialFeature, User
from ..schemas import ForecastRequest, AssistantRequest
from ..auth import get_current_user
from ..engine.forecast import run_school_demand_forecast
from ..engine.assistant import answer_scenario_question

router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.post("/forecast")
def ai_forecast(payload: ForecastRequest):
    return run_school_demand_forecast(
        territory_id=payload.territory_id,
        current_capacity=payload.current_capacity,
        housing_growth_units_per_yr=payload.housing_growth_units_per_yr,
        demographic_multiplier=payload.demographic_multiplier,
        horizon_years=payload.horizon_years,
    )


@router.post("/assistant")
def ai_assistant(
    payload: AssistantRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    scen = db.query(Scenario).filter(Scenario.id == payload.scenario_id).first()
    if not scen:
        raise HTTPException(status_code=404, detail="Scenario not found")
    if user.role == "resident" and not scen.is_published:
        raise HTTPException(status_code=403, detail="Unpublished scenario")

    baseline = db.query(Scenario).filter(
        Scenario.territory_id == scen.territory_id,
        Scenario.is_baseline == True,  # noqa: E712
    ).first()
    feats = db.query(SpatialFeature).filter(SpatialFeature.territory_id == scen.territory_id).all()
    feat_dicts = [
        {
            "id": f.id,
            "feature_type": f.feature_type,
            "geometry": f.geometry,
            "properties": f.properties,
        }
        for f in feats
    ]
    scen_dict = {
        "id": scen.id,
        "name_ru": scen.name_ru,
        "name_kk": scen.name_kk,
        "metrics_result": scen.metrics_result,
    }
    base_dict = (
        {"id": baseline.id, "metrics_result": baseline.metrics_result}
        if baseline
        else None
    )
    return answer_scenario_question(
        query=payload.query,
        scenario=scen_dict,
        baseline=base_dict,
        features=feat_dicts,
        preferred_lang=payload.language,
    )
