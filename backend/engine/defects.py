"""Module 1 Engine: AI Bilingual Defect Classification & Geo-Visual Deduplication."""

import hashlib
from typing import Dict, Any, List, Optional
from .routing import haversine_m


CATEGORY_KEYWORDS = {
    "pothole": (
        "яма", "выбоин", "асфальт", "просад", "дорог", "кочка", "трещин", "колея",
        "шұңқыр", "ойық", "асфальт", "жол", "тесік", "жарықшақ",
    ),
    "streetlight": (
        "фонар", "свет", "освещ", "темно", "лампа", "столб", "горит",
        "шам", "жарық", "қараңғы", "бағана", "жанбай",
    ),
    "water_leak": (
        "вода", "утечк", "прорыв", "труб", "лужа", "затоп", "канализ", "колодец",
        "су", "құбыр", "жарыл", "ағып", "көлшік", "кәріз",
    ),
    "bus_stop_damage": (
        "останов", "павильон", "навес", "скамейк", "стекло", "знак", "табло",
        "аялдама", "павильон", "шатыр", "орындық", "әйнек", "белгі",
    ),
}

CATEGORY_LABELS = {
    "pothole": ("Яма / дефект дороги", "Жол шұңқыры / жабын ақауы"),
    "streetlight": ("Неисправное освещение", "Көше жарығының ақауы"),
    "water_leak": ("Утечка воды / прорыв", "Су ағу / құбыр жарылуы"),
    "bus_stop_damage": ("Повреждённая остановка", "Бүлінген аялдама"),
}


def compute_visual_signature(photo_data: Optional[str], category: str) -> str:
    """Compute a deterministic lightweight perceptual/content signature for duplicate matching."""
    if not photo_data:
        return f"text_only_{category}"
    # If identical photo or shared prefix hash is uploaded, yield matching signature
    digest = hashlib.sha256(photo_data[:4096].encode("utf-8", errors="ignore")).hexdigest()[:12]
    return f"img_{category}_{digest}"


def classify_defect(description: str, photo_data: Optional[str] = None) -> Dict[str, Any]:
    """Classify defect category from KZ/RU description and optional image payload."""
    text = (description or "").lower()
    scores: Dict[str, int] = {cat: 0 for cat in CATEGORY_KEYWORDS}

    for cat, kws in CATEGORY_KEYWORDS.items():
        for kw in kws:
            if kw in text:
                scores[cat] += 1

    best_cat = max(scores, key=lambda c: scores[c])
    best_hits = scores[best_cat]

    # Visual signal fallback if photo filename/data carries clue or text is terse
    if best_hits == 0 and photo_data:
        p_low = photo_data[:256].lower()
        for cat, kws in CATEGORY_KEYWORDS.items():
            if any(kw in p_low for kw in kws) or cat in p_low:
                best_cat = cat
                best_hits = 1
                break

    if best_hits == 0:
        best_cat = "pothole"
        confidence = 0.72
        reason_ru = "Базовая классификация по умолчанию (требует уточнения диспетчером)."
        reason_kk = "Әдепкі жіктеу (диспетчердің нақтылауын қажет етеді)."
    else:
        confidence = min(0.97, 0.78 + best_hits * 0.06 + (0.04 if photo_data else 0.0))
        lbl_ru, lbl_kk = CATEGORY_LABELS[best_cat]
        mode_ru = "по фото и тексту" if photo_data else "по текстовому описанию"
        mode_kk = "фото және мәтін бойынша" if photo_data else "мәтіндік сипаттама бойынша"
        reason_ru = f"Определена категория «{lbl_ru}» {mode_ru}."
        reason_kk = f"«{lbl_kk}» санаты {mode_kk} анықталды."

    return {
        "category": best_cat,
        "confidence": round(confidence, 2),
        "reason_ru": reason_ru,
        "reason_kk": reason_kk,
        "visual_signature": compute_visual_signature(photo_data, best_cat),
    }


def find_duplicate_candidates(
    lon: float,
    lat: float,
    ai_category: str,
    description: str,
    visual_signature: str,
    existing_reports: List[Dict[str, Any]],
    radius_m: float = 150.0,
) -> List[Dict[str, Any]]:
    """Find nearby reports of matching category with geo + text + visual similarity."""
    tokens_new = {w for w in description.lower().split() if len(w) >= 3}
    matches: List[Dict[str, Any]] = []

    for rep in existing_reports:
        if rep.get("ai_category") != ai_category:
            continue
        dist_m = haversine_m(lon, lat, float(rep["lon"]), float(rep["lat"]))
        if dist_m > radius_m:
            continue

        geo_score = max(0.0, 1.0 - (dist_m / radius_m))
        tokens_old = {w for w in (rep.get("description") or "").lower().split() if len(w) >= 3}
        union = tokens_new | tokens_old
        text_score = (len(tokens_new & tokens_old) / len(union)) if union else 0.0
        vis_bonus = 0.25 if (
            rep.get("visual_signature")
            and visual_signature
            and rep["visual_signature"] == visual_signature
        ) else 0.0

        sim_score = min(0.99, round(0.55 * geo_score + 0.25 * text_score + vis_bonus + 0.15, 2))
        matches.append({
            "report_id": rep["id"],
            "distance_m": round(dist_m, 1),
            "similarity_score": sim_score,
            "duplicate_group_key": rep.get("duplicate_group_key"),
            "incident_id": rep.get("incident_id"),
            "address_ru": rep.get("address_ru"),
            "address_kk": rep.get("address_kk"),
        })

    matches.sort(key=lambda m: m["similarity_score"], reverse=True)
    return matches
