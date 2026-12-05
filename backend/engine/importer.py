"""GeoJSON and CSV import validator and parser with row-level error reporting."""

import csv
import io
import json
from typing import Dict, Any, List, Tuple


ALLOWED_FEATURE_TYPES = {
    "quarter", "building", "school", "bus_stop", "bus_route",
    "street", "sidewalk", "crossing", "settlement", "regional_link",
}


def validate_and_parse_geojson(
    raw_text: str, territory_id: str, source_org: str, updated_date: str, data_type: str
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Validate GeoJSON FeatureCollection and return (valid_features, row_errors)."""
    errors: List[Dict[str, Any]] = []
    valid: List[Dict[str, Any]] = []

    try:
        payload = json.loads(raw_text)
    except json.JSONDecodeError as exc:
        return [], [{"row": 0, "error_ru": f"Некорректный JSON: {exc}", "error_kk": f"Жарамсыз JSON: {exc}"}]

    if payload.get("type") != "FeatureCollection" or not isinstance(payload.get("features"), list):
        return [], [{
            "row": 0,
            "error_ru": "Ожидается GeoJSON FeatureCollection с массивом features.",
            "error_kk": "features массиві бар GeoJSON FeatureCollection күтіледі.",
        }]

    for idx, feat in enumerate(payload["features"], start=1):
        if not isinstance(feat, dict) or feat.get("type") != "Feature":
            errors.append({"row": idx, "error_ru": "Элемент не является GeoJSON Feature.", "error_kk": "Элемент GeoJSON Feature емес."})
            continue
        geom = feat.get("geometry")
        props = feat.get("properties") or {}
        if not isinstance(geom, dict) or "type" not in geom or "coordinates" not in geom:
            errors.append({"row": idx, "error_ru": "Отсутствует корректная geometry.", "error_kk": "Дұрыс geometry жоқ."})
            continue
        ftype = props.get("feature_type", "building")
        if ftype not in ALLOWED_FEATURE_TYPES:
            errors.append({
                "row": idx,
                "error_ru": f"Неизвестный тип объекта '{ftype}'.",
                "error_kk": f"Белгісіз нысан түрі '{ftype}'.",
            })
            continue
        name_ru = props.get("name_ru") or props.get("name")
        if not name_ru:
            errors.append({
                "row": idx,
                "error_ru": "Отсутствует поле name_ru или name в properties.",
                "error_kk": "properties ішінде name_ru немесе name өрісі жоқ.",
            })
            continue

        fid = str(feat.get("id") or props.get("id") or f"imp_geo_{territory_id}_{idx}")
        valid.append({
            "id": fid,
            "territory_id": territory_id,
            "feature_type": ftype,
            "name_ru": str(name_ru),
            "name_kk": str(props.get("name_kk") or name_ru),
            "address_ru": str(props.get("address_ru") or ""),
            "address_kk": str(props.get("address_kk") or props.get("address_ru") or ""),
            "geometry": geom,
            "properties": props,
            "data_source": source_org,
            "updated_date": updated_date,
            "data_type": data_type,
        })

    return valid, errors


def validate_and_parse_csv(
    raw_text: str, category: str, territory_id: str, source_org: str, updated_date: str, data_type: str
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Validate CSV for schools, bus_stops, or schedules and return (valid_features, row_errors)."""
    errors: List[Dict[str, Any]] = []
    valid: List[Dict[str, Any]] = []

    reader = csv.DictReader(io.StringIO(raw_text.strip()))
    if not reader.fieldnames:
        return [], [{"row": 0, "error_ru": "Пустой CSV файл или отсутствует заголовок.", "error_kk": "Бос CSV файлы немесе тақырыбы жоқ."}]

    required = {"id", "name_ru", "lon", "lat"}
    if category == "schools":
        required.add("capacity")
    missing_cols = required - set(f.strip() for f in reader.fieldnames)
    if missing_cols:
        cols_str = ", ".join(sorted(missing_cols))
        return [], [{
            "row": 1,
            "error_ru": f"Отсутствуют обязательные колонки: {cols_str}",
            "error_kk": f"Міндетті бағандар жоқ: {cols_str}",
        }]

    for row_num, row in enumerate(reader, start=2):
        rid = (row.get("id") or "").strip()
        name_ru = (row.get("name_ru") or "").strip()
        if not rid or not name_ru:
            errors.append({"row": row_num, "error_ru": "Пустой id или name_ru.", "error_kk": "id немесе name_ru бос."})
            continue
        try:
            lon = float(row["lon"])
            lat = float(row["lat"])
            if not (-180 <= lon <= 180 and -90 <= lat <= 90):
                raise ValueError("Out of WGS84 range")
        except (ValueError, TypeError):
            errors.append({"row": row_num, "error_ru": "Некорректные координаты lon/lat.", "error_kk": "lon/lat координаттары жарамсыз."})
            continue

        props: Dict[str, Any] = {"centroid": [lon, lat]}
        ftype = "bus_stop"
        geom: Dict[str, Any] = {"type": "Point", "coordinates": [lon, lat]}

        if category == "schools":
            ftype = "school"
            try:
                cap = int(float(row["capacity"]))
                if cap <= 0:
                    raise ValueError()
                props["capacity"] = cap
                props["height"] = float(row.get("height") or 13.5)
                w, h = 0.0011, 0.0007
                geom = {
                    "type": "Polygon",
                    "coordinates": [[[lon - w / 2, lat - h / 2], [lon + w / 2, lat - h / 2], [lon + w / 2, lat + h / 2], [lon - w / 2, lat + h / 2], [lon - w / 2, lat - h / 2]]],
                }
            except (ValueError, TypeError):
                errors.append({"row": row_num, "error_ru": "Вместимость (capacity) должна быть целым > 0.", "error_kk": "Сыйымдылық (capacity) > 0 бүтін сан болуы тиіс."})
                continue
        elif category == "stops":
            ftype = "bus_stop"
            props["routes"] = [r.strip() for r in (row.get("routes") or "route_7").split(";") if r.strip()]
            if row.get("headway_min"):
                props["headway_min"] = float(row["headway_min"])

        valid.append({
            "id": rid,
            "territory_id": territory_id,
            "feature_type": ftype,
            "name_ru": name_ru,
            "name_kk": (row.get("name_kk") or name_ru).strip(),
            "address_ru": (row.get("address_ru") or "").strip(),
            "address_kk": (row.get("address_kk") or row.get("address_ru") or "").strip(),
            "geometry": geom,
            "properties": props,
            "data_source": source_org,
            "updated_date": updated_date,
            "data_type": data_type,
        })

    return valid, errors
