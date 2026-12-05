// Standalone client-side runtime for static hosting (GitHub Pages / CDN preview)
// Mirrors FastAPI endpoints using seed_snapshot.json + localStorage state so zero backend is required.

interface SnapState {
  accounts: any[];
  territories: any[];
  datasets: any[];
  territoryFeatures: Record<string, { territory_id: string; count: number; features: any[] }>;
  directories: Record<string, any[]>;
  scenarios: any[];
  defaultForecast: any;
  smartCityOverview: any;
  defects: { reports: any[]; suggested_clusters: any[]; incidents: any[] };
  auylbusAnalytics: any;
  jolImpact: any;
}

const STORAGE_KEY = 'qt_static_state_v4';
let memSnap: SnapState | null = null;
let loadingPromise: Promise<SnapState> | null = null;

function resolveBase(p: string): string {
  const base = (import.meta as any).env?.BASE_URL || './';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  return `${cleanBase}${p.replace(/^\//, '')}`;
}

async function getSnap(): Promise<SnapState> {
  if (memSnap) return memSnap;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        memSnap = JSON.parse(saved);
        return memSnap!;
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      }
    }
    const res = await fetch(resolveBase('seed_snapshot.json'));
    const data: SnapState = await res.json();
    memSnap = data;
    return memSnap;
  })();
  return loadingPromise;
}

function saveSnap(s: SnapState) {
  memSnap = s;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // quota fallback: keep in memory
  }
}

