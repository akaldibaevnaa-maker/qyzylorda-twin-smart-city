"""Pytest verification suite for Qyzylorda Twin backend & computational engine."""

import os
import tempfile
import pytest
from fastapi.testclient import TestClient

_TEST_DB = os.path.join(tempfile.gettempdir(), "qyzylorda_twin_test.db")
if os.path.exists(_TEST_DB):
    try:
        os.remove(_TEST_DB)
    except OSError:
        pass

os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB}"

from backend.main import app  # noqa: E402
from backend.database import engine  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
    engine.dispose()
    if os.path.exists(_TEST_DB):
        try:
            os.remove(_TEST_DB)
        except OSError:
            pass


def test_health_and_territories(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    t_res = client.get("/api/territories")
    assert t_res.status_code == 200
    territories = t_res.json()
    assert len(territories) >= 10
    ids = {t["id"] for t in territories}
    assert "region_kyzylorda" in ids
    assert "city_kyzylorda" in ids
    assert "pilot_kyzylorda_center" in ids


def test_scenario_a_b_c_measurable_consequences(client):
    base = client.get("/api/scenarios/scen_baseline", headers={"X-User-Id": "analyst_1"}).json()
    sc_a = client.get("/api/scenarios/scen_a", headers={"X-User-Id": "analyst_1"}).json()
    sc_b = client.get("/api/scenarios/scen_b", headers={"X-User-Id": "analyst_1"}).json()
    sc_c = client.get("/api/scenarios/scen_c", headers={"X-User-Id": "analyst_1"}).json()

    bk = base["metrics_result"]["kpis"]
    ak = sc_a["metrics_result"]["kpis"]
    bk_b = sc_b["metrics_result"]["kpis"]
    ck = sc_c["metrics_result"]["kpis"]

    print("\nBaseline KPIs:", bk)
    print("Scenario A KPIs:", ak)
    print("Scenario B KPIs:", bk_b)
    print("Scenario C KPIs:", ck)

    # Scenario A: new crossing reduces average walk time & improves 15-min coverage
    assert ak["avg_walk_to_school_min"] < bk["avg_walk_to_school_min"]
    assert ak["improved_buildings_count"] > 0

    # Scenario B: new 550-seat school reduces max school overload & increases 15-min walk coverage
    assert bk_b["max_school_load_pct"] < bk["max_school_load_pct"]
    assert bk_b["buildings_within_15min_pct"] >= bk["buildings_within_15min_pct"]

    # Scenario C: stop relocation improves one quarter while worsening another!
    c_quarters = {q["id"]: q for q in sc_c["metrics_result"]["quarters"]}
    print("Scenario C quarters:", {k: (v["delta_stop_min"], v["status"]) for k, v in c_quarters.items()})
    assert c_quarters["pq_akmeshit_new"]["delta_stop_min"] < -1.0
    assert c_quarters["pq_merey_e"]["delta_stop_min"] > 1.0
    assert ck["gained_stop_access_count"] > 0
    assert ck["lost_stop_access_count"] > 0


def test_rbac_enforcement(client):
    # Resident cannot create scenario
    r_res = client.post(
        "/api/scenarios",
        headers={"X-User-Id": "resident_1"},
        json={"name_ru": "Hack", "territory_id": "pilot_kyzylorda_center", "changes": []},
    )
    assert r_res.status_code == 403

    # Analyst can create, duplicate, and delete, but cannot publish or import
    r_ana = client.post(
        "/api/scenarios",
        headers={"X-User-Id": "analyst_1"},
        json={
            "name_ru": "Тест аналитика",
            "territory_id": "pilot_kyzylorda_center",
            "changes": [{"type": "add_crossing", "lon": 65.4885, "lat": 44.8485}],
        },
    )
    assert r_ana.status_code == 200
    created_id = r_ana.json()["id"]

    r_pub_fail = client.post(
        f"/api/scenarios/{created_id}/publish",
        headers={"X-User-Id": "analyst_1"},
        json={"is_published": True},
    )
    assert r_pub_fail.status_code == 403

    r_pub_ok = client.post(
        f"/api/scenarios/{created_id}/publish",
        headers={"X-User-Id": "admin_1"},
        json={"is_published": True},
    )
    assert r_pub_ok.status_code == 200
    assert r_pub_ok.json()["is_published"] is True

    r_del = client.delete(f"/api/scenarios/{created_id}", headers={"X-User-Id": "analyst_1"})
    assert r_del.status_code == 200


def test_ai_forecast_and_assistant(client):
    f_res = client.post("/api/ai/forecast", json={"territory_id": "pilot_kyzylorda_center"})
    assert f_res.status_code == 200
    fdata = f_res.json()
    assert fdata["backtest"]["ai_model"]["mae"] < fdata["backtest"]["naive_baseline"]["mae"]
    assert len(fdata["forecast"]) == 5

    # RU Assistant
    a_ru = client.post(
        "/api/ai/assistant",
        headers={"X-User-Id": "analyst_1"},
        json={"query": "Какие кварталы выиграют от нового перехода?", "scenario_id": "scen_a", "language": "ru"},
    )
    assert a_ru.status_code == 200
    assert a_ru.json()["language"] == "ru"
    assert len(a_ru.json()["targets"]) > 0

    # KK Assistant
    a_kk = client.post(
        "/api/ai/assistant",
        headers={"X-User-Id": "analyst_1"},
        json={"query": "Қай мектеп артық жүктемемен қалады?", "scenario_id": "scen_baseline", "language": "kk"},
    )
    assert a_kk.status_code == 200
    assert a_kk.json()["language"] == "kk"
    assert len(a_kk.json()["targets"]) > 0

    # Missing data question
    a_miss = client.post(
        "/api/ai/assistant",
        headers={"X-User-Id": "analyst_1"},
        json={"query": "Какое качество воздуха возле больницы?", "scenario_id": "scen_baseline", "language": "ru"},
    )
    assert a_miss.status_code == 200
    assert len(a_miss.json()["missing_data"]) > 0


def test_import_validation_and_csv_export(client):
    csv_bad = "id,name_ru,lon,lat,capacity\nsch_x,Школа X,bad_lon,44.85,500\nsch_y,Школа Y,65.49,44.85,-10"
    imp_res = client.post(
        "/api/import",
        headers={"X-User-Id": "admin_1"},
        json={
            "format": "csv",
            "category": "schools",
            "territory_id": "pilot_kyzylorda_center",
            "raw_content": csv_bad,
        },
    )
    assert imp_res.status_code == 200
    assert imp_res.json()["error_count"] == 2
    assert imp_res.json()["imported_count"] == 0

    exp_res = client.get("/api/export/scenario/scen_a/csv?lang=kk", headers={"X-User-Id": "resident_1"})
    assert exp_res.status_code == 200
    assert "text/csv" in exp_res.headers["content-type"]


def test_smart_city_module1_deduplication_and_overview(client):
    # Resident submits a defect without photo in Kazakh near existing Korkyt Ata pothole reports
    sub = client.post(
        "/api/smart-city/defects",
        headers={"X-User-Id": "resident_1"},
        json={
            "lon": 65.4893,
            "lat": 44.8565,
            "address_ru": "ул. Коркыт Ата, 72",
            "address_kk": "Қорқыт Ата к-сі, 72",
            "description": "Қорқыт Ата көшесінде тағы да үлкен шұңқыр пайда болды",
            "language": "kk",
            "photo_data": None,
        },
    )
    assert sub.status_code == 200
    sdata = sub.json()
    assert sdata["report"]["ai_category"] == "pothole"
    assert len(sdata["duplicate_candidates"]) >= 3

    # Resident cannot merge incidents (403)
    bad_merge = client.post(
        "/api/smart-city/incidents/merge",
        headers={"X-User-Id": "resident_1"},
        json={"report_ids": ["def_1", "def_2", "def_3"]},
    )
    assert bad_merge.status_code == 403

    # Dispatcher merges the 3 duplicate reports into 1 unified incident
    ok_merge = client.post(
        "/api/smart-city/incidents/merge",
        headers={"X-User-Id": "dispatcher_1"},
        json={"report_ids": ["def_1", "def_2", "def_3"], "priority": "high"},
    )
    assert ok_merge.status_code == 200
    inc = ok_merge.json()["incident"]
    assert inc["report_count"] == 3
    assert inc["status"] == "assigned"

    # Unified overview has СЗО, AuylBus routes, passenger requests, and road closures
    ov = client.get("/api/smart-city/overview").json()
    assert len(ov["social_facilities"]) >= 10
    assert len(ov["intercity_routes"]) >= 4
    assert len(ov["passenger_requests"]) >= 12
    assert len(ov["road_closures"]) >= 2


def test_smart_city_module2_auylbus_and_module3_jolimpact(client):
    # Module 2: Resident creates a Tuesday 09:00 passenger demand request
    req_res = client.post(
        "/api/smart-city/auylbus/requests",
        headers={"X-User-Id": "resident_1"},
        json={
            "route_id": "ab_route_makhambet",
            "day_of_week": "tuesday",
            "target_arrival_time": "09:00",
            "passengers_count": 3,
        },
    )
    assert req_res.status_code == 200
    assert req_res.json()["route_id"] == "ab_route_makhambet"

    # Analytics returns demand by day/hour + 3 optimization options
    ana = client.get("/api/smart-city/auylbus/analytics?day_of_week=tuesday").json()
    assert len(ana["analytics"]["by_day"]) == 7
    assert len(ana["analytics"]["by_hour"]) >= 5
    opts = ana["route_options"][0]
    assert len(opts["options"]) == 3

    # Carrier approves Option 1 schedule -> resident cannot approve (403)
    bad_app = client.post(
        "/api/smart-city/auylbus/routes/ab_route_makhambet/approve-schedule",
        headers={"X-User-Id": "resident_1"},
        json={"departures": opts["options"][0]["departures"]},
    )
    assert bad_app.status_code == 403

    ok_app = client.post(
        "/api/smart-city/auylbus/routes/ab_route_makhambet/approve-schedule",
        headers={"X-User-Id": "carrier_1"},
        json={"departures": opts["options"][0]["departures"]},
    )
    assert ok_app.status_code == 200
    assert ok_app.json()["updated_requests"] >= 1

    # Module 3 JolImpact: 5-step closure impact + СЗО + Repair Priority comparison
    jol = client.get("/api/smart-city/jolimpact").json()
    assert len(jol["impacts"]) >= 2
    first_imp = jol["impacts"][0]
    assert first_imp["affected_routes_count"] >= 1
    assert first_imp["impacted_szo_count"] >= 1
    assert len(first_imp["mitigation_scenarios"]) == 2
    assert len(jol["priority_comparison"]["ranked_closures"]) >= 2

    # Carrier confirms mitigation on clos_korkyt -> updates routes & resident schedules
    mit = client.post(
        "/api/smart-city/closures/clos_korkyt/confirm-mitigation",
        headers={"X-User-Id": "carrier_1"},
        json={"mitigation_code": "early_departure"},
    )
    assert mit.status_code == 200
    assert mit.json()["carrier_confirmed"] is True

    # Dispatcher creates & resolves a road closure
    cl_new = client.post(
        "/api/smart-city/closures",
        headers={"X-User-Id": "dispatcher_1"},
        json={
            "road_segment_id": "cst_zhibek_zholy",
            "road_name_ru": "ул. Жибек Жолы (тест)",
            "reason_ru": "Плановый ремонт",
            "detour_extra_min": 10,
        },
    )
    assert cl_new.status_code == 200
    cid = cl_new.json()["id"]
    res_cl = client.patch(
        f"/api/smart-city/closures/{cid}/resolve",
        headers={"X-User-Id": "dispatcher_1"},
    )
    assert res_cl.status_code == 200
    assert res_cl.json()["status"] == "resolved"
