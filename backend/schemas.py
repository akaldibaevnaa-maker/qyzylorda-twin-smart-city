"""Pydantic request and response schemas for Qyzylorda Twin API."""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ScenarioCreate(BaseModel):
    territory_id: str = "pilot_kyzylorda_center"
    name_ru: str
    name_kk: Optional[str] = None
    description_ru: str = ""
    description_kk: str = ""
    changes: List[Dict[str, Any]] = Field(default_factory=list)
    parameters: Dict[str, Any] = Field(default_factory=dict)
    is_published: bool = False


class ScenarioUpdate(BaseModel):
    name_ru: Optional[str] = None
    name_kk: Optional[str] = None
    description_ru: Optional[str] = None
    description_kk: Optional[str] = None
    changes: Optional[List[Dict[str, Any]]] = None
    parameters: Optional[Dict[str, Any]] = None
    note_ru: str = "Обновление сценария"
    note_kk: str = "Сценарийді жаңарту"


class ScenarioDuplicate(BaseModel):
    name_ru: Optional[str] = None
    name_kk: Optional[str] = None


class ScenarioPublishToggle(BaseModel):
    is_published: bool


class CompareRequest(BaseModel):
    scenario_ids: List[str]


class ForecastRequest(BaseModel):
    territory_id: str = "pilot_kyzylorda_center"
    current_capacity: int = 1330
    housing_growth_units_per_yr: int = 240
    demographic_multiplier: float = 1.0
    horizon_years: int = 5


class AssistantRequest(BaseModel):
    query: str
    scenario_id: str = "scen_baseline"
    language: str = "ru"


class ImportPayload(BaseModel):
    format: str  # geojson | csv
    category: str = "schools"  # schools | stops | geojson
    territory_id: str = "pilot_kyzylorda_center"
    dataset_name_ru: str = "Импортированный набор"
    dataset_name_kk: str = "Импортталған жинақ"
    source_org: str = "Загрузка администратора"
    updated_date: str = "2026-12-04"
    data_type: str = "estimated"  # source | estimated | demo
    raw_content: str


class PreferenceUpdate(BaseModel):
    language: Optional[str] = None
    low_detail_mode: Optional[bool] = None
    reduced_motion: Optional[bool] = None
    active_territory_id: Optional[str] = None
    active_scenario_id: Optional[str] = None


class UserRoleUpdate(BaseModel):
    role: str
    is_active: Optional[bool] = None


class UserCreate(BaseModel):
    username: str
    full_name_ru: str
    full_name_kk: str
    role: str = "resident"
