"""SQLAlchemy ORM models for Qyzylorda Twin."""

from datetime import datetime
from sqlalchemy import (
    Column,
    Integer,
    String,
    Float,
    Boolean,
    Text,
    DateTime,
    ForeignKey,
    JSON,
)
from sqlalchemy.orm import relationship
from .database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(String(64), primary_key=True)
    username = Column(String(120), unique=True, nullable=False)
    full_name_ru = Column(String(200), nullable=False)
    full_name_kk = Column(String(200), nullable=False)
    role = Column(String(32), nullable=False, default="resident")  # resident | analyst | admin
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class Territory(Base):
    __tablename__ = "territories"

    id = Column(String(64), primary_key=True)
    parent_id = Column(String(64), ForeignKey("territories.id"), nullable=True)
    level = Column(String(32), nullable=False)  # region | district | city | pilot
    name_ru = Column(String(200), nullable=False)
    name_kk = Column(String(200), nullable=False)
    center_lon = Column(Float, nullable=False)
    center_lat = Column(Float, nullable=False)
    default_zoom = Column(Float, nullable=False, default=12.0)
    bbox = Column(JSON, nullable=False)  # [min_lon, min_lat, max_lon, max_lat]
    boundary_geojson = Column(JSON, nullable=False)
    population = Column(Integer, nullable=False, default=0)
    school_access_score = Column(Float, nullable=False, default=0.0)
    transit_access_score = Column(Float, nullable=False, default=0.0)
    data_coverage_pct = Column(Float, nullable=False, default=0.0)
    has_calculated_scenarios = Column(Boolean, default=False, nullable=False)
    available_layers = Column(JSON, nullable=False, default=list)
    available_calculations = Column(JSON, nullable=False, default=list)
    data_source = Column(String(255), nullable=False)
    updated_date = Column(String(32), nullable=False)
    data_type = Column(String(32), nullable=False, default="estimated")  # source | estimated | demo


class DatasetSource(Base):
    __tablename__ = "dataset_sources"

    id = Column(String(64), primary_key=True)
    territory_id = Column(String(64), ForeignKey("territories.id"), nullable=False)
    name_ru = Column(String(255), nullable=False)
    name_kk = Column(String(255), nullable=False)
    category = Column(String(64), nullable=False)  # buildings | schools | transit | network | demographics
    source_org = Column(String(255), nullable=False)
    source_url = Column(String(512), nullable=True)
    updated_date = Column(String(32), nullable=False)
    data_type = Column(String(32), nullable=False)  # source | estimated | demo
    coverage_pct = Column(Float, nullable=False, default=100.0)
    record_count = Column(Integer, nullable=False, default=0)
    assumptions_ru = Column(Text, nullable=False, default="")
    assumptions_kk = Column(Text, nullable=False, default="")
    version_tag = Column(String(64), nullable=False, default="v1.0-2026")


class SpatialFeature(Base):
    __tablename__ = "spatial_features"

    id = Column(String(64), primary_key=True)
    territory_id = Column(String(64), ForeignKey("territories.id"), nullable=False, index=True)
    feature_type = Column(String(64), nullable=False, index=True)
    # feature_type: quarter | building | school | bus_stop | bus_route | street | sidewalk | crossing | regional_link | settlement
    name_ru = Column(String(255), nullable=False)
    name_kk = Column(String(255), nullable=False)
    address_ru = Column(String(255), nullable=True)
    address_kk = Column(String(255), nullable=True)
    geometry = Column(JSON, nullable=False)  # GeoJSON geometry
    properties = Column(JSON, nullable=False, default=dict)
    data_source = Column(String(255), nullable=False, default="Pilot Zone Registry")
    updated_date = Column(String(32), nullable=False, default="2026-11-15")
    data_type = Column(String(32), nullable=False, default="estimated")


class Scenario(Base):
    __tablename__ = "scenarios"

    id = Column(String(64), primary_key=True)
    territory_id = Column(String(64), ForeignKey("territories.id"), nullable=False, index=True)
    name_ru = Column(String(255), nullable=False)
    name_kk = Column(String(255), nullable=False)
    description_ru = Column(Text, nullable=False, default="")
    description_kk = Column(Text, nullable=False, default="")
    is_baseline = Column(Boolean, default=False, nullable=False)
    is_published = Column(Boolean, default=True, nullable=False)
    preset_code = Column(String(32), nullable=True)  # BASELINE | A | B | C | CUSTOM
    created_by = Column(String(64), nullable=False, default="analyst_1")
    dataset_version = Column(String(64), nullable=False, default="v2026.11")
    changes = Column(JSON, nullable=False, default=list)
    parameters = Column(JSON, nullable=False, default=dict)
    metrics_result = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    versions = relationship("ScenarioVersion", back_populates="scenario", cascade="all, delete-orphan")


