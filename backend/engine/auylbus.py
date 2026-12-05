"""Module 2 Engine: AuylBus AI — Village-to-Center Demand Forecast & Schedule Optimization."""

from typing import Dict, Any, List


DAYS_ORDER = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
DAY_LABELS = {
    "monday": ("Пн", "Дс", 1.05),
    "tuesday": ("Вт", "Сс", 1.22),  # Market & clinic/ЦОН peak day
    "wednesday": ("Ср", "Ср", 1.00),
    "thursday": ("Чт", "Бс", 1.08),
    "friday": ("Пт", "Жм", 1.15),
    "saturday": ("Сб", "Сб", 0.85),
    "sunday": ("Вс", "Жк", 0.65),
}

HOUR_SLOTS = ["07:00", "08:00", "09:00", "10:00", "13:00", "17:30"]
HOUR_HISTORICAL_BASE = {
    "07:00": 18,
    "08:00": 32,
    "09:00": 38,
    "10:00": 20,
    "13:00": 16,
    "17:30": 26,
}


def time_to_min(hhmm: str) -> int:
    try:
        h, m = hhmm.strip().split(":")
        return int(h) * 60 + int(m)
    except Exception:
        return 9 * 60


def min_to_time(total_min: int) -> str:
    m = max(0, total_min) % (24 * 60)
    return f"{m // 60:02d}:{m % 60:02d}"


def _slot_bucket(hhmm: str) -> str:
    m = time_to_min(hhmm)
    best_slot = HOUR_SLOTS[0]
    best_diff = 9999
    for s in HOUR_SLOTS:
        d = abs(time_to_min(s) - m)
        if d < best_diff:
            best_diff = d
            best_slot = s
    return best_slot


