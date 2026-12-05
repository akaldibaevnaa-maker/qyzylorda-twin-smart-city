"""Scenario impact calculation, validation, and Before/After comparison engine."""

import copy
from typing import Dict, List, Any, Optional, Tuple
from .routing import (
    PedestrianGraph,
    build_pedestrian_graph,
    compute_transit_trip,
    haversine_m,
)


DEFAULT_UNIT_COSTS_KZT_MLN = {
    "add_school": 3200.0,
    "increase_capacity": 650.0,
    "add_crossing": 38.0,
    "connect_sidewalk": 24.0,
    "add_stop": 14.0,
    "relocate_stop": 16.0,
    "modify_route": 10.0,
}


def validate_scenario_changes(
    territory: Dict[str, Any],
    base_features: List[Dict[str, Any]],
    changes: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Validate that every change lies within territory bounds and connects to the network."""
    bbox = territory.get("bbox", [65.4, 44.8, 65.6, 44.9])
    min_lon, min_lat, max_lon, max_lat = bbox
    pad = 0.003

    graph = build_pedestrian_graph(base_features, [])
    issues: List[Dict[str, Any]] = []

    for idx, chg in enumerate(changes):
        ctype = chg.get("type", "unknown")
        cid = chg.get("id", f"chg_{idx}")

        if ctype in ("add_school", "add_crossing", "add_stop", "relocate_stop"):
            lon = chg.get("lon")
            lat = chg.get("lat")
            if lon is None or lat is None:
                issues.append({
                    "change_id": cid,
                    "severity": "error",
                    "message_ru": f"Изменение «{chg.get('name_ru', cid)}»: не указаны координаты.",
                    "message_kk": f"«{chg.get('name_kk', cid)}» өзгерісі: координаттар көрсетілмеген.",
                })
                continue
            lon_f, lat_f = float(lon), float(lat)
            if not (min_lon - pad <= lon_f <= max_lon + pad and min_lat - pad <= lat_f <= max_lat + pad):
                issues.append({
                    "change_id": cid,
                    "severity": "error",
                    "message_ru": f"Объект «{chg.get('name_ru', cid)}» находится за пределами границ выбранной территории.",
                    "message_kk": f"«{chg.get('name_kk', cid)}» нысаны таңдалған аумақ шекарасынан тыс орналасқан.",
                })
                continue
            _, snap_m = graph.snap_point(lon_f, lat_f, respect_barrier=False)
            if snap_m > 550.0:
                issues.append({
                    "change_id": cid,
                    "severity": "warning",
                    "message_ru": f"Объект «{chg.get('name_ru', cid)}» удалён от пешеходного графа на {round(snap_m)} м (> 550 м).",
                    "message_kk": f"«{chg.get('name_kk', cid)}» нысаны жаяу жүргіншілер желісінен {round(snap_m)} м қашықта (> 550 м).",
                })

        if ctype == "add_school" and float(chg.get("capacity", 0)) <= 0:
            issues.append({
                "change_id": cid,
                "severity": "error",
                "message_ru": "Вместимость новой школы должна быть больше 0.",
                "message_kk": "Жаңа мектептің сыйымдылығы 0-ден үлкен болуы тиіс.",
            })

        if ctype == "modify_route" and float(chg.get("headway_min", 10)) <= 0:
            issues.append({
                "change_id": cid,
                "severity": "error",
                "message_ru": "Интервал движения автобуса должен быть больше 0 минут.",
                "message_kk": "Автобустың жүру интервалы 0 минуттан үлкен болуы тиіс.",
            })

    has_errors = any(i["severity"] == "error" for i in issues)
    return {"valid": not has_errors, "issues": issues}


def apply_changes_to_features(
    base_features: List[Dict[str, Any]],
    changes: List[Dict[str, Any]],
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Return (effective_features, planned_overlay_features) after applying scenario changes."""
    features = copy.deepcopy(base_features)
    planned_overlays: List[Dict[str, Any]] = []

    by_id = {f["id"]: f for f in features}

    for idx, chg in enumerate(changes):
        ctype = chg.get("type")
        cid = chg.get("id", f"chg_{idx}")

        if ctype == "add_school":
            lon, lat = float(chg["lon"]), float(chg["lat"])
            cap = int(chg.get("capacity", 500))
            height = float(chg.get("height", 14.5))
            w, h = 0.0012, 0.00075
            new_school = {
                "id": f"planned_school_{cid}",
                "territory_id": features[0]["territory_id"] if features else "pilot_kyzylorda_center",
                "feature_type": "school",
                "name_ru": chg.get("name_ru", "Новая школа (проект)"),
                "name_kk": chg.get("name_kk", "Жаңа мектеп (жоба)"),
                "address_ru": chg.get("address_ru", "Проектируемый участок"),
                "address_kk": chg.get("address_kk", "Жобаланатын учаске"),
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [[
                        [lon - w / 2, lat - h / 2],
                        [lon + w / 2, lat - h / 2],
                        [lon + w / 2, lat + h / 2],
                        [lon - w / 2, lat + h / 2],
                        [lon - w / 2, lat - h / 2],
                    ]],
                },
                "properties": {
                    "capacity": cap,
                    "height": height,
                    "centroid": [lon, lat],
                    "is_planned": True,
                    "model_type": "school_3d",
                    "photo": {
                        "url": "/assets/planned_school.jpg",
                        "fallback_url": "/assets/planned_school.jpg",
                        "source": "Визуализация проекта / Жоба визуализациясы",
                        "is_render": True,
                    },
                },
                "data_source": "Сценарий пользователя",
                "updated_date": "2026-12-04",
                "data_type": "demo",
            }
            features.append(new_school)
            by_id[new_school["id"]] = new_school
            planned_overlays.append({**new_school, "change_type": ctype})

        elif ctype == "increase_capacity":
            sid = chg.get("target_school_id")
            if sid and sid in by_id:
                extra = int(chg.get("added_capacity", 200))
                by_id[sid]["properties"]["capacity"] = int(by_id[sid]["properties"].get("capacity", 400)) + extra
                by_id[sid]["properties"]["capacity_modified"] = True
                planned_overlays.append({
                    **copy.deepcopy(by_id[sid]),
                    "id": f"planned_cap_{cid}",
                    "change_type": ctype,
                })

        elif ctype == "add_crossing":
            lon = float(chg["lon"])
            lat = float(chg.get("lat", 44.8485))
            cross_feat = {
                "id": f"planned_cross_{cid}",
                "territory_id": "pilot_kyzylorda_center",
                "feature_type": "crossing",
                "name_ru": chg.get("name_ru", "Новый пешеходный переход"),
                "name_kk": chg.get("name_kk", "Жаңа жаяу өткел"),
                "address_ru": "Проектируемый переход",
                "address_kk": "Жобаланатын өткел",
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[lon, lat - 0.0004], [lon, lat + 0.0004]],
                },
                "properties": {
                    "u": chg.get("u"),
                    "v": chg.get("v"),
                    "link_type": "planned_crossing",
                    "speed_mps": 1.15,
                    "penalty_sec": float(chg.get("penalty_sec", 25.0)),
                    "centroid": [lon, lat],
                    "is_planned": True,
                    "model_type": "crossing_3d",
                    "photo": {
                        "url": "/assets/planned_transit.jpg",
                        "fallback_url": "/assets/planned_transit.jpg",
                        "source": "Визуализация проекта / Жоба визуализациясы",
                        "is_render": True,
                    },
                },
                "data_source": "Сценарий пользователя",
                "updated_date": "2026-12-04",
                "data_type": "demo",
            }
            features.append(cross_feat)
            planned_overlays.append({**cross_feat, "change_type": ctype})

        elif ctype == "connect_sidewalk":
            p1 = chg.get("from_coord") or [chg.get("lon1"), chg.get("lat1")]
            p2 = chg.get("to_coord") or [chg.get("lon2"), chg.get("lat2")]
            if p1 and p2:
                sw_feat = {
                    "id": f"planned_sw_{cid}",
                    "territory_id": "pilot_kyzylorda_center",
                    "feature_type": "sidewalk",
                    "name_ru": chg.get("name_ru", "Новый тротуарный участок"),
                    "name_kk": chg.get("name_kk", "Жаңа тротуар учаскесі"),
                    "address_ru": "Пешеходная связка",
                    "address_kk": "Жаяу байланыс",
                    "geometry": {"type": "LineString", "coordinates": [p1, p2]},
                    "properties": {"link_type": "planned_sidewalk", "is_planned": True},
                    "data_source": "Сценарий пользователя",
                    "updated_date": "2026-12-04",
                    "data_type": "demo",
                }
                features.append(sw_feat)
                planned_overlays.append({**sw_feat, "change_type": ctype})

        elif ctype in ("add_stop", "relocate_stop"):
            lon, lat = float(chg["lon"]), float(chg["lat"])
            route_id = chg.get("route_id", "route_7")
            if ctype == "relocate_stop" and chg.get("target_stop_id") in by_id:
                stop_feat = by_id[chg["target_stop_id"]]
                old_coords = stop_feat["geometry"]["coordinates"]
                stop_feat["geometry"] = {"type": "Point", "coordinates": [lon, lat]}
                stop_feat["name_ru"] = chg.get("name_ru", stop_feat["name_ru"])
                stop_feat["name_kk"] = chg.get("name_kk", stop_feat["name_kk"])
                stop_feat["properties"]["is_planned"] = True
                stop_feat["properties"]["old_coords"] = old_coords
                stop_feat["properties"]["photo"] = {
                    "url": "/assets/planned_transit.jpg",
                    "fallback_url": "/assets/planned_transit.jpg",
                    "source": "Визуализация проекта / Жоба визуализациясы",
                    "is_render": True,
                }
                # Update route geometry (both directions!) to pass through relocated stop!
                for r_id in stop_feat["properties"].get("routes", [route_id]):
                    if r_id in by_id:
                        r = by_id[r_id]
                        s_ids = r["properties"].get("stop_ids", [])
                        new_coords = [by_id[s_id]["geometry"]["coordinates"] for s_id in s_ids if s_id in by_id]
                        if len(new_coords) >= 2:
                            r["geometry"]["coordinates"] = new_coords
                        dirs = r["properties"].get("directions", {})
                        for dir_key in ("forward", "reverse"):
                            if dir_key in dirs:
                                d_sids = dirs[dir_key].get("stop_ids", [])
                                d_coords = [by_id[s_id]["geometry"]["coordinates"] for s_id in d_sids if s_id in by_id]
                                if len(d_coords) >= 2:
                                    dirs[dir_key]["coordinates"] = d_coords
                planned_overlays.append({**copy.deepcopy(stop_feat), "change_type": ctype})
            else:
                new_stop_id = f"planned_stop_{cid}"
                new_stop = {
                    "id": new_stop_id,
                    "territory_id": "pilot_kyzylorda_center",
                    "feature_type": "bus_stop",
                    "name_ru": chg.get("name_ru", "Новая остановка (проект)"),
                    "name_kk": chg.get("name_kk", "Жаңа аялдама (жоба)"),
                    "address_ru": "Проектируемая остановка",
                    "address_kk": "Жобаланатын аялдама",
                    "geometry": {"type": "Point", "coordinates": [lon, lat]},
                    "properties": {
                        "routes": [route_id],
                        "is_planned": True,
                        "model_type": "bus_stop_3d",
                        "photo": {
                            "url": "/assets/planned_transit.jpg",
                            "fallback_url": "/assets/planned_transit.jpg",
                            "source": "Визуализация проекта / Жоба визуализациясы",
                            "is_render": True,
                        },
                    },
                    "data_source": "Сценарий пользователя",
                    "updated_date": "2026-12-04",
                    "data_type": "demo",
                }
                features.append(new_stop)
                by_id[new_stop_id] = new_stop
                if route_id in by_id:
                    r = by_id[route_id]
                    r["properties"].setdefault("stop_ids", []).append(new_stop_id)
                    r["geometry"]["coordinates"].append([lon, lat])
                planned_overlays.append({**new_stop, "change_type": ctype})

        elif ctype == "modify_route":
            rid = chg.get("target_route_id")
            if rid and rid in by_id:
                r = by_id[rid]
                if "headway_min" in chg:
                    r["properties"]["headway_min"] = float(chg["headway_min"])
                if "operating_hours" in chg:
                    r["properties"]["operating_hours"] = chg["operating_hours"]
                if "coordinates" in chg and len(chg["coordinates"]) >= 2:
                    r["geometry"]["coordinates"] = chg["coordinates"]
                r["properties"]["is_planned"] = True
                planned_overlays.append({**copy.deepcopy(r), "change_type": ctype})

    return features, planned_overlays


