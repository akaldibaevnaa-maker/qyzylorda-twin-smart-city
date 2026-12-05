"""Qyzylorda Twin FastAPI Application Entrypoint & Database Seeder."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from .database import engine, Base, SessionLocal
from .models import (
    User,
    Territory,
    DatasetSource,
    SpatialFeature,
    Scenario,
    ScenarioVersion,
    DefectReport,
    SocialFacility,
    IntercityRoute,
    PassengerDemandRequest,
    RoadClosure,
)
from .data.seed_data import TERRITORIES, DATASET_SOURCES, build_pilot_features, PRESET_SCENARIOS
from .data.smart_city_seed import (
    SOCIAL_FACILITIES,
    INTERCITY_ROUTES,
    PASSENGER_REQUESTS,
    INITIAL_DEFECTS,
    INITIAL_CLOSURES,
)
from .engine.calculator import calculate_scenario_metrics
from .routers import territories, scenarios, ai, imports, admin, smart_city


def seed_database(db: Session) -> None:
    """Populate initial territories, spatial objects, users, and pre-calculated scenarios A/B/C."""
    if db.query(SocialFacility).count() == 0:
        for sf in SOCIAL_FACILITIES:
            db.add(SocialFacility(**sf))
        for rt in INTERCITY_ROUTES:
            db.add(IntercityRoute(**rt))
        db.flush()
        for rq in PASSENGER_REQUESTS:
            db.add(PassengerDemandRequest(**rq))
        for df in INITIAL_DEFECTS:
            db.add(DefectReport(**df))
        for cl in INITIAL_CLOSURES:
            db.add(RoadClosure(**cl))
        db.commit()
    else:
        existing_routes = {r[0] for r in db.query(IntercityRoute.id).all()}
        for rt in INTERCITY_ROUTES:
            if rt["id"] not in existing_routes:
                existing_routes.add(rt["id"])
                db.add(IntercityRoute(**rt))
        db.flush()
        existing_reqs = {q[0] for q in db.query(PassengerDemandRequest.id).all()}
        for rq in PASSENGER_REQUESTS:
            if rq["id"] not in existing_reqs:
                existing_reqs.add(rq["id"])
                db.add(PassengerDemandRequest(**rq))
        db.commit()

    base_scen = db.query(Scenario).filter(Scenario.id == "scen_baseline").first()
    if base_scen and base_scen.dataset_version == "v2026.12_2gis":
        if not db.query(User).filter(User.id == "dispatcher_1").first():
            db.add(User(id="dispatcher_1", username="serik.dispatcher", full_name_ru="Серик Абенов (Диспетчер)", full_name_kk="Серік Әбенов (Диспетчер)", role="dispatcher"))
        if not db.query(User).filter(User.id == "carrier_1").first():
            db.add(User(id="carrier_1", username="auylbus.carrier", full_name_ru="ТОО Қызылорда Автобус (Перевозчик)", full_name_kk="Қызылорда Автобус ЖШС (Тасымалдаушы)", role="carrier"))
        # Idempotently insert any newly added Kyzylorda region/city features (roads, buses, stops, schools, buildings)
        existing_ids = {row[0] for row in db.query(SpatialFeature.id).all()}
        for f in build_pilot_features():
            if f["id"] not in existing_ids:
                existing_ids.add(f["id"])
                db.add(SpatialFeature(**f))
        db.commit()
        return

    # If upgrading from older seed version, clear and re-seed cleanly
    if db.query(Territory).count() > 0:
        db.query(ScenarioVersion).delete()
        db.query(Scenario).delete()
        db.query(SpatialFeature).delete()
        db.query(DatasetSource).delete()
        db.query(Territory).delete()
        db.query(User).delete()
        db.commit()

    # 1. Users
    demo_users = [
        User(id="resident_1", username="aygul.resident", full_name_ru="Айгуль Серикова (Житель)", full_name_kk="Айгүл Серікова (Тұрғын)", role="resident"),
        User(id="analyst_1", username="daniyar.analyst", full_name_ru="Данияр Нурланов (Аналитик)", full_name_kk="Данияр Нұрланов (Талдаушы)", role="analyst"),
        User(id="admin_1", username="marat.admin", full_name_ru="Марат Ермеков (Администратор)", full_name_kk="Марат Ермеков (Әкімші)", role="admin"),
        User(id="dispatcher_1", username="serik.dispatcher", full_name_ru="Серик Абенов (Диспетчер)", full_name_kk="Серік Әбенов (Диспетчер)", role="dispatcher"),
        User(id="carrier_1", username="auylbus.carrier", full_name_ru="ТОО Қызылорда Автобус (Перевозчик)", full_name_kk="Қызылорда Автобус ЖШС (Тасымалдаушы)", role="carrier"),
    ]
    db.add_all(demo_users)
    db.flush()

    # 2. Territories
    for t in TERRITORIES:
        db.add(Territory(**t))
    db.flush()

    # 3. Dataset sources
    for ds in DATASET_SOURCES:
        db.add(DatasetSource(**ds))
    db.flush()

    # 4. Spatial features
    features = build_pilot_features()
    for f in features:
        db.add(SpatialFeature(**f))
    db.flush()

    # 5. Pre-calculate Baseline and Scenarios A, B, C
    pilot_territory = next(t for t in TERRITORIES if t["id"] == "pilot_kyzylorda_center")
    pilot_features = [f for f in features if f["territory_id"] == "pilot_kyzylorda_center"]

    baseline_metrics = None
    for sc in PRESET_SCENARIOS:
        metrics = calculate_scenario_metrics(
            pilot_territory,
            pilot_features,
            sc["changes"],
            sc["parameters"],
            baseline_metrics=None if sc["is_baseline"] else baseline_metrics,
        )
        if sc["is_baseline"]:
            baseline_metrics = metrics

        scen_obj = Scenario(
            id=sc["id"],
            territory_id=sc["territory_id"],
            name_ru=sc["name_ru"],
            name_kk=sc["name_kk"],
            description_ru=sc["description_ru"],
            description_kk=sc["description_kk"],
            is_baseline=sc["is_baseline"],
            is_published=sc["is_published"],
            preset_code=sc["preset_code"],
            created_by=sc["created_by"],
            dataset_version=sc["dataset_version"],
            changes=sc["changes"],
            parameters=sc["parameters"],
            metrics_result=metrics,
        )
        db.add(scen_obj)
        db.add(ScenarioVersion(
            id=f"ver_{sc['id']}_1",
            scenario_id=sc["id"],
            version_number=1,
            note_ru="Исходный расчёт пилотного пакета",
            note_kk="Пилоттық пакеттің бастапқы есебі",
            dataset_version=sc["dataset_version"],
            changes_snapshot=sc["changes"],
            parameters_snapshot=sc["parameters"],
            metrics_snapshot=metrics,
            created_by=sc["created_by"],
        ))

    db.commit()


def create_app() -> FastAPI:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()

    app = FastAPI(
        title="Qyzylorda Twin API",
        description="Цифровой двойник оценки влияния школьной и транспортной инфраструктуры Кызылорды и Кызылординской области",
        version="1.0.0",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(territories.router)
    app.include_router(scenarios.router)
    app.include_router(ai.router)
    app.include_router(imports.router)
    app.include_router(admin.router)
    app.include_router(smart_city.router)

    @app.get("/api/health")
    def health():
        return {"status": "ok", "service": "qyzylorda-twin-api"}

    return app


app = create_app()