class ScenarioVersion(Base):
    __tablename__ = "scenario_versions"

    id = Column(String(64), primary_key=True)
    scenario_id = Column(String(64), ForeignKey("scenarios.id"), nullable=False, index=True)
    version_number = Column(Integer, nullable=False)
    note_ru = Column(String(255), nullable=False)
    note_kk = Column(String(255), nullable=False)
    dataset_version = Column(String(64), nullable=False)
    changes_snapshot = Column(JSON, nullable=False)
    parameters_snapshot = Column(JSON, nullable=False)
    metrics_snapshot = Column(JSON, nullable=True)
    created_by = Column(String(64), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    scenario = relationship("Scenario", back_populates="versions")


class UserPreference(Base):
    __tablename__ = "user_preferences"

    id = Column(String(64), primary_key=True)
    user_id = Column(String(64), nullable=False, default="default")
    language = Column(String(8), nullable=False, default="ru")
    low_detail_mode = Column(Boolean, default=False, nullable=False)
    reduced_motion = Column(Boolean, default=False, nullable=False)
    active_territory_id = Column(String(64), nullable=False, default="pilot_kyzylorda_center")
    active_scenario_id = Column(String(64), nullable=False, default="scen_baseline")
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    actor_id = Column(String(64), nullable=False)
    actor_role = Column(String(32), nullable=False)
    action = Column(String(128), nullable=False)
    target_id = Column(String(128), nullable=True)
    details = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)


# ==================== UNIFIED SMART CITY MODELS (Modules 1, 2, 3) ====================