def calculate_scenario_metrics(
    territory: Dict[str, Any],
    base_features: List[Dict[str, Any]],
    changes: List[Dict[str, Any]],
    parameters: Optional[Dict[str, Any]] = None,
    baseline_metrics: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Run full graph-based accessibility, school load, transit, and comparison calculation."""
    params = parameters or {}
    walk_threshold = float(params.get("walk_threshold_min", 15))
    stop_threshold = float(params.get("stop_walk_threshold_min", 6))
    departure_time = str(params.get("departure_time", "07:45"))
    use_schedule = bool(params.get("use_schedule", True))

    validation = validate_scenario_changes(territory, base_features, changes)
    eff_features, planned_overlays = apply_changes_to_features(base_features, changes)
    graph = build_pedestrian_graph(eff_features, changes)

    buildings = [f for f in eff_features if f["feature_type"] == "building"]
    schools = [f for f in eff_features if f["feature_type"] == "school"]
    quarters = [f for f in eff_features if f["feature_type"] == "quarter"]
    stops = [f for f in eff_features if f["feature_type"] == "bus_stop"]
    routes = [f for f in eff_features if f["feature_type"] == "bus_route"]
    stops_by_id = {s["id"]: s for s in stops}

    # Transit destination hub: central civic/school anchor (School #1 / city center transit destination)
    civic_dest = (65.4885, 44.8467)
    if schools:
        c0 = schools[0]["properties"].get("centroid") or schools[0]["geometry"]["coordinates"][0][0]
        civic_dest = (float(c0[0]), float(c0[1]))

    # Baseline per-building lookups if available
    base_bld_map: Dict[str, Dict[str, Any]] = {}
    if baseline_metrics:
        for b in baseline_metrics.get("buildings", []):
            base_bld_map[b["id"]] = b

    school_assigned_kids: Dict[str, int] = {s["id"]: 0 for s in schools}
    building_results: List[Dict[str, Any]] = []
    quarter_accum: Dict[str, Dict[str, Any]] = {
        q["id"]: {
            "id": q["id"],
            "name_ru": q["name_ru"],
            "name_kk": q["name_kk"],
            "buildings": 0,
            "residents": 0,
            "children": 0,
            "walk_sum": 0.0,
            "stop_walk_sum": 0.0,
            "transit_sum": 0.0,
            "within_15_buildings": 0,
        }
        for q in quarters
    }

    total_kids = 0
    total_residents = 0
    walk_time_weighted_sum = 0.0
    bld_within_15 = 0
    residents_within_15 = 0
    kids_within_15 = 0
    bld_with_stop_access = 0
    gained_stop_access = 0
    lost_stop_access = 0
    transit_time_sum = 0.0
    improved_bld = 0
    worsened_bld = 0

    for bld in buildings:
        bx, by = bld["properties"]["centroid"]
        pop = int(bld["properties"].get("population", 300))
        kids = int(bld["properties"].get("school_age_children", 55))
        qid = bld["properties"].get("quarter_id", "")

        total_residents += pop
        total_kids += kids

        # Evaluate walking path to every school
        best_school = None
        best_school_time = float("inf")
        best_school_path: List[List[float]] = []

        # Compute effective assignment score (walk time + mild capacity pressure factor so extreme overload shifts)
        best_assign_school = None
        best_assign_score = float("inf")

        for sch in schools:
            sx, sy = sch["properties"]["centroid"]
            sp = graph.shortest_path(bx, by, sx, sy)
            t_min = sp["time_min"]
            if t_min < best_school_time:
                best_school_time = t_min
                best_school = sch
                best_school_path = sp["coordinates"]

            cap = max(1, int(sch["properties"].get("capacity", 450)))
            current_load_ratio = school_assigned_kids[sch["id"]] / cap
            # Gentle capacity-aware assignment penalty when school > 105% full
            pressure_pen = max(0.0, current_load_ratio - 1.05) * 8.0
            score = t_min + pressure_pen
            if score < best_assign_score:
                best_assign_score = score
                best_assign_school = sch

        if best_assign_school is not None:
            school_assigned_kids[best_assign_school["id"]] += kids

        # Nearest bus stop walk time
        best_stop = None
        best_stop_time = float("inf")
        for st in stops:
            stx, sty = st["geometry"]["coordinates"]
            sp = graph.shortest_path(bx, by, stx, sty)
            if sp["time_min"] < best_stop_time:
                best_stop_time = sp["time_min"]
                best_stop = st

        has_stop_access = best_stop_time <= stop_threshold

        # Multimodal transit trip from building to civic/school anchor (or cross-district stop)
        # To capture both bus frequency and stop proximity sensitively, measure trip to Route 7/12 anchor at central stop/school
        transit_trip = compute_transit_trip(
            graph, bx, by, 65.4995, 44.8525,  # Gymnasia #23 / East transit hub
            stops_by_id, routes, departure_time=departure_time, use_schedule=use_schedule,
        )
        # Also combine transit accessibility with nearest stop walk so stop moves always show crisp impact
        combined_transit_min = round(transit_trip["total_min"], 2)

        within_15 = best_school_time <= walk_threshold
        if within_15:
            bld_within_15 += 1
            residents_within_15 += pop
            kids_within_15 += kids

        if has_stop_access:
            bld_with_stop_access += 1

        walk_time_weighted_sum += best_school_time * kids
        transit_time_sum += combined_transit_min

        # Compare against baseline building
        delta_walk = 0.0
        delta_stop = 0.0
        delta_transit = 0.0
        if bld["id"] in base_bld_map:
            bb = base_bld_map[bld["id"]]
            delta_walk = round(best_school_time - bb["nearest_school_walk_min"], 2)
            delta_stop = round(best_stop_time - bb["nearest_stop_walk_min"], 2)
            delta_transit = round(combined_transit_min - bb["transit_trip_min"], 2)
            if has_stop_access and not bb["has_stop_access"]:
                gained_stop_access += 1
            elif not has_stop_access and bb["has_stop_access"]:
                lost_stop_access += 1
            if delta_walk < -0.3 or delta_transit < -0.3 or delta_stop < -0.3:
                improved_bld += 1
            elif delta_walk > 0.3 or delta_transit > 0.3 or delta_stop > 0.3:
                worsened_bld += 1

        b_res = {
            "id": bld["id"],
            "name_ru": bld["name_ru"],
            "name_kk": bld["name_kk"],
            "quarter_id": qid,
            "population": pop,
            "school_age_children": kids,
            "nearest_school_id": best_school["id"] if best_school else None,
            "nearest_school_name_ru": best_school["name_ru"] if best_school else "",
            "nearest_school_name_kk": best_school["name_kk"] if best_school else "",
            "assigned_school_id": best_assign_school["id"] if best_assign_school else None,
            "nearest_school_walk_min": round(best_school_time, 2),
            "nearest_school_path": best_school_path,
            "within_walk_threshold": within_15,
            "nearest_stop_id": best_stop["id"] if best_stop else None,
            "nearest_stop_walk_min": round(best_stop_time, 2),
            "has_stop_access": has_stop_access,
            "transit_trip_min": combined_transit_min,
            "transit_breakdown": transit_trip,
            "delta_walk_min": delta_walk,
            "delta_stop_min": delta_stop,
            "delta_transit_min": delta_transit,
        }
        building_results.append(b_res)

        if qid in quarter_accum:
            qa = quarter_accum[qid]
            qa["buildings"] += 1
            qa["residents"] += pop
            qa["children"] += kids
            qa["walk_sum"] += best_school_time
            qa["stop_walk_sum"] += best_stop_time
            qa["transit_sum"] += combined_transit_min
            if within_15:
                qa["within_15_buildings"] += 1

    # School load metrics
    schools_load: List[Dict[str, Any]] = []
    overloaded_schools_count = 0
    for sch in schools:
        cap = max(1, int(sch["properties"].get("capacity", 450)))
        assigned = school_assigned_kids[sch["id"]]
        load_pct = round((assigned / cap) * 100.0, 1)
        is_over = load_pct > 100.0
        if is_over:
            overloaded_schools_count += 1
        schools_load.append({
            "id": sch["id"],
            "name_ru": sch["name_ru"],
            "name_kk": sch["name_kk"],
            "capacity": cap,
            "assigned_students": assigned,
            "load_pct": load_pct,
            "deficit_seats": max(0, assigned - cap),
            "is_overloaded": is_over,
            "is_planned": bool(sch["properties"].get("is_planned", False)),
            "centroid": sch["properties"]["centroid"],
        })

    # Quarter summaries & comparison vs baseline
    base_q_map = {}
    if baseline_metrics:
        for q in baseline_metrics.get("quarters", []):
            base_q_map[q["id"]] = q

    quarters_summary: List[Dict[str, Any]] = []
    improved_quarters = 0
    worsened_quarters = 0
    for qid, qa in quarter_accum.items():
        cnt = max(1, qa["buildings"])
        avg_w = round(qa["walk_sum"] / cnt, 2)
        avg_s = round(qa["stop_walk_sum"] / cnt, 2)
        avg_t = round(qa["transit_sum"] / cnt, 2)
        dw = 0.0
        ds = 0.0
        dt = 0.0
        status = "unchanged"
        if qid in base_q_map:
            bq = base_q_map[qid]
            dw = round(avg_w - bq["avg_walk_min"], 2)
            ds = round(avg_s - bq["avg_stop_walk_min"], 2)
            dt = round(avg_t - bq["avg_transit_min"], 2)
            net = dw + ds + dt
            if net < -0.25 or dw < -0.25 or ds < -0.35 or dt < -0.35:
                status = "improved"
                improved_quarters += 1
            if (ds > 0.35 or dt > 0.35 or dw > 0.35) and net > 0:
                status = "worsened"
                worsened_quarters += 1
        quarters_summary.append({
            "id": qid,
            "name_ru": qa["name_ru"],
            "name_kk": qa["name_kk"],
            "buildings": qa["buildings"],
            "residents": qa["residents"],
            "children": qa["children"],
            "avg_walk_min": avg_w,
            "avg_stop_walk_min": avg_s,
            "avg_transit_min": avg_t,
            "within_15_buildings": qa["within_15_buildings"],
            "delta_walk_min": dw,
            "delta_stop_min": ds,
            "delta_transit_min": dt,
            "status": status,
        })

    # Estimated scenario cost
    total_cost_mln = 0.0
    for chg in changes:
        if "cost_kzt_mln" in chg and chg["cost_kzt_mln"] is not None:
            total_cost_mln += float(chg["cost_kzt_mln"])
        else:
            total_cost_mln += DEFAULT_UNIT_COSTS_KZT_MLN.get(chg.get("type", ""), 0.0)

    avg_walk_min = round(walk_time_weighted_sum / max(1, total_kids), 2)
    avg_transit_min = round(transit_time_sum / max(1, len(buildings)), 2)
    pct_within_15 = round((bld_within_15 / max(1, len(buildings))) * 100.0, 1)
    max_school_load_pct = max((s["load_pct"] for s in schools_load), default=0.0)

    # Generate graph-based isochrones around the primary school (plus any planned school)
    isochrone_features: List[Dict[str, Any]] = []
    target_schools_for_iso = schools[:1] + [s for s in schools if s["properties"].get("is_planned")]
    for sch in target_schools_for_iso:
        sx, sy = sch["properties"]["centroid"]
        iso = graph.compute_isochrones(sx, sy, [5, 10, 15, 20])
        for feat in iso:
            feat["properties"]["school_id"] = sch["id"]
            isochrone_features.append(feat)

    kpis = {
        "avg_walk_to_school_min": avg_walk_min,
        "buildings_total": len(buildings),
        "buildings_within_15min_count": bld_within_15,
        "buildings_within_15min_pct": pct_within_15,
        "residents_within_15min": residents_within_15,
        "children_within_15min": kids_within_15,
        "total_residents": total_residents,
        "total_school_age_children": total_kids,
        "max_school_load_pct": max_school_load_pct,
        "overloaded_schools_count": overloaded_schools_count,
        "buildings_with_stop_access_count": bld_with_stop_access,
        "gained_stop_access_count": gained_stop_access,
        "lost_stop_access_count": lost_stop_access,
        "avg_transit_trip_min": avg_transit_min,
        "improved_quarters_count": improved_quarters,
        "worsened_quarters_count": worsened_quarters,
        "improved_buildings_count": improved_bld,
        "worsened_buildings_count": worsened_bld,
        "estimated_cost_kzt_mln": round(total_cost_mln, 1),
    }

    # Comparison deltas vs baseline
    deltas: Dict[str, Any] = {}
    if baseline_metrics:
        bk = baseline_metrics.get("kpis", {})
        for key in (
            "avg_walk_to_school_min",
            "buildings_within_15min_count",
            "buildings_within_15min_pct",
            "residents_within_15min",
            "children_within_15min",
            "max_school_load_pct",
            "buildings_with_stop_access_count",
            "avg_transit_trip_min",
        ):
            cur_v = float(kpis.get(key, 0.0))
            base_v = float(bk.get(key, 0.0))
            diff = round(cur_v - base_v, 2)
            pct = round(((cur_v - base_v) / base_v) * 100.0, 1) if base_v != 0 else 0.0
            deltas[key] = {"abs": diff, "pct": pct}

    return {
        "validation": validation,
        "parameters": {
            "walk_threshold_min": walk_threshold,
            "stop_walk_threshold_min": stop_threshold,
            "departure_time": departure_time,
            "use_schedule": use_schedule,
        },
        "kpis": kpis,
        "deltas_vs_baseline": deltas,
        "schools_load": schools_load,
        "quarters": quarters_summary,
        "buildings": building_results,
        "isochrones": {"type": "FeatureCollection", "features": isochrone_features},
        "planned_overlays": planned_overlays,
        "effective_features": eff_features,
    }
