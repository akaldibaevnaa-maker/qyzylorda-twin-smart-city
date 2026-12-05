-- Qyzylorda Twin — PostgreSQL + PostGIS Initial Schema Migration (001)
-- Compatible with PostgreSQL 15+ and PostGIS 3.4+

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) PRIMARY KEY,
    username VARCHAR(120) UNIQUE NOT NULL,
    full_name_ru VARCHAR(200) NOT NULL,
    full_name_kk VARCHAR(200) NOT NULL,
    role VARCHAR(32) NOT NULL CHECK (role IN ('resident', 'analyst', 'admin')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS territories (
    id VARCHAR(64) PRIMARY KEY,
    parent_id VARCHAR(64) REFERENCES territories(id) ON DELETE SET NULL,
    level VARCHAR(32) NOT NULL CHECK (level IN ('region', 'district', 'city', 'pilot')),
    name_ru VARCHAR(200) NOT NULL,
    name_kk VARCHAR(200) NOT NULL,
    center_geom GEOMETRY(Point, 4326) NOT NULL,
    boundary_geom GEOMETRY(MultiPolygon, 4326) NOT NULL,
    default_zoom DOUBLE PRECISION NOT NULL DEFAULT 12.0,
    population INTEGER NOT NULL DEFAULT 0,
    school_access_score DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    transit_access_score DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    data_coverage_pct DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    has_calculated_scenarios BOOLEAN NOT NULL DEFAULT FALSE,
    available_layers JSONB NOT NULL DEFAULT '[]'::jsonb,
    available_calculations JSONB NOT NULL DEFAULT '[]'::jsonb,
    data_source VARCHAR(255) NOT NULL,
    updated_date VARCHAR(32) NOT NULL,
    data_type VARCHAR(32) NOT NULL CHECK (data_type IN ('source', 'estimated', 'demo'))
);

CREATE INDEX IF NOT EXISTS idx_territories_boundary_geom ON territories USING GIST (boundary_geom);
CREATE INDEX IF NOT EXISTS idx_territories_level ON territories (level);

CREATE TABLE IF NOT EXISTS dataset_sources (
    id VARCHAR(64) PRIMARY KEY,
    territory_id VARCHAR(64) NOT NULL REFERENCES territories(id) ON DELETE CASCADE,
    name_ru VARCHAR(255) NOT NULL,
    name_kk VARCHAR(255) NOT NULL,
    category VARCHAR(64) NOT NULL,
    source_org VARCHAR(255) NOT NULL,
    source_url VARCHAR(512),
    updated_date VARCHAR(32) NOT NULL,
    data_type VARCHAR(32) NOT NULL CHECK (data_type IN ('source', 'estimated', 'demo')),
    coverage_pct DOUBLE PRECISION NOT NULL DEFAULT 100.0,
    record_count INTEGER NOT NULL DEFAULT 0,
    assumptions_ru TEXT NOT NULL DEFAULT '',
    assumptions_kk TEXT NOT NULL DEFAULT '',
    version_tag VARCHAR(64) NOT NULL DEFAULT 'v1.0-2026'
);

CREATE TABLE IF NOT EXISTS spatial_features (
    id VARCHAR(64) PRIMARY KEY,
    territory_id VARCHAR(64) NOT NULL REFERENCES territories(id) ON DELETE CASCADE,
    feature_type VARCHAR(64) NOT NULL,
    name_ru VARCHAR(255) NOT NULL,
    name_kk VARCHAR(255) NOT NULL,
    address_ru VARCHAR(255),
    address_kk VARCHAR(255),
    geom GEOMETRY(Geometry, 4326) NOT NULL,
    properties JSONB NOT NULL DEFAULT '{}'::jsonb,
    data_source VARCHAR(255) NOT NULL,
    updated_date VARCHAR(32) NOT NULL,
    data_type VARCHAR(32) NOT NULL CHECK (data_type IN ('source', 'estimated', 'demo'))
);

CREATE INDEX IF NOT EXISTS idx_spatial_features_geom ON spatial_features USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_spatial_features_territory_type ON spatial_features (territory_id, feature_type);

CREATE TABLE IF NOT EXISTS scenarios (
    id VARCHAR(64) PRIMARY KEY,
    territory_id VARCHAR(64) NOT NULL REFERENCES territories(id) ON DELETE CASCADE,
    name_ru VARCHAR(255) NOT NULL,
    name_kk VARCHAR(255) NOT NULL,
    description_ru TEXT NOT NULL DEFAULT '',
    description_kk TEXT NOT NULL DEFAULT '',
    is_baseline BOOLEAN NOT NULL DEFAULT FALSE,
    is_published BOOLEAN NOT NULL DEFAULT TRUE,
    preset_code VARCHAR(32),
    created_by VARCHAR(64) NOT NULL,
    dataset_version VARCHAR(64) NOT NULL DEFAULT 'v2026.11',
    changes JSONB NOT NULL DEFAULT '[]'::jsonb,
    parameters JSONB NOT NULL DEFAULT '{}'::jsonb,
    metrics_result JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS scenario_versions (
    id VARCHAR(64) PRIMARY KEY,
    scenario_id VARCHAR(64) NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    note_ru VARCHAR(255) NOT NULL,
    note_kk VARCHAR(255) NOT NULL,
    dataset_version VARCHAR(64) NOT NULL,
    changes_snapshot JSONB NOT NULL,
    parameters_snapshot JSONB NOT NULL,
    metrics_snapshot JSONB,
    created_by VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_preferences (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    language VARCHAR(8) NOT NULL DEFAULT 'ru',
    low_detail_mode BOOLEAN NOT NULL DEFAULT FALSE,
    reduced_motion BOOLEAN NOT NULL DEFAULT FALSE,
    active_territory_id VARCHAR(64) NOT NULL,
    active_scenario_id VARCHAR(64) NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGSERIAL PRIMARY KEY,
    actor_id VARCHAR(64) NOT NULL,
    actor_role VARCHAR(32) NOT NULL,
    action VARCHAR(128) NOT NULL,
    target_id VARCHAR(128),
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