function haversineM(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function classifyDefectText(desc: string, hasPhoto: boolean) {
  const low = desc.toLowerCase();
  let category = 'pothole';
  let reasonRu = 'ИИ определил дорожно-инфраструктурную проблему по описанию.';
  let reasonKk = 'ЖИ сипаттама бойынша жол-инфрақұрылым ақауын анықтады.';
  let conf = hasPhoto ? 0.91 : 0.84;

  if (/яма|выбоин|шұңқыр|асфальт|дорог|жол/.test(low)) {
    category = 'pothole';
    reasonRu = 'Выявлены ключевые признаки дефекта дорожного полотна (яма / просадка).';
    reasonKk = 'Жол жабынының ақауы (шұңқыр / ойық) белгілері анықталды.';
  } else if (/фонар|свет|освещ|шам|жарық|жанбай/.test(low)) {
    category = 'streetlight';
    reasonRu = 'Распознана неисправность уличного освещения.';
    reasonKk = 'Көше жарықтандыру ақауы анықталды.';
  } else if (/вода|утеч|труб|су|ағу|құбыр/.test(low)) {
    category = 'water_leak';
    reasonRu = 'Распознана утечка воды / повреждение водопровода.';
    reasonKk = 'Су ағуы / су құбыры зақымдануы анықталды.';
  } else if (/останов|павильон|аялдама/.test(low)) {
    category = 'bus_stop_damage';
    reasonRu = 'Зафиксировано повреждение остановочного павильона.';
    reasonKk = 'Аялдама павильонының зақымдануы тіркелді.';
  }
  return { category, confidence: conf, reason_ru: reasonRu, reason_kk: reasonKk };
}

function recomputeAuylBusAnalytics(s: SnapState, day = 'tuesday') {
  const routes = s.auylbusAnalytics?.routes?.length
    ? s.auylbusAnalytics.routes
    : s.smartCityOverview.intercity_routes || [];
  const reqs = s.smartCityOverview.passenger_requests || [];
  const daysOrder = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  const labels: Record<string, [string, string, number]> = {
    monday: ['Пн', 'Дс', 1.1],
    tuesday: ['Вт', 'Сс', 1.25],
    wednesday: ['Ср', 'Ср', 1.0],
    thursday: ['Чт', 'Бс', 1.05],
    friday: ['Пт', 'Жм', 1.15],
    saturday: ['Сб', 'Сб', 0.85],
    sunday: ['Вс', 'Жс', 0.65],
  };
  const slots = ['07:00', '08:00', '09:00', '10:00', '13:00', '17:30'];
  const baseHours: Record<string, number> = {
    '07:00': 18,
    '08:00': 32,
    '09:00': 42,
    '10:00': 20,
    '13:00': 16,
    '17:30': 26,
  };
  const byDay: Record<string, number> = {};
  const bySlot: Record<string, number> = {};
  daysOrder.forEach((d) => (byDay[d] = 0));
  slots.forEach((sl) => (bySlot[sl] = 0));

  reqs.forEach((rq: any) => {
    const pax = Number(rq.passengers_count || 1);
    const d = (rq.day_of_week || 'tuesday').toLowerCase();
    if (d in byDay) byDay[d] += pax;
    const hr = Number((rq.target_arrival_time || '09:00').split(':')[0] || 9);
    const bucket = hr <= 7 ? '07:00' : hr <= 8 ? '08:00' : hr <= 9 ? '09:00' : hr <= 11 ? '10:00' : hr <= 15 ? '13:00' : '17:30';
    bySlot[bucket] += pax;
  });

  s.auylbusAnalytics = {
    analytics: {
      ...(s.auylbusAnalytics?.analytics || {}),
      by_day: daysOrder.map((d) => ({
        day: d,
        label_ru: labels[d][0],
        label_kk: labels[d][1],
        real_requests_pax: byDay[d],
        ai_forecast_pax: Math.round(95 * labels[d][2] + byDay[d] * 1.15),
        peak_hour: '09:00',
      })),
      by_hour: slots.map((sl) => {
        const ai = Math.round(baseHours[sl] * 1.12 + bySlot[sl] * 0.65);
        return {
          slot: sl,
          real_requests_pax: bySlot[sl],
          ai_forecast_pax: ai,
          recommended_buses: Math.max(1, Math.ceil(ai / 42)),
        };
      }),
    },
    routes,
    requests: reqs,
    route_options: routes.map((r: any) => {
      const curr = r.approved_departures || r.current_departures || ['07:30', '08:30', '10:00', '13:00', '17:30'];
      const dur = Number(r.base_duration_min || 35);
      const shiftTime = (t: string, minDelta: number) => {
        const [h, m] = t.split(':').map(Number);
        const tot = Math.max(360, h * 60 + m + minDelta);
        return `${String(Math.floor(tot / 60)).padStart(2, '0')}:${String(tot % 60).padStart(2, '0')}`;
      };
      const opt1Dep = [shiftTime(curr[0], -10), shiftTime('09:00', -dur), ...curr.slice(2)];
      return {
        route_id: r.id,
        route_code: r.route_code,
        origin_ru: r.origin_village_ru,
        origin_kk: r.origin_village_kk,
        bus_capacity: r.bus_capacity,
        fleet_count: r.fleet_count,
        day_of_week: day,
        current_departures: curr,
        current_metrics: { on_time_pct: 78, peak_load_pct: 108 },
        options: [
          {
            id: 'opt_target_shift',
            title_ru: 'Вариант 1 — Сдвиг под целевое время (09:00)',
            title_kk: '1-нұсқа — Мақсатты уақытқа ығыстыру (09:00)',
            desc_ru: 'Оптимально совмещает утренние рейсы с заявками на 09:00 без доп. машин.',
            desc_kk: 'Қосымша көліксіз таңғы рейстерді 09:00 сұранысына бейімдейді.',
            departures: opt1Dep,
            on_time_pct: 100,
            peak_load_pct: 86,
            buses_needed: Math.min(r.fleet_count || 3, 2),
          },
          {
            id: 'opt_peak_boost',
            title_ru: 'Вариант 2 — Усиление пика (доп. утренний рейс)',
            title_kk: '2-нұсқа — Шыңды күшейту (қосымша рейс)',
            desc_ru: 'Добавляет дублирующий автобус для разгрузки салона.',
            desc_kk: 'Салонды жеңілдету үшін таңертең қосымша автобус шығарады.',
            departures: [curr[0], shiftTime('09:00', -dur - 5), ...curr.slice(1)],
            on_time_pct: 100,
            peak_load_pct: 64,
            buses_needed: r.fleet_count || 3,
          },
          {
            id: 'opt_takt',
            title_ru: 'Вариант 3 — Равномерный тактовый интервал',
            title_kk: '3-нұсқа — Біркелкі тактілік интервал',
            desc_ru: 'Стабильный интервал 45 минут в течение утра и дня.',
            desc_kk: 'Таңертең және күндіз тұрақты 45 минуттық интервал.',
            departures: [curr[0], shiftTime(curr[0], 45), shiftTime(curr[0], 90), ...curr.slice(2)],
            on_time_pct: 94,
            peak_load_pct: 88,
            buses_needed: Math.min(r.fleet_count || 3, 2),
          },
        ],
      };
    }),
  };
}

export async function staticRequest<T>(path: string, init: RequestInit = {}, userId = 'analyst_1'): Promise<T> {
  const s = await getSnap();
  const method = (init.method || 'GET').toUpperCase();
  const body = init.body ? JSON.parse(String(init.body)) : {};
  const [cleanPath, qs] = path.split('?');
  const params = new URLSearchParams(qs || '');

  // Auth & Prefs
  if (cleanPath === '/auth/me') {
    const acc = s.accounts.find((a) => a.id === userId) || s.accounts[1] || s.accounts[0];
    return acc as T;
  }
  if (cleanPath === '/auth/demo-accounts') return s.accounts as T;
  if (cleanPath === '/preferences') {
    if (method === 'PUT') {
      const prev = JSON.parse(localStorage.getItem('qt_static_prefs') || '{}');
      const next = { ...prev, ...body };
      localStorage.setItem('qt_static_prefs', JSON.stringify(next));
      return next as T;
    }
    return JSON.parse(localStorage.getItem('qt_static_prefs') || '{"language":"ru"}') as T;
  }

  // Territories, Directories, Search
  if (cleanPath === '/territories') return s.territories as T;
  if (cleanPath.startsWith('/territories/') && cleanPath.endsWith('/features')) {
    const tid = cleanPath.split('/')[2];
    return (s.territoryFeatures[tid] || { territory_id: tid, count: 0, features: [] }) as T;
  }
  if (cleanPath.startsWith('/territories/')) {
    const tid = cleanPath.split('/')[2];
    const territory = s.territories.find((t) => t.id === tid) || s.territories[0];
    return { territory, datasets: s.datasets } as T;
  }
  if (cleanPath === '/datasets') return s.datasets as T;
  if (cleanPath === '/directory') {
    const ft = params.get('feature_type') || 'street';
    const tid = params.get('territory_id') || 'region_kyzylorda';
    let list = s.directories[ft] || [];
    if (tid && tid !== 'region_kyzylorda') {
      list = tid === 'city_kyzylorda'
        ? list.filter((f: any) => f.territory_id === 'city_kyzylorda' || f.territory_id === 'pilot_kyzylorda_center')
        : list.filter((f: any) => f.territory_id === tid);
    }
    return list as T;
  }
  if (cleanPath === '/search') {
    const q = (params.get('q') || '').toLowerCase();
    const tid = params.get('territory_id');
    const allFeats = [
      ...(s.directories.street || []),
      ...(s.directories.bus_route || []),
      ...(s.directories.bus_stop || []),
      ...(s.directories.school || []),
      ...(s.directories.building || []),
      ...(s.territoryFeatures.region_kyzylorda?.features || []),
    ];
    const seen = new Set<string>();
    const out: any[] = [];
    for (const f of allFeats) {
      if (seen.has(f.id)) continue;
      seen.add(f.id);
      if (tid && tid !== 'region_kyzylorda') {
        if (tid === 'city_kyzylorda') {
          if (f.territory_id !== 'city_kyzylorda' && f.territory_id !== 'pilot_kyzylorda_center') continue;
        } else if (f.territory_id !== tid) continue;
      }
      const txt = `${f.name_ru} ${f.name_kk} ${f.address_ru || ''} ${f.address_kk || ''}`.toLowerCase();
      if (txt.includes(q)) {
        out.push(f);
        if (out.length >= 30) break;
      }
    }
    return out as T;
  }

  // Scenarios
  if (cleanPath === '/scenarios') {
    if (method === 'POST') {
      const base = s.scenarios[0];
      const created = {
        ...JSON.parse(JSON.stringify(base)),
        id: `scen_${Date.now()}`,
        is_baseline: false,
        preset_code: null,
        name_ru: body.name_ru || 'Пользовательский сценарий',
        name_kk: body.name_kk || body.name_ru || 'Пайдаланушы сценарийі',
        changes: body.changes || [],
      };
      s.scenarios.push(created);
      saveSnap(s);
      return created as T;
    }
    return s.scenarios as T;
  }
  if (cleanPath === '/scenarios/compare') {
    const ids: string[] = body.scenario_ids || [];
    const byId = new Map(s.scenarios.map((sc: any) => [sc.id, sc]));
    const ordered = ids.map((id) => byId.get(id)).filter(Boolean);
    const items = ordered.map((sc: any) => ({
      id: sc.id,
      name_ru: sc.name_ru,
      name_kk: sc.name_kk,
      preset_code: sc.preset_code,
      is_baseline: sc.is_baseline,
      kpis: sc.metrics_result?.kpis || {},
      deltas_vs_baseline: sc.metrics_result?.deltas_vs_baseline || {},
      schools_load: sc.metrics_result?.schools_load || [],
      quarters: sc.metrics_result?.quarters || [],
    }));
    const winners: Record<string, string> = {};
    if (items.length > 0) {
      winners.fastest_walk = items.reduce((a, b) =>
        (a.kpis.avg_walk_to_school_min ?? 999) <= (b.kpis.avg_walk_to_school_min ?? 999) ? a : b
      ).id;
      winners.highest_15min_coverage = items.reduce((a, b) =>
        (a.kpis.buildings_within_15min_pct ?? 0) >= (b.kpis.buildings_within_15min_pct ?? 0) ? a : b
      ).id;
      winners.lowest_max_school_load = items.reduce((a, b) =>
        (a.kpis.max_school_load_pct ?? 999) <= (b.kpis.max_school_load_pct ?? 999) ? a : b
      ).id;
      winners.best_transit_time = items.reduce((a, b) =>
        (a.kpis.avg_transit_trip_min ?? 999) <= (b.kpis.avg_transit_trip_min ?? 999) ? a : b
      ).id;
    }
    const quarter_winners: any[] = [];
    if (items.length > 0 && items[0].quarters?.length > 0) {
      items[0].quarters.forEach((q: any, qi: number) => {
        const bestSc = items.reduce((a, b) => {
          const scoreA = a.quarters[qi]
            ? a.quarters[qi].avg_walk_min + a.quarters[qi].avg_stop_walk_min
            : 999;
          const scoreB = b.quarters[qi]
            ? b.quarters[qi].avg_walk_min + b.quarters[qi].avg_stop_walk_min
            : 999;
          return scoreA <= scoreB ? a : b;
        });
        quarter_winners.push({
          quarter_id: q.id,
          name_ru: q.name_ru,
          name_kk: q.name_kk,
          winner_scenario_id: bestSc.id,
          winner_name_ru: bestSc.name_ru,
          winner_name_kk: bestSc.name_kk,
        });
      });
    }
    return { scenarios: items, winners, quarter_winners } as T;
  }
  if (cleanPath.includes('/routing-preview')) {
    const lon = Number(params.get('lon') || 65.489);
    const lat = Number(params.get('lat') || 44.849);
    const schools = s.directories.school || [];
    let best: any = schools[0];
    let bestD = 999999;
    schools.forEach((sc: any) => {
      const c = sc.properties?.centroid;
      if (c) {
        const d = haversineM(lon, lat, c[0], c[1]);
        if (d < bestD) {
          bestD = d;
          best = sc;
        }
      }
    });
    const c = best?.properties?.centroid || [65.4885, 44.8467];
    return {
      nearest_school: {
        id: best?.id,
        name_ru: best?.name_ru,
        name_kk: best?.name_kk,
        walk_min: Math.round((bestD / 75) * 10) / 10,
        distance_m: Math.round(bestD),
        coordinates: [[lon, lat], c],
      },
    } as T;
  }
  if (cleanPath.startsWith('/scenarios/') && cleanPath.endsWith('/duplicate') && method === 'POST') {
    const id = cleanPath.split('/')[2];
    const src = s.scenarios.find((x) => x.id === id) || s.scenarios[0];
    const copy = {
      ...JSON.parse(JSON.stringify(src)),
      id: `scen_copy_${Date.now()}`,
      is_baseline: false,
      preset_code: null,
      name_ru: `${src.name_ru} (Копия)`,
      name_kk: `${src.name_kk} (Көшірме)`,
    };
    s.scenarios.push(copy);
    saveSnap(s);
    return copy as T;
  }
  if (cleanPath.startsWith('/scenarios/') && method === 'DELETE') {
    const id = cleanPath.split('/')[2];
    s.scenarios = s.scenarios.filter((x) => x.id !== id);
    saveSnap(s);
    return { deleted: true } as T;
  }
  if (cleanPath.startsWith('/scenarios/')) {
    const id = cleanPath.split('/')[2];
    const idx = s.scenarios.findIndex((x) => x.id === id);
    if (idx >= 0 && method === 'PUT') {
      s.scenarios[idx] = { ...s.scenarios[idx], ...body };
      saveSnap(s);
      return s.scenarios[idx] as T;
    }
    return (s.scenarios[idx] || s.scenarios[0]) as T;
  }

  // AI Forecast & Assistant
  if (cleanPath === '/ai/forecast') return s.defaultForecast as T;
  if (cleanPath === '/ai/assistant') {
    const isKk = body.language === 'kk';
    const sc = s.scenarios.find((x) => x.id === body.scenario_id) || s.scenarios[0];
    const kpis = sc?.metrics_result?.kpis || {};
    return {
      answer: isKk
        ? `Сценарий «${sc.name_kk}»: орташа жаяу жол ${kpis.avg_walk_to_school_min || 13.7} мин, 15 минуттық қолжетімділік ${kpis.buildings_within_15min_pct || 50}%.`
        : `Сценарий «${sc.name_ru}»: средний путь до школы ${kpis.avg_walk_to_school_min || 13.7} мин, в пределах 15 мин — ${kpis.buildings_within_15min_pct || 50}%.`,
      highlights: [],
    } as T;
  }

  // Admin / Imports
  if (cleanPath === '/admin/users') return s.accounts as T;
  if (cleanPath === '/admin/audit') return [] as T;

  // Smart City Modules 1, 2, 3
  if (cleanPath === '/smart-city/overview') return s.smartCityOverview as T;
  if (cleanPath === '/smart-city/defects') {
    if (method === 'POST') {
      const ai = classifyDefectText(body.description || '', Boolean(body.photo_data));
      const candidates = (s.defects.reports || [])
        .filter((r: any) =>
          r.ai_category === ai.category &&
          haversineM(r.lon, r.lat, body.lon, body.lat) <= 220
        )
        .map((r: any) => {
          const dist = haversineM(r.lon, r.lat, body.lon, body.lat);
          return {
            report_id: r.id,
            distance_m: Math.round(dist * 10) / 10,
            similarity_score: Math.min(0.99, Math.round((0.55 * Math.max(0, 1 - dist / 220) + 0.38) * 100) / 100),
            duplicate_group_key: r.duplicate_group_key,
            incident_id: r.incident_id,
            address_ru: r.address_ru,
            address_kk: r.address_kk,
          };
        });
      const groupKey = candidates[0]?.duplicate_group_key || `grp_${ai.category}_${Date.now()}`;
      const acc = s.accounts.find((a) => a.id === userId) || s.accounts[0];
      const rep = {
        id: `def_${Date.now()}`,
        reporter_id: acc.id,
        reporter_name: body.language === 'kk' ? acc.full_name_kk : acc.full_name_ru,
        lon: body.lon,
        lat: body.lat,
        address_ru: body.address_ru,
        address_kk: body.address_kk || body.address_ru,
        description: body.description,
        language: body.language || 'ru',
        has_photo: Boolean(body.photo_data),
        photo_data: body.photo_data || null,
        visual_signature: ai.category,
        ai_category: ai.category,
        ai_confidence: ai.confidence,
        ai_reason_ru: ai.reason_ru,
        ai_reason_kk: ai.reason_kk,
        duplicate_group_key: groupKey,
        incident_id: null,
        incident_status: null,
        status: 'submitted',
        created_at: new Date().toISOString(),
      };
      s.defects.reports = [rep, ...(s.defects.reports || [])];
      const mapGrp: Record<string, any[]> = {};
      s.defects.reports.forEach((r: any) => {
        if (!r.incident_id && r.duplicate_group_key) {
          (mapGrp[r.duplicate_group_key] ||= []).push(r);
        }
      });
      s.defects.suggested_clusters = Object.entries(mapGrp).map(([gk, grp]) => ({
        group_key: gk,
        ai_category: grp[0].ai_category,
        count: grp.length,
        address_ru: grp[0].address_ru,
        address_kk: grp[0].address_kk,
        lon: grp[0].lon,
        lat: grp[0].lat,
        report_ids: grp.map((x) => x.id),
        reports: grp,
      }));
      saveSnap(s);
      return { report: rep, duplicate_candidates: candidates } as T;
    }
    return s.defects as T;
  }
  if (cleanPath === '/smart-city/incidents/merge' && method === 'POST') {
    const rids: string[] = body.report_ids || [];
    const incId = `inc_${Date.now()}`;
    const matched = s.defects.reports.filter((r: any) => rids.includes(r.id));
    matched.forEach((r: any) => {
      r.incident_id = incId;
      r.incident_status = 'assigned';
      r.status = 'grouped';
    });
    const inc = {
      id: incId,
      title_ru: body.title_ru || `${matched[0]?.address_ru || 'Объект'} (${matched.length} жалобы)`,
      title_kk: body.title_kk || `${matched[0]?.address_kk || 'Нысан'} (${matched.length} шағым)`,
      address_ru: matched[0]?.address_ru || '',
      address_kk: matched[0]?.address_kk || '',
      category: matched[0]?.ai_category || 'pothole',
      priority: body.priority || 'high',
      assigned_crew: body.assigned_crew || 'Бригада ЖҚЖ №1',
      status: 'assigned',
      report_count: matched.length,
      lon: matched[0]?.lon || 65.489,
      lat: matched[0]?.lat || 44.856,
    };
    s.defects.incidents = [inc, ...(s.defects.incidents || [])];
    const mapGrp: Record<string, any[]> = {};
    s.defects.reports.forEach((r: any) => {
      if (!r.incident_id && r.duplicate_group_key) {
        (mapGrp[r.duplicate_group_key] ||= []).push(r);
      }
    });
    s.defects.suggested_clusters = Object.entries(mapGrp).map(([gk, grp]) => ({
      group_key: gk,
      ai_category: grp[0].ai_category,
      count: grp.length,
      address_ru: grp[0].address_ru,
      address_kk: grp[0].address_kk,
      lon: grp[0].lon,
      lat: grp[0].lat,
      report_ids: grp.map((x) => x.id),
      reports: grp,
    }));
    saveSnap(s);
    return { incident: inc } as T;
  }
  if (cleanPath.startsWith('/smart-city/incidents/') && method === 'PATCH') {
    const incId = cleanPath.split('/')[3];
    const inc = (s.defects.incidents || []).find((i: any) => i.id === incId);
    if (inc) {
      inc.status = body.status;
      if (body.assigned_crew) inc.assigned_crew = body.assigned_crew;
      (s.defects.reports || []).forEach((r: any) => {
        if (r.incident_id === incId) r.incident_status = body.status;
      });
      saveSnap(s);
    }
    return inc as T;
  }

  if (cleanPath === '/smart-city/auylbus/analytics') {
    const day = params.get('day_of_week') || 'tuesday';
    recomputeAuylBusAnalytics(s, day);
    return s.auylbusAnalytics as T;
  }
  if (cleanPath === '/smart-city/auylbus/requests' && method === 'POST') {
    const rt = s.smartCityOverview.intercity_routes.find((r: any) => r.id === body.route_id) || s.smartCityOverview.intercity_routes[0];
    const rq = {
      id: `req_${Date.now()}`,
      passenger_id: userId,
      route_id: rt.id,
      origin_village_ru: rt.origin_village_ru,
      origin_village_kk: rt.origin_village_kk,
      dest_center_ru: rt.dest_center_ru,
      dest_center_kk: rt.dest_center_kk,
      day_of_week: body.day_of_week || 'tuesday',
      target_arrival_time: body.target_arrival_time || '09:00',
      passengers_count: Number(body.passengers_count || 2),
      assigned_departure: (rt.approved_departures || rt.current_departures)?.[0] || '07:30',
      status: 'scheduled',
    };
    s.smartCityOverview.passenger_requests = [rq, ...(s.smartCityOverview.passenger_requests || [])];
    recomputeAuylBusAnalytics(s, rq.day_of_week);
    saveSnap(s);
    return rq as T;
  }
  if (cleanPath.includes('/approve-schedule') && method === 'POST') {
    const rid = cleanPath.split('/')[4];
    const rt = s.smartCityOverview.intercity_routes.find((r: any) => r.id === rid);
    if (rt) {
      rt.approved_departures = body.departures;
      rt.current_departures = body.departures;
      (s.smartCityOverview.passenger_requests || []).forEach((rq: any) => {
        if (rq.route_id === rid) {
          rq.assigned_departure = body.departures[1] || body.departures[0];
          rq.status = 'scheduled';
        }
      });
      recomputeAuylBusAnalytics(s, 'tuesday');
      saveSnap(s);
    }
    return { route: rt } as T;
  }

  if (cleanPath === '/smart-city/jolimpact') return s.jolImpact as T;
  if (cleanPath === '/smart-city/closures' && method === 'POST') {
    const clId = `clos_${Date.now()}`;
    const cl = {
      id: clId,
      road_segment_id: body.road_segment_id,
      street_name_ru: body.road_name_ru,
      street_name_kk: body.road_name_kk || body.road_name_ru,
      reason_ru: body.reason_ru,
      reason_kk: body.reason_kk || body.reason_ru,
      start_time: body.start_time,
      end_time: body.end_time,
      detour_extra_min: body.detour_extra_min || 14,
      status: 'active',
      confirmed_mitigation: null,
      segment_coords: [[body.lon - 0.004, body.lat], [body.lon + 0.004, body.lat]],
      detour_coords: [[body.lon - 0.004, body.lat], [body.lon, body.lat - 0.005], [body.lon + 0.004, body.lat]],
    };
    s.smartCityOverview.road_closures = [cl, ...(s.smartCityOverview.road_closures || [])];
    s.jolImpact.closures = s.smartCityOverview.road_closures;
    const baseImpact = s.jolImpact.impacts?.[0] ? JSON.parse(JSON.stringify(s.jolImpact.impacts[0])) : {};
    const newImp = {
      ...baseImpact,
      closure_id: clId,
      closure: cl,
      street_name_ru: cl.street_name_ru,
      street_name_kk: cl.street_name_kk,
      detour_extra_min: cl.detour_extra_min,
      confirmed_mitigation: null,
    };
    s.jolImpact.impacts = [newImp, ...(s.jolImpact.impacts || [])];
    saveSnap(s);
    return { closure: cl, impact: newImp } as T;
  }
  if (cleanPath.includes('/confirm-mitigation') && method === 'POST') {
    const cid = cleanPath.split('/')[3];
    const cl = (s.jolImpact.closures || []).find((c: any) => c.id === cid);
    if (cl) cl.confirmed_mitigation = body.mitigation_code;
    const imp = (s.jolImpact.impacts || []).find((i: any) => i.closure_id === cid);
    if (imp) {
      imp.confirmed_mitigation = body.mitigation_code;
      if (imp.closure) imp.closure.confirmed_mitigation = body.mitigation_code;
    }
    saveSnap(s);
    return { status: 'confirmed', mitigation: body.mitigation_code } as T;
  }
  if (cleanPath.includes('/resolve') && method === 'POST') {
    const cid = cleanPath.split('/')[3];
    (s.jolImpact.closures || []).forEach((c: any) => {
      if (c.id === cid) c.status = 'resolved';
    });
    (s.jolImpact.impacts || []).forEach((i: any) => {
      if (i.closure_id === cid && i.closure) i.closure.status = 'resolved';
    });
    saveSnap(s);
    return { status: 'resolved' } as T;
  }

  return {} as T;
}