def build_demand_analytics(
    routes: List[Dict[str, Any]],
    requests: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Compute demand summary by day/route/slot + AI hourly forecast blending history & real requests."""
    by_day: Dict[str, int] = {d: 0 for d in DAYS_ORDER}
    by_slot: Dict[str, int] = {s: 0 for s in HOUR_SLOTS}
    by_route: Dict[str, Dict[str, Any]] = {
        r["id"]: {
            "route_id": r["id"],
            "route_code": r["route_code"],
            "origin_ru": r["origin_village_ru"],
            "origin_kk": r["origin_village_kk"],
            "dest_ru": r["dest_center_ru"],
            "dest_kk": r["dest_center_kk"],
            "total_passengers": 0,
            "requests_count": 0,
            "bus_capacity": r["bus_capacity"],
            "fleet_count": r["fleet_count"],
        }
        for r in routes
    }

    for rq in requests:
        pax = int(rq.get("passengers_count", 1))
        day = rq.get("day_of_week", "tuesday").lower()
        if day in by_day:
            by_day[day] += pax
        slot = _slot_bucket(rq.get("target_arrival_time", "09:00"))
        by_slot[slot] += pax
        rid = rq.get("route_id")
        if rid in by_route:
            by_route[rid]["total_passengers"] += pax
            by_route[rid]["requests_count"] += 1

    # AI Forecast matrix across days & hours (blends real requests + calibrated historical priors)
    forecast_by_day: List[Dict[str, Any]] = []
    for d in DAYS_ORDER:
        lbl_ru, lbl_kk, factor = DAY_LABELS[d]
        real_d = by_day[d]
        # Historical baseline ~110 pax/day across rural corridors * weekday factor + live demand boost
        ai_predicted = round(95 * factor + real_d * 1.15)
        forecast_by_day.append({
            "day": d,
            "label_ru": lbl_ru,
            "label_kk": lbl_kk,
            "real_requests_pax": real_d,
            "ai_forecast_pax": ai_predicted,
            "peak_hour": "09:00",
        })

    forecast_by_hour: List[Dict[str, Any]] = []
    avg_cap = sum(r["bus_capacity"] for r in routes) // max(1, len(routes))
    for s in HOUR_SLOTS:
        real_s = by_slot[s]
        ai_pax = round(HOUR_HISTORICAL_BASE[s] * 1.12 + real_s * 0.65)
        forecast_by_hour.append({
            "slot": s,
            "real_requests_pax": real_s,
            "ai_forecast_pax": ai_pax,
            "recommended_buses": max(1, (ai_pax + avg_cap - 1) // max(1, avg_cap)),
        })

    return {
        "by_day": forecast_by_day,
        "by_hour": forecast_by_hour,
        "by_route": list(by_route.values()),
        "total_real_passengers": sum(by_day.values()),
        "total_requests": len(requests),
        "model_note_ru": "Прогноз объединяет реальные заявки жителей и историческую сезонность по дням недели и часам.",
        "model_note_kk": "Болжам тұрғындардың нақты өтінімдері мен апта күндері/сағаттар бойынша тарихи сұранысты біріктіреді.",
    }


def evaluate_departures_for_requests(
    route: Dict[str, Any],
    departures: List[str],
    requests: List[Dict[str, Any]],
    duration_min: int,
) -> Dict[str, Any]:
    """Check how many passenger requests make their target arrival time and seat capacity."""
    cap = int(route["bus_capacity"])
    sorted_deps = sorted(departures, key=time_to_min)
    dep_load = {d: 0 for d in sorted_deps}

    on_time_pax = 0
    total_pax = 0
    late_pax = 0

    for rq in requests:
        pax = int(rq.get("passengers_count", 1))
        total_pax += pax
        target_min = time_to_min(rq.get("target_arrival_time", "09:00"))
        latest_dep = target_min - duration_min

        # Choose the latest departure <= latest_dep that still has seats
        candidates = [d for d in sorted_deps if time_to_min(d) <= latest_dep]
        assigned = None
        for d in reversed(candidates):
            if dep_load[d] + pax <= cap:
                assigned = d
                break
        if assigned is None and candidates:
            assigned = candidates[-1]  # Over capacity fallback

        if assigned:
            dep_load[assigned] += pax
            on_time_pax += pax
        else:
            late_pax += pax

    max_load = max(dep_load.values(), default=0)
    peak_load_pct = round((max_load / max(1, cap)) * 100.0, 1)
    on_time_pct = round((on_time_pax / max(1, total_pax)) * 100.0, 1) if total_pax else 100.0

    return {
        "on_time_pax": on_time_pax,
        "late_pax": late_pax,
        "total_pax": total_pax,
        "on_time_pct": on_time_pct,
        "peak_load_pct": peak_load_pct,
        "departure_loads": dep_load,
    }


def generate_schedule_options(
    route: Dict[str, Any],
    requests: List[Dict[str, Any]],
    day_of_week: str = "tuesday",
) -> Dict[str, Any]:
    """Generate 3 AI schedule options considering bus capacity, duration, fleet count & target arrivals."""
    route_reqs = [
        r for r in requests
        if r["route_id"] == route["id"] and r.get("day_of_week", "tuesday").lower() == day_of_week.lower()
    ]
    if not route_reqs:
        route_reqs = [r for r in requests if r["route_id"] == route["id"]]

    dur = int(route["base_duration_min"])
    fleet = int(route["fleet_count"])
    cap = int(route["bus_capacity"])
    current_deps: List[str] = route.get("approved_departures") or route["current_departures"]

    current_eval = evaluate_departures_for_requests(route, current_deps, route_reqs, dur)

    # Identify earliest & peak target arrivals
    target_mins = sorted([time_to_min(r["target_arrival_time"]) for r in route_reqs]) or [9 * 60]
    peak_target = target_mins[len(target_mins) // 2]
    total_morning_pax = sum(int(r.get("passengers_count", 1)) for r in route_reqs if time_to_min(r["target_arrival_time"]) <= 10 * 60)

    # Option 1: Target-Arrival Aligned (shifts morning buses right before target arrivals)
    opt1_dep1 = min_to_time(peak_target - dur - 18)
    opt1_dep2 = min_to_time(peak_target - dur - 4)
    opt1_deps = sorted(list(dict.fromkeys([opt1_dep1, opt1_dep2, "10:00", "13:00", "17:30"])))
    opt1_eval = evaluate_departures_for_requests(route, opt1_deps, route_reqs, dur)

    # Option 2: Peak Fleet Boost (uses up to fleet_count buses in the morning peak window)
    opt2_deps = sorted(list(dict.fromkeys([
        min_to_time(peak_target - dur - 30),
        min_to_time(peak_target - dur - 15),
        min_to_time(peak_target - dur - 3),
        "11:00",
        "14:00",
        "17:30",
    ])))
    opt2_eval = evaluate_departures_for_requests(route, opt2_deps, route_reqs, dur)

    # Option 3: Balanced Regular Interval (every 45 min morning, 120 min afternoon)
    opt3_deps = ["07:05", "07:50", min_to_time(peak_target - dur - 5), "11:30", "15:00", "18:00"]
    opt3_eval = evaluate_departures_for_requests(route, opt3_deps, route_reqs, dur)

    options = [
        {
            "id": "opt_target_shift",
            "title_ru": "Вариант 1 — Сдвиг под целевое время (09:00)",
            "title_kk": "1-нұсқа — Мақсатты уақытқа (09:00) бейімдеу",
            "desc_ru": f"Смещает утренние рейсы под прибытие к {min_to_time(peak_target)} без привлечения доп. автобусов.",
            "desc_kk": f"Таңертеңгі рейстерді қосымша автобуссыз {min_to_time(peak_target)} келуге ыңғайлайды.",
            "departures": opt1_deps,
            "buses_needed": min(fleet, 2),
            "feasible": True,
            **opt1_eval,
        },
        {
            "id": "opt_peak_boost",
            "title_ru": "Вариант 2 — Усиление пика (доп. утренний рейс)",
            "title_kk": "2-нұсқа — Қарбалас уақытты күшейту (қосымша рейс)",
            "desc_ru": f"Задействует {min(fleet, 3)} из {fleet} автобусов парка для разгрузки салона (вмест. {cap} мест).",
            "desc_kk": f"Салон жүктемесін азайту үшін парктегі {fleet} автобустың {min(fleet, 3)}-еуін іске қосады.",
            "departures": opt2_deps,
            "buses_needed": min(fleet, max(2, (total_morning_pax + cap - 1) // max(1, cap))),
            "feasible": fleet >= 2,
            **opt2_eval,
        },
        {
            "id": "opt_balanced",
            "title_ru": "Вариант 3 — Равномерный тактовый интервал",
            "title_kk": "3-нұсқа — Теңгерімді тактілік интервал",
            "desc_ru": "Стабильный утренний такт 45 мин с гарантированным оборотом машин.",
            "desc_kk": "Автобустар айналымын сақтай отырып, таңертеңгі 45 минуттық тұрақты такт.",
            "departures": opt3_deps,
            "buses_needed": min(fleet, 2),
            "feasible": True,
            **opt3_eval,
        },
    ]

    return {
        "route_id": route["id"],
        "route_code": route["route_code"],
        "day_of_week": day_of_week,
        "bus_capacity": cap,
        "fleet_count": fleet,
        "base_duration_min": dur,
        "current_departures": current_deps,
        "current_metrics": current_eval,
        "options": options,
    }
