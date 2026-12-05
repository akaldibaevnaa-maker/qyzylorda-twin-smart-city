"""Module 3 Engine: JolImpact — 5-Step Road Closure Impact, СЗО Accessibility & Repair Priority."""

from typing import Dict, Any, List
from .auylbus import time_to_min, min_to_time


def evaluate_closure_impact(
    closure: Dict[str, Any],
    routes: List[Dict[str, Any]],
    requests: List[Dict[str, Any]],
    facilities: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Execute the 5-step JolImpact calculation + СЗО accessibility assessment for a road closure."""
    seg_id = closure["road_segment_id"]
    detour_ok = bool(closure.get("detour_available", True))
    extra_min = int(closure.get("detour_extra_min", 15))

    # STEP 1: Find all AuylBus routes and stops passing through the closed road segment
    affected_routes = [r for r in routes if seg_id in (r.get("road_segment_ids") or [])]
    affected_route_ids = {r["id"] for r in affected_routes}
    affected_stops_ru: List[str] = []
    affected_stops_kk: List[str] = []
    route_impacts: List[Dict[str, Any]] = []

    for r in affected_routes:
        base_dur = int(r["base_duration_min"])
        r_extra = int(r.get("detour_extra_min", extra_min)) if detour_ok else 0
        new_dur = base_dur + r_extra if detour_ok else None
        stops_ru = r.get("stop_names_ru") or []
        stops_kk = r.get("stop_names_kk") or []
        if len(stops_ru) >= 3:
            affected_stops_ru.append(stops_ru[2])
        if len(stops_kk) >= 3:
            affected_stops_kk.append(stops_kk[2])

        route_impacts.append({
            "route_id": r["id"],
            "route_code": r["route_code"],
            "origin_ru": r["origin_village_ru"],
            "origin_kk": r["origin_village_kk"],
            "base_duration_min": base_dur,
            "new_duration_min": new_dur,
            "detour_extra_min": r_extra if detour_ok else None,
            "detour_available": detour_ok,
            "current_departures": r.get("approved_departures") or r["current_departures"],
        })

    # STEP 2 & 3: Evaluate active passenger requests that miss target arrival due to detour/block
    active_reqs = [rq for rq in requests if rq.get("route_id") in affected_route_ids]
    routes_map = {r["id"]: r for r in affected_routes}

    delayed_requests = 0
    delayed_passengers = 0
    total_affected_passengers = 0

    for rq in active_reqs:
        r = routes_map[rq["route_id"]]
        pax = int(rq.get("passengers_count", 1))
        total_affected_passengers += pax

        if not detour_ok:
            delayed_requests += 1
            delayed_passengers += pax
            continue

        deps = sorted(r.get("approved_departures") or r["current_departures"], key=time_to_min)
        target_min = time_to_min(rq.get("target_arrival_time", "09:00"))
        new_dur = int(r["base_duration_min"]) + int(r.get("detour_extra_min", extra_min))

        # Would passenger still arrive on time with current schedule under detour?
        can_make_it = any((time_to_min(d) + new_dur) <= target_min for d in deps)
        if not can_make_it:
            delayed_requests += 1
            delayed_passengers += pax

    # STEP 4: Generate & compare mitigation scenarios
    # Scenario A: Early Departure (shift departures earlier by detour_extra_min)
    early_saved_pax = 0
    early_schedule_preview: List[Dict[str, Any]] = []
    for r in affected_routes:
        r_extra = int(r.get("detour_extra_min", extra_min))
        old_deps = r.get("approved_departures") or r["current_departures"]
        shifted_deps = [min_to_time(time_to_min(d) - r_extra) for d in old_deps]
        early_schedule_preview.append({
            "route_id": r["id"],
            "route_code": r["route_code"],
            "old_departures": old_deps,
            "proposed_departures": shifted_deps,
        })
    for rq in active_reqs:
        r = routes_map[rq["route_id"]]
        r_extra = int(r.get("detour_extra_min", extra_min))
        old_deps = r.get("approved_departures") or r["current_departures"]
        shifted_deps = [min_to_time(time_to_min(d) - r_extra) for d in old_deps]
        new_dur = int(r["base_duration_min"]) + r_extra
        target_min = time_to_min(rq.get("target_arrival_time", "09:00"))
        if any((time_to_min(d) + new_dur) <= target_min for d in shifted_deps):
            early_saved_pax += int(rq.get("passengers_count", 1))

    # Scenario B: Approved Temporary Stop before bottleneck (cuts detour delay to ~5 min walk/transfer)
    temp_extra = 5
    temp_saved_pax = 0
    for rq in active_reqs:
        r = routes_map[rq["route_id"]]
        deps = r.get("approved_departures") or r["current_departures"]
        new_dur = int(r["base_duration_min"]) + temp_extra
        target_min = time_to_min(rq.get("target_arrival_time", "09:00"))
        if any((time_to_min(d) + new_dur) <= target_min for d in deps):
            temp_saved_pax += int(rq.get("passengers_count", 1))

    scenarios = [
        {
            "code": "early_departure",
            "title_ru": "Сценарий 1 — Выпустить рейс раньше",
            "title_kk": "1-сценарий — Рейсті ертерек шығару",
            "desc_ru": f"Сдвиг отправления на -{extra_min} мин компенсирует объезд. Все остановки сохраняются.",
            "desc_kk": f"Жөнелтуді -{extra_min} мин жылжыту айналма жолды өтейді. Барлық аялдамалар сақталады.",
            "passengers_on_time": early_saved_pax if detour_ok else 0,
            "passengers_saved_from_delay": max(0, early_saved_pax - (total_affected_passengers - delayed_passengers)) if detour_ok else 0,
            "extra_walk_m": 0,
            "schedule_preview": early_schedule_preview,
        },
        {
            "code": "temp_stop",
            "title_ru": "Сценарий 2 — Временная утверждённая остановка",
            "title_kk": "2-сценарий — Уақытша бекітілген аялдама",
            "desc_ru": "Высадка на утверждённом перекрёстке до перекрытия (+5 мин пешком ~260 м), расписание не ломается.",
            "desc_kk": "Жабық учаскеге дейінгі бекітілген қиылыста түсіру (+5 мин жаяу ~260 м), кесте бұзылмайды.",
            "passengers_on_time": temp_saved_pax,
            "passengers_saved_from_delay": max(0, temp_saved_pax - (total_affected_passengers - delayed_passengers)),
            "extra_walk_m": 260,
            "temp_stop_ru": f"Врем. ост. «Перед {closure['road_name_ru']}»",
            "temp_stop_kk": f"Уақытша аялдама «{closure['road_name_kk']} алды»",
        },
    ]

    # STEP 5 / СЗО: Evaluate Socially Significant Facilities (Schools, Clinics, ЦОН) impact
    affected_villages_ru = list(dict.fromkeys(r["origin_village_ru"] for r in affected_routes))
    affected_villages_kk = list(dict.fromkeys(r["origin_village_kk"] for r in affected_routes))
    alt_routes = [
        {"route_code": r["route_code"], "origin_ru": r["origin_village_ru"], "origin_kk": r["origin_village_kk"]}
        for r in routes
        if r["id"] not in affected_route_ids
    ]

    impacted_szo: List[Dict[str, Any]] = []
    for fac in facilities:
        # Facility is impacted if directly on closed segment OR serves passengers coming via affected corridors
        direct_hit = fac.get("road_segment_id") == seg_id
        corridor_hit = len(affected_routes) > 0 and fac.get("territory_id") == "city_kyzylorda" and fac["facility_type"] in ("clinic", "tson", "school")
        if direct_hit or (corridor_hit and len(impacted_szo) < 5):
            impacted_szo.append({
                "id": fac["id"],
                "facility_type": fac["facility_type"],
                "name_ru": fac["name_ru"],
                "name_kk": fac["name_kk"],
                "address_ru": fac["address_ru"],
                "address_kk": fac["address_kk"],
                "direct_on_closed_road": direct_hit,
                "extra_travel_min": extra_min if detour_ok else None,
                "delayed_villages_ru": affected_villages_ru,
                "delayed_villages_kk": affected_villages_kk,
            })

    return {
        "closure_id": closure["id"],
        "road_segment_id": seg_id,
        "road_name_ru": closure["road_name_ru"],
        "road_name_kk": closure["road_name_kk"],
        "detour_available": detour_ok,
        "detour_extra_min": extra_min,
        "affected_routes": route_impacts,
        "affected_routes_count": len(route_impacts),
        "affected_stops_ru": list(dict.fromkeys(affected_stops_ru)),
        "affected_stops_kk": list(dict.fromkeys(affected_stops_kk)),
        "total_affected_passengers": total_affected_passengers,
        "delayed_requests_count": delayed_requests,
        "delayed_passengers_count": delayed_passengers,
        "mitigation_scenarios": scenarios,
        "impacted_szo": impacted_szo,
        "impacted_szo_count": len(impacted_szo),
        "alternative_routes_available": alt_routes,
        "carrier_confirmed": bool(closure.get("carrier_confirmed", False)),
        "selected_mitigation": closure.get("selected_mitigation"),
    }


def compare_closure_priorities(
    closures: List[Dict[str, Any]],
    routes: List[Dict[str, Any]],
    requests: List[Dict[str, Any]],
    facilities: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Compare active road closures to advise Dispatcher which segment to repair/open FIRST."""
    active = [c for c in closures if c.get("status", "active") == "active"]
    evaluations = []
    for cl in active:
        ev = evaluate_closure_impact(cl, routes, requests, facilities)
        # Priority score weights: delayed passengers (3x) + affected routes (20x) + direct СЗО (15x)
        direct_szo = sum(1 for s in ev["impacted_szo"] if s["direct_on_closed_road"])
        score = ev["delayed_passengers_count"] * 3 + ev["affected_routes_count"] * 25 + direct_szo * 18 + ev["total_affected_passengers"]
        evaluations.append({
            "closure_id": cl["id"],
            "road_name_ru": cl["road_name_ru"],
            "road_name_kk": cl["road_name_kk"],
            "routes_restored": ev["affected_routes_count"],
            "passengers_restored": ev["delayed_passengers_count"],
            "total_trips_benefited": ev["total_affected_passengers"],
            "szo_restored": ev["impacted_szo_count"],
            "direct_szo_restored": direct_szo,
            "detour_extra_min": ev["detour_extra_min"],
            "priority_score": score,
        })

    evaluations.sort(key=lambda x: x["priority_score"], reverse=True)
    top = evaluations[0] if evaluations else None

    return {
        "ranked_closures": evaluations,
        "recommended_first_id": top["closure_id"] if top else None,
        "recommendation_ru": (
            f"Приоритет ремонта №1: «{top['road_name_ru']}» — открытие восстановит {top['routes_restored']} маршрута(ов), спасёт от опоздания {top['passengers_restored']} пасс. и нормализует доступ к {top['szo_restored']} СЗО."
            if top
            else "Активных перекрытий нет."
        ),
        "recommendation_kk": (
            f"№1 жөндеу басымдығы: «{top['road_name_kk']}» — ашу {top['routes_restored']} маршрутты қалпына келтіреді, {top['passengers_restored']} жолаушыны кешігуден сақтайды және {top['szo_restored']} ӘМО-ға жолды жақсартады."
            if top
            else "Белсенді жабылулар жоқ."
        ),
    }