class Incident(Base):
    """Module 1: Unified incident grouping duplicate resident defect reports for one crew task."""
    __tablename__ = "incidents"

    id = Column(String(64), primary_key=True)
    category = Column(String(64), nullable=False, index=True)  # pothole | streetlight | water_leak | bus_stop_damage
    title_ru = Column(String(255), nullable=False)
    title_kk = Column(String(255), nullable=False)
    address_ru = Column(String(255), nullable=False)
    address_kk = Column(String(255), nullable=False)
    lon = Column(Float, nullable=False)
    lat = Column(Float, nullable=False)
    road_segment_id = Column(String(64), nullable=True)
    status = Column(String(32), nullable=False, default="new")  # new | assigned | in_progress | resolved
    priority = Column(String(16), nullable=False, default="medium")  # low | medium | high | critical
    assigned_crew = Column(String(120), nullable=True)
    confirmed_by = Column(String(64), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class DefectReport(Base):
    """Module 1: Citizen infrastructure defect submission with AI classification & deduplication."""
    __tablename__ = "defect_reports"

    id = Column(String(64), primary_key=True)
    reporter_id = Column(String(64), nullable=False, default="resident_1")
    reporter_name = Column(String(120), nullable=False, default="Житель Кызылорды")
    lon = Column(Float, nullable=False)
    lat = Column(Float, nullable=False)
    address_ru = Column(String(255), nullable=False)
    address_kk = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    language = Column(String(8), nullable=False, default="ru")
    photo_data = Column(Text, nullable=True)  # optional base64 or asset URL
    visual_signature = Column(String(64), nullable=True)
    ai_category = Column(String(64), nullable=False)
    ai_confidence = Column(Float, nullable=False, default=0.85)
    ai_reason_ru = Column(String(255), nullable=False, default="")
    ai_reason_kk = Column(String(255), nullable=False, default="")
    duplicate_group_key = Column(String(64), nullable=True, index=True)
    incident_id = Column(String(64), ForeignKey("incidents.id"), nullable=True, index=True)
    status = Column(String(32), nullable=False, default="submitted")  # submitted | grouped | resolved
    created_at = Column(DateTime, default=datetime.utcnow)


class SocialFacility(Base):
    """Module 3: Socially significant facilities (СЗО: schools, clinics/hospitals, ЦОН/ХҚКО)."""
    __tablename__ = "social_facilities"

    id = Column(String(64), primary_key=True)
    facility_type = Column(String(32), nullable=False, index=True)  # school | clinic | tson
    territory_id = Column(String(64), nullable=False, default="city_kyzylorda")
    name_ru = Column(String(255), nullable=False)
    name_kk = Column(String(255), nullable=False)
    address_ru = Column(String(255), nullable=False)
    address_kk = Column(String(255), nullable=False)
    lon = Column(Float, nullable=False)
    lat = Column(Float, nullable=False)
    road_segment_id = Column(String(64), nullable=True)


class IntercityRoute(Base):
    """Module 2 & 3: AuylBus inter-village/district-center routes linked to road segments."""
    __tablename__ = "intercity_routes"

    id = Column(String(64), primary_key=True)
    route_code = Column(String(32), nullable=False)
    origin_village_ru = Column(String(160), nullable=False)
    origin_village_kk = Column(String(160), nullable=False)
    dest_center_ru = Column(String(160), nullable=False)
    dest_center_kk = Column(String(160), nullable=False)
    district_id = Column(String(64), nullable=False, default="city_kyzylorda")
    bus_capacity = Column(Integer, nullable=False, default=42)
    fleet_count = Column(Integer, nullable=False, default=3)
    base_duration_min = Column(Integer, nullable=False, default=35)
    current_departures = Column(JSON, nullable=False, default=list)  # ["07:00", "08:00", ...]
    approved_departures = Column(JSON, nullable=True)
    temp_stop_ru = Column(String(200), nullable=True)
    temp_stop_kk = Column(String(200), nullable=True)
    stop_names_ru = Column(JSON, nullable=False, default=list)
    stop_names_kk = Column(JSON, nullable=False, default=list)
    road_segment_ids = Column(JSON, nullable=False, default=list)
    coordinates = Column(JSON, nullable=False, default=list)  # [[lon, lat], ...]
    detour_coordinates = Column(JSON, nullable=True)
    detour_extra_min = Column(Integer, nullable=False, default=14)


class PassengerDemandRequest(Base):
    """Module 2 & 3: Resident inter-village trip demand request with target arrival time."""
    __tablename__ = "passenger_demand_requests"

    id = Column(String(64), primary_key=True)
    passenger_id = Column(String(64), nullable=False, default="resident_1")
    route_id = Column(String(64), ForeignKey("intercity_routes.id"), nullable=False, index=True)
    origin_village_ru = Column(String(160), nullable=False)
    origin_village_kk = Column(String(160), nullable=False)
    dest_center_ru = Column(String(160), nullable=False)
    dest_center_kk = Column(String(160), nullable=False)
    day_of_week = Column(String(16), nullable=False, default="tuesday")  # monday..sunday
    target_arrival_time = Column(String(8), nullable=False, default="09:00")
    passengers_count = Column(Integer, nullable=False, default=1)
    assigned_departure = Column(String(8), nullable=True)
    status = Column(String(32), nullable=False, default="pending")  # pending | scheduled | delayed
    created_at = Column(DateTime, default=datetime.utcnow)


class RoadClosure(Base):
    """Module 3: Road closure / repair linking road segments to AuylBus routes & СЗО impact."""
    __tablename__ = "road_closures"

    id = Column(String(64), primary_key=True)
    road_segment_id = Column(String(64), nullable=False, index=True)
    road_name_ru = Column(String(255), nullable=False)
    road_name_kk = Column(String(255), nullable=False)
    reason_ru = Column(String(255), nullable=False)
    reason_kk = Column(String(255), nullable=False)
    lon = Column(Float, nullable=False)
    lat = Column(Float, nullable=False)
    start_time = Column(String(32), nullable=False)
    end_time = Column(String(32), nullable=False)
    detour_available = Column(Boolean, default=True, nullable=False)
    detour_extra_min = Column(Integer, nullable=False, default=15)
    status = Column(String(32), nullable=False, default="active")  # active | resolved
    selected_mitigation = Column(String(32), nullable=True)  # early_departure | temp_stop
    carrier_confirmed = Column(Boolean, default=False, nullable=False)
    incident_id = Column(String(64), ForeignKey("incidents.id"), nullable=True)
    created_by = Column(String(64), nullable=False, default="dispatcher_1")
    created_at = Column(DateTime, default=datetime.utcnow)
