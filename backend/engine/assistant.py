"""AI Module 2: Bilingual (RU/KK) Scenario Assistant grounded in calculated metrics."""

from typing import Dict, Any, List, Optional


def _detect_language(query: str, preferred_lang: str = "ru") -> str:
    """Detect Kazakh vs Russian from query characters/keywords, falling back to preferred_lang."""
    kk_chars = set("әіңғүұқөһӘІҢҒҮҰҚӨҺ")
    if any(ch in kk_chars for ch in query):
        return "kk"
    kk_words = ("қай", "қандай", "неге", "мектеп", "аялдама", "өткел", "жүктеме", "ұта", "жеңе", "жақсар", "ұзағ")
    q_low = query.lower()
    if any(w in q_low for w in kk_words):
        return "kk"
    return preferred_lang if preferred_lang in ("ru", "kk") else "ru"


def answer_scenario_question(
    query: str,
    scenario: Dict[str, Any],
    baseline: Optional[Dict[str, Any]],
    features: List[Dict[str, Any]],
    preferred_lang: str = "ru",
) -> Dict[str, Any]:
    """Answer user questions strictly from computed scenario metrics + return map jump targets."""
    lang = _detect_language(query, preferred_lang)
    q = query.lower().strip()

    metrics = scenario.get("metrics_result") or {}
    kpis = metrics.get("kpis", {})
    quarters = metrics.get("quarters", [])
    schools = metrics.get("schools_load", [])
    deltas = metrics.get("deltas_vs_baseline", {})

    if not kpis:
        return {
            "language": lang,
            "answer": (
                "Недостаточно рассчитанных данных для ответа: сначала запустите расчёт сценария на карте."
                if lang == "ru"
                else "Жауап беру үшін есептелген деректер жеткіліксіз: алдымен картада сценарий есебін іске қосыңыз."
            ),
            "missing_data": ["metrics_result"],
            "targets": [],
        }

    # Lookup centroids for clickable map navigation targets
    feat_centroids: Dict[str, List[float]] = {}
    for f in features:
        geom = f.get("geometry", {})
        props = f.get("properties", {})
        if "centroid" in props:
            feat_centroids[f["id"]] = props["centroid"]
        elif "center" in props:
            feat_centroids[f["id"]] = props["center"]
        elif geom.get("type") == "Point":
            feat_centroids[f["id"]] = geom["coordinates"]

    targets: List[Dict[str, Any]] = []
    missing_data: List[str] = []

    # Check if user asks about unsupported/missing domain data
    untracked_keywords = (
        "больниц", "поликлиник", "эколог", "воздух", "шум", "дтп", "авар", "арал", "казал", "шиел",
        "аурухана", "ауа", "шу", "апат", "қазалы", "шиелі",
    )
    if any(kw in q for kw in untracked_keywords):
        if lang == "ru":
            ans = (
                "Для точного ответа по этому запросу не хватает исходных данных в активном пилотном наборе: "
                "текущая расчётная модель охватывает пешеходную сеть, школы и автобусные маршруты пилотной зоны г. Кызылорды, "
                "но не содержит данных по медицинским объектам, датчикам экологии или детальной УДС районных центров."
            )
        else:
            ans = (
                "Бұл сұраққа дәл жауап беру үшін белсенді пилоттық деректер жинағында бастапқы мәліметтер жетіспейді: "
                "қазіргі есептік модель Қызылорда қ. пилоттық аймағының жаяу жүргіншілер желісін, мектептері мен автобус маршруттарын қамтиды, "
                "бірақ медициналық нысандар, экология датчиктері немесе аудан орталықтарының егжей-тегжейлі ЖҚЖ бойынша деректер жоқ."
            )
        return {
            "language": lang,
            "answer": ans,
            "missing_data": ["health_facilities", "environmental_sensors", "district_street_graph"],
            "targets": [],
        }

    # 1. Which quarters win / benefit?
    if any(k in q for k in ("выигр", "лучше", "польз", "сократ", "ұта", "жеңе", "жақсар", "пайда", "қысқар")):
        improved = [qt for qt in quarters if qt.get("status") == "improved"]
        improved_sorted = sorted(
            improved or quarters,
            key=lambda qt: qt.get("delta_walk_min", 0.0) + qt.get("delta_stop_min", 0.0) + qt.get("delta_transit_min", 0.0),
        )
        top_q = [qt for qt in improved_sorted if (qt.get("delta_walk_min", 0) < -0.1 or qt.get("delta_stop_min", 0) < -0.1 or qt.get("delta_transit_min", 0) < -0.1)]
        if not top_q:
            if lang == "ru":
                ans = (
                    f"В сценарии «{scenario['name_ru']}» существенного улучшения времени пути по кварталам относительно базового варианта не зафиксировано. "
                    f"Среднее время пешего пути к школе: {kpis.get('avg_walk_to_school_min')} мин, "
                    f"доля зданий в зоне 15 мин: {kpis.get('buildings_within_15min_pct')}%."
                )
            else:
                ans = (
                    f"«{scenario['name_kk']}» сценарийінде базалық нұсқамен салыстырғанда кварталдар бойынша жол уақытының айтарлықтай жақсаруы тіркелген жоқ. "
                    f"Мектепке жаяу жетудің орташа уақыты: {kpis.get('avg_walk_to_school_min')} мин, "
                    f"15 мин аймағындағы үйлер үлесі: {kpis.get('buildings_within_15min_pct')}%."
                )
        else:
            lines = []
            for qt in top_q[:3]:
                coords = feat_centroids.get(qt["id"], [65.489, 44.8498])
                targets.append({
                    "type": "quarter",
                    "id": qt["id"],
                    "name_ru": qt["name_ru"],
                    "name_kk": qt["name_kk"],
                    "lon": coords[0],
                    "lat": coords[1],
                })
                if lang == "ru":
                    lines.append(
                        f"• {qt['name_ru']}: путь к школе {qt['avg_walk_min']} мин ({qt['delta_walk_min']:+.1f} мин), "
                        f"до остановки {qt['avg_stop_walk_min']} мин ({qt['delta_stop_min']:+.1f} мин), "
                        f"поездка на транспорте {qt['avg_transit_min']} мин ({qt['delta_transit_min']:+.1f} мин)."
                    )
                else:
                    lines.append(
                        f"• {qt['name_kk']}: мектепке жол {qt['avg_walk_min']} мин ({qt['delta_walk_min']:+.1f} мин), "
                        f"аялдамаға дейін {qt['avg_stop_walk_min']} мин ({qt['delta_stop_min']:+.1f} мин), "
                        f"көлікпен сапар {qt['avg_transit_min']} мин ({qt['delta_transit_min']:+.1f} мин)."
                    )
            dw_tot = deltas.get("avg_walk_to_school_min", {}).get("abs", 0)
            if lang == "ru":
                ans = (
                    f"По расчётам сценария «{scenario['name_ru']}» наибольший выигрыш получают {len(top_q)} квартал(а):\n"
                    + "\n".join(lines)
                    + f"\nИтого среднее время пути к школе изменилось на {dw_tot:+.2f} мин, "
                    f"в зоне 15 мин теперь {kpis.get('buildings_within_15min_count')} из {kpis.get('buildings_total')} жилых зданий ({kpis.get('buildings_within_15min_pct')}%)."
                )
            else:
                ans = (
                    f"«{scenario['name_kk']}» сценарийінің есебі бойынша ең көп ұтатын {len(top_q)} квартал:\n"
                    + "\n".join(lines)
                    + f"\nЖалпы мектепке дейінгі орташа уақыт {dw_tot:+.2f} мин өзгерді, "
                    f"15 мин аймағында {kpis.get('buildings_total')} тұрғын үйдің {kpis.get('buildings_within_15min_count')}-і ({kpis.get('buildings_within_15min_pct')}%) орналасқан."
                )
        return {"language": lang, "answer": ans, "missing_data": missing_data, "targets": targets}

    # 2. Which school remains overloaded?
    if any(k in q for k in ("перегруж", "нагруз", "школ", "вместим", "жүкте", "мектеп", "сыйым", "артық")):
        overloaded = [s for s in schools if s.get("is_overloaded")]
        sorted_sch = sorted(schools, key=lambda s: s["load_pct"], reverse=True)
        for s in sorted_sch[:3]:
            c = s.get("centroid") or feat_centroids.get(s["id"], [65.489, 44.8498])
            targets.append({
                "type": "school",
                "id": s["id"],
                "name_ru": s["name_ru"],
                "name_kk": s["name_kk"],
                "lon": c[0],
                "lat": c[1],
            })
        sch_lines = [
            (
                f"• {s['name_ru']}: {s['assigned_students']} уч. при вместимости {s['capacity']} ({s['load_pct']}%, дефицит {s['deficit_seats']} мест)"
                if lang == "ru"
                else f"• {s['name_kk']}: {s['assigned_students']} оқушы, сыйымдылығы {s['capacity']} ({s['load_pct']}%, тапшылық {s['deficit_seats']} орын)"
            )
            for s in sorted_sch
        ]
        if lang == "ru":
            header = (
                f"Перегруженными остаются {len(overloaded)} школ(ы) из {len(schools)} (максимальная загрузка {kpis.get('max_school_load_pct')}%):"
                if overloaded
                else f"Критически перегруженных школ нет! Все {len(schools)} школ(ы) укладываются в проектную вместимость (макс. {kpis.get('max_school_load_pct')}%):"
            )
        else:
            header = (
                f"{len(schools)} мектептің {len(overloaded)}-і артық жүктемемен жұмыс істейді (ең жоғары жүктеме {kpis.get('max_school_load_pct')}%):"
                if overloaded
                else f"Шектен тыс жүктелген мектептер жоқ! Барлық {len(schools)} мектеп жобалық сыйымдылық шегінде (макс. {kpis.get('max_school_load_pct')}%):"
            )
        return {
            "language": lang,
            "answer": header + "\n" + "\n".join(sch_lines),
            "missing_data": missing_data,
            "targets": targets,
        }

    # 3. Why did some residents walk longer after bus stop relocation?
    if any(k in q for k in ("останов", "перенос", "дольше", "ухудш", "аялдама", "көшір", "ұзағ", "нашар")):
        worsened = [qt for qt in quarters if qt.get("delta_stop_min", 0) > 0.25 or qt.get("delta_transit_min", 0) > 0.25]
        improved = [qt for qt in quarters if qt.get("delta_stop_min", 0) < -0.25 or qt.get("delta_transit_min", 0) < -0.25]
        for qt in (worsened + improved)[:4]:
            c = feat_centroids.get(qt["id"], [65.489, 44.8498])
            targets.append({
                "type": "quarter",
                "id": qt["id"],
                "name_ru": qt["name_ru"],
                "name_kk": qt["name_kk"],
                "lon": c[0],
                "lat": c[1],
            })
        if worsened:
            w_desc = ", ".join(
                f"{qt['name_ru']} (+{qt['delta_stop_min']:.1f} мин к остановке)" if lang == "ru"
                else f"{qt['name_kk']} (аялдамаға +{qt['delta_stop_min']:.1f} мин)"
                for qt in worsened
            )
            i_desc = ", ".join(
                f"{qt['name_ru']} ({qt['delta_stop_min']:+.1f} мин)" if lang == "ru"
                else f"{qt['name_kk']} ({qt['delta_stop_min']:+.1f} мин)"
                for qt in improved
            ) or ("нет" if lang == "ru" else "жоқ")
            if lang == "ru":
                ans = (
                    f"После переноса остановки точка входа в маршрут №7 сместилась на юг/восток от прежнего створа ул. Айтеке би — Бейбарыса. "
                    f"Из-за этого дольше стали идти жители: {w_desc} "
                    f"(потеряли доступ в {metrics['parameters']['stop_walk_threshold_min']}-мин зоне: {kpis.get('lost_stop_access_count')} зданий). "
                    f"Одновременно доступ улучшился для: {i_desc} (получили доступ: {kpis.get('gained_stop_access_count')} зданий)."
                )
            else:
                ans = (
                    f"Аялдаманы көшіргеннен кейін №7 маршрутқа кіру нүктесі Әйтеке би — Бейбарыс қиылысынан оңтүстік-шығысқа ығысты. "
                    f"Соның салдарынан тұрғындар ұзағырақ жүреді: {w_desc} "
                    f"({metrics['parameters']['stop_walk_threshold_min']} мин аймағында қолжетімділігін жоғалтқан үйлер: {kpis.get('lost_stop_access_count')}). "
                    f"Сонымен қатар қолжетімділік жақсарды: {i_desc} (қосылған үйлер: {kpis.get('gained_stop_access_count')})."
                )
        else:
            if lang == "ru":
                ans = (
                    f"В активном сценарии ухудшения доступа к остановкам не выявлено "
                    f"(зданий в {metrics['parameters']['stop_walk_threshold_min']}-мин доступности: {kpis.get('buildings_with_stop_access_count')}, "
                    f"средняя поездка: {kpis.get('avg_transit_trip_min')} мин)."
                )
            else:
                ans = (
                    f"Белсенді сценарийде аялдамаларға қолжетімділіктің нашарлауы анықталмады "
                    f"({metrics['parameters']['stop_walk_threshold_min']} мин аймағындағы үйлер: {kpis.get('buildings_with_stop_access_count')}, "
                    f"орташа сапар: {kpis.get('avg_transit_trip_min')} мин)."
                )
        return {"language": lang, "answer": ans, "missing_data": missing_data, "targets": targets}

    # 4. General summary fallback grounded in all KPIs
    for qt in quarters[:2]:
        c = feat_centroids.get(qt["id"], [65.489, 44.8498])
        targets.append({
            "type": "quarter",
            "id": qt["id"],
            "name_ru": qt["name_ru"],
            "name_kk": qt["name_kk"],
            "lon": c[0],
            "lat": c[1],
        })
    if lang == "ru":
        ans = (
            f"Сводка по сценарию «{scenario['name_ru']}»:\n"
            f"• Средний пеший путь до школы: {kpis.get('avg_walk_to_school_min')} мин\n"
            f"• Жилых зданий в 15-мин доступности: {kpis.get('buildings_within_15min_count')}/{kpis.get('buildings_total')} ({kpis.get('buildings_within_15min_pct')}%), это ~{kpis.get('children_within_15min')} школьников\n"
            f"• Макс. загрузка школы: {kpis.get('max_school_load_pct')}% (перегружено школ: {kpis.get('overloaded_schools_count')})\n"
            f"• Доступ к остановкам: {kpis.get('buildings_with_stop_access_count')} зданий (+{kpis.get('gained_stop_access_count')} / -{kpis.get('lost_stop_access_count')})\n"
            f"• Ориентировочная стоимость: {kpis.get('estimated_cost_kzt_mln')} млн ₸."
        )
    else:
        ans = (
            f"«{scenario['name_kk']}» сценарийі бойынша қорытынды:\n"
            f"• Мектепке жаяу орташа жол уақыты: {kpis.get('avg_walk_to_school_min')} мин\n"
            f"• 15 мин қолжетімділіктегі үйлер: {kpis.get('buildings_within_15min_count')}/{kpis.get('buildings_total')} ({kpis.get('buildings_within_15min_pct')}%), шамамен {kpis.get('children_within_15min')} оқушы\n"
            f"• Мектептің макс. жүктемесі: {kpis.get('max_school_load_pct')}% (артық жүктелген мектептер: {kpis.get('overloaded_schools_count')})\n"
            f"• Аялдамаларға қолжетімділік: {kpis.get('buildings_with_stop_access_count')} үй (+{kpis.get('gained_stop_access_count')} / -{kpis.get('lost_stop_access_count')})\n"
            f"• Болжамды құны: {kpis.get('estimated_cost_kzt_mln')} млн ₸."
        )
    return {"language": lang, "answer": ans, "missing_data": missing_data, "targets": targets}
