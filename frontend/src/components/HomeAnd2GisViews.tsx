import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  Bus,
  Columns,
  Compass,
  Database,
  ExternalLink,
  FileText,
  Globe,
  Hospital,
  Landmark,
  Map as MapIcon,
  MapPin,
  Navigation,
  Route,
  School,
  Search,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  DatasetSource,
  Lang,
  NavSection,
  Role,
  Scenario,
  SpatialFeature,
  Territory,
  ThemeMode,
} from '../types';
import { TRANSLATIONS } from '../i18n/translations';
import { api } from '../api/client';
import {
  ComparisonView,
  DataSourcesAndAdminView,
  RegionOverviewView,
  ReportsView,
  SchoolsAndForecastView,
  TransportView,
} from './Views';

const TWOGIS_BUS_URL = 'https://2gis.kz/kyzylorda/directions/tab/bus';

function getCentroid(f: SpatialFeature): [number, number] | null {
  if (Array.isArray(f.properties?.centroid) && f.properties.centroid.length >= 2) {
    return [Number(f.properties.centroid[0]), Number(f.properties.centroid[1])];
  }
  if (f.geometry?.type === 'Point' && Array.isArray(f.geometry.coordinates)) {
    return [Number(f.geometry.coordinates[0]), Number(f.geometry.coordinates[1])];
  }
  if (f.geometry?.type === 'LineString' && Array.isArray(f.geometry.coordinates) && f.geometry.coordinates.length > 0) {
    const mid = f.geometry.coordinates[Math.floor(f.geometry.coordinates.length / 2)];
    return [Number(mid[0]), Number(mid[1])];
  }
  return null;
}

function haversineKm(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

function minDistToLineKm(pt: [number, number], lineCoords: number[][]): number {
  let best = 999;
  for (const c of lineCoords || []) {
    if (Array.isArray(c) && c.length >= 2) {
      const d = haversineKm(pt, [Number(c[0]), Number(c[1])]);
      if (d < best) best = d;
    }
  }
  return best;
}

// ==================== 1. DEDICATED HOME PAGE ====================
export const HomeView: React.FC<{
  lang: Lang;
  territories: Territory[];
  smartCitySummary: {
    defectsCount: number;
    closuresCount: number;
    intercityCount: number;
    facilitiesCount: number;
  };
  onNavigate: (sec: NavSection) => void;
  onStartFlyover: () => void;
}> = ({ lang, territories, smartCitySummary, onNavigate, onStartFlyover }) => {
  const t = TRANSLATIONS[lang];
  const [counts, setCounts] = useState({ streets: 0, routes: 0, schools: 0, buildings: 0, stops: 0 });

  useEffect(() => {
    Promise.all([
      api.getDirectory('street', 'region_kyzylorda').catch(() => []),
      api.getDirectory('bus_route', 'region_kyzylorda').catch(() => []),
      api.getDirectory('school', 'region_kyzylorda').catch(() => []),
      api.getDirectory('building', 'region_kyzylorda').catch(() => []),
      api.getDirectory('bus_stop', 'region_kyzylorda').catch(() => []),
    ]).then(([st, rt, sc, bld, stp]) => {
      setCounts({
        streets: st.length,
        routes: rt.length,
        schools: sc.length,
        buildings: bld.length,
        stops: stp.length,
      });
    });
  }, []);

  const cards: {
    sec: NavSection;
    title: string;
    desc: string;
    badge: string;
    icon: React.ReactNode;
    accent: string;
  }[] = [
    {
      sec: 'map3d',
      title: lang === 'kk' ? '3D-карта және Сценарийлер' : '3D-карта и Сценарии',
      desc:
        lang === 'kk'
          ? 'Қызылорда облысы, қала және пилоттық аймақтың 3D-егізі, мектеп/аялдама салу сценарийлері және ЖИ-талдау.'
          : 'Интерактивный 3D-двойник области и города: здания, школы, маршруты, сценарии А/Б/В и AI-ассистент.',
      badge: '3D Twin + AI',
      icon: <MapIcon className="w-5 h-5 text-teal-500" />,
      accent: 'border-teal-500/40 hover:border-teal-500',
    },
    {
      sec: 'atlas',
      title: lang === 'kk' ? '2ГИС Көлік, Жолдар және Нысандар' : '2ГИС Транспорт, Дороги и Здания',
      desc:
        lang === 'kk'
          ? '2ГИС автобус бағыттарын құру (А→Б), барлық трассалар мен көшелер, аялдамалар, мектептер және ғимараттар.'
          : 'Маршрутизатор 2ГИС (А→Б, автобус), трассы М-32/А-17, улицы города, остановки, школы, вузы, ЦОНы и больницы.',
      badge: '2GIS Bus Live',
      icon: <Bus className="w-5 h-5 text-sky-500" />,
      accent: 'border-sky-500/40 hover:border-sky-500',
    },
    {
      sec: 'defects',
      title: lang === 'kk' ? 'Модуль 1. Жол мен инфрақұрылым' : 'Модуль 1. Жол мен инфрақұрылым',
      desc:
        lang === 'kk'
          ? 'Тұрғын өтінімдерін қабылдау (фотосыз немесе фотомен), ЖИ-классификация және қайталанатын шағымдарды біріктіру.'
          : 'Приём заявок жителей (с фото и без фото), AI-классификация и объединение дубликатов диспетчером.',
      badge: `${smartCitySummary.defectsCount} ${lang === 'kk' ? 'өтінім' : 'заявок'}`,
      icon: <Wrench className="w-5 h-5 text-orange-500" />,
      accent: 'border-orange-500/40 hover:border-orange-500',
    },
    {
      sec: 'auylbus',
      title: 'Модуль 2. AuylBus AI',
      desc:
        lang === 'kk'
          ? 'Ауыл мен аудан орталығы арасындағы рейстерді нақты сұранысқа және мақсатты уақытқа қарай бейімдеу.'
          : 'Прогноз пассажиропотока село ↔ райцентр, подбор 3 вариантов расписания и подтверждение перевозчиком.',
      badge: `${smartCitySummary.intercityCount} ${lang === 'kk' ? 'бағыт' : 'маршрута'}`,
      icon: <Navigation className="w-5 h-5 text-violet-500" />,
      accent: 'border-violet-500/40 hover:border-violet-500',
    },
    {
      sec: 'jolimpact',
      title: 'Модуль 3. JolImpact',
      desc:
        lang === 'kk'
          ? 'Жол жабудың 5 қадамдық әсері, ауыл автобустарының айналма жолы, ӘМО қолжетімділігі және жөндеу басымдығы.'
          : '5-шаговая оценка перекрытий дорог (связь Модулей 1 и 2), доступность СЗО и сравнение приоритетов ремонта.',
      badge: `${smartCitySummary.closuresCount} ${lang === 'kk' ? 'жабылу' : 'перекр.'}`,
      icon: <ShieldAlert className="w-5 h-5 text-rose-500" />,
      accent: 'border-rose-500/40 hover:border-rose-500',
    },
    {
      sec: 'analytics',
      title: lang === 'kk' ? 'Талдау, Салыстыру және Есептер' : 'Аналитика, Сравнение и Отчёты',
      desc:
        lang === 'kk'
          ? 'Сценарийлерді синхронды 3D-салыстыру, PDF/CSV экспорт және геодеректерді импорттау.'
          : 'Синхронное сравнение сценариев А/Б/В, экспорт официальных отчётов и импорт геоданных.',
      badge: 'A / B / C + PDF',
      icon: <Columns className="w-5 h-5 text-emerald-500" />,
      accent: 'border-emerald-500/40 hover:border-emerald-500',
    },
  ];

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Hero Banner */}
      <div className="qt-card border-2 border-teal-500/35 rounded-3xl p-6 md:p-8 shadow-lg bg-gradient-to-br from-teal-500/10 via-transparent to-sky-500/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="px-3 py-1 rounded-full bg-teal-500/15 border border-teal-500/40 text-teal-700 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            {t.introTagline}
          </span>
          <span className="px-3 py-1 rounded-full qt-card-soft border text-xs font-semibold text-teal-700">
            {t.authorsLabel}
          </span>
        </div>

        <h1 className="text-2xl md:text-3xl font-extrabold leading-tight max-w-5xl">
          {t.fullTitle}
        </h1>
        <p className="text-sm qt-soft max-w-4xl">{t.introSub}</p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            onClick={() => onNavigate('map3d')}
            className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-sm shadow-md transition flex items-center gap-2"
          >
            <MapIcon className="w-4 h-4" />
            {t.open3DMap}
          </button>

          <button
            onClick={onStartFlyover}
            className="px-4 py-2.5 rounded-xl qt-card border border-teal-500/40 hover:border-teal-500 font-semibold text-sm transition flex items-center gap-2"
          >
            <Compass className="w-4 h-4 text-teal-600" />
            {lang === 'kk' ? '3D-ұшу (Шолу)' : '3D-облёт города'}
          </button>

          <button
            onClick={() => onNavigate('atlas')}
            className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm shadow-md transition flex items-center gap-2"
          >
            <Bus className="w-4 h-4" />
            {lang === 'kk' ? '2ГИС Көлік және Нысандар' : '2ГИС Маршруты и Объекты'}
          </button>

          <a
            href={TWOGIS_BUS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 rounded-xl qt-card-soft border hover:border-emerald-500 font-semibold text-sm transition flex items-center gap-2"
          >
            <ExternalLink className="w-4 h-4 text-emerald-600" />
            {lang === 'kk' ? '2ГИС Автобус (2gis.kz)' : 'Открыть 2ГИС Автобусы'}
          </a>
        </div>
      </div>

      {/* Live Regional Inventory KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="qt-card border rounded-2xl p-4">
          <div className="text-[11px] qt-muted">
            {lang === 'kk' ? 'Аймақтар мен аудандар' : 'Территории области'}
          </div>
          <div className="text-2xl font-extrabold text-teal-600 mt-1">{territories.length || 10}</div>
          <div className="text-[11px] qt-soft mt-0.5">
            {lang === 'kk' ? 'Облыс + Қала + 7 аудан + Пилот' : 'Область + г. Кызылорда + 7 районов'}
          </div>
        </div>
        <div className="qt-card border rounded-2xl p-4">
          <div className="text-[11px] qt-muted">
            {lang === 'kk' ? 'Жолдар мен көшелер' : 'Дороги и улицы'}
          </div>
          <div className="text-2xl font-extrabold text-sky-600 mt-1">{counts.streets}</div>
          <div className="text-[11px] qt-soft mt-0.5">M-32, A-17, қала көшелері</div>
        </div>
        <div className="qt-card border rounded-2xl p-4">
          <div className="text-[11px] qt-muted">
            {lang === 'kk' ? 'Автобус және аялдама (2ГИС)' : 'Автобусы и остановки (2ГИС)'}
          </div>
          <div className="text-2xl font-extrabold text-violet-600 mt-1">
            {counts.routes + smartCitySummary.intercityCount} / {counts.stops}
          </div>
          <div className="text-[11px] qt-soft mt-0.5">
            {lang === 'kk' ? 'қалалық + AuylBus + аялдама' : 'городских + AuylBus + остановок'}
          </div>
        </div>
        <div className="qt-card border rounded-2xl p-4">
          <div className="text-[11px] qt-muted">
            {lang === 'kk' ? 'Мектептер мен ғимараттар' : 'Школы и здания'}
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">
            {counts.schools} / {counts.buildings}
          </div>
          <div className="text-[11px] qt-soft mt-0.5">
            {lang === 'kk' ? 'мектептер, ЖОО, ХҚКО, аурухана' : 'школы, ВУЗ, больницы, ЦОНы'}
          </div>
        </div>
        <div className="qt-card border rounded-2xl p-4 col-span-2 md:col-span-1">
          <div className="text-[11px] qt-muted">Smart City</div>
          <div className="text-2xl font-extrabold text-amber-600 mt-1">
            {smartCitySummary.facilitiesCount} ӘМО
          </div>
          <div className="text-[11px] qt-soft mt-0.5">
            {smartCitySummary.closuresCount} {lang === 'kk' ? 'белсенді жабылу' : 'акт. перекрытий'}
          </div>
        </div>
      </div>

      {/* 6 Unified Platform Section Launchers */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((c) => (
          <button
            key={c.sec}
            onClick={() => onNavigate(c.sec)}
            className={`text-left qt-card border-2 ${c.accent} rounded-2xl p-5 space-y-2.5 shadow-sm transition group`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="w-10 h-10 rounded-xl qt-card-soft border flex items-center justify-center">
                {c.icon}
              </div>
              <span className="px-2.5 py-0.5 rounded-full qt-card-soft border text-[11px] font-bold">
                {c.badge}
              </span>
            </div>
            <h3 className="text-base font-bold group-hover:text-teal-600 transition">{c.title}</h3>
            <p className="text-xs qt-soft leading-relaxed">{c.desc}</p>
          </button>
        ))}
      </div>
    </div>
  );
};

// ==================== 2. UNIFIED 2GIS ATLAS, TRANSIT, ROADS, SCHOOLS & BUILDINGS ====================
export const AtlasAnd2GisView: React.FC<{
  lang: Lang;
  territoryId: string;
  territories: Territory[];
  scenario: Scenario | null;
  onSelectTerritoryOnMap: (id: string) => void;
  onFlyTo: (lon: number, lat: number, zoom?: number) => void;
}> = ({ lang, territoryId, territories, scenario, onSelectTerritoryOnMap, onFlyTo }) => {
  const [subTab, setSubTab] = useState<'directions' | 'roads' | 'buildings' | 'region'>('directions');
  const [allRoutes, setAllRoutes] = useState<SpatialFeature[]>([]);
  const [allStreets, setAllStreets] = useState<SpatialFeature[]>([]);
  const [allSchools, setAllSchools] = useState<SpatialFeature[]>([]);
  const [allBuildings, setAllBuildings] = useState<SpatialFeature[]>([]);
  const [allStops, setAllStops] = useState<SpatialFeature[]>([]);
  const [auylRoutes, setAuylRoutes] = useState<any[]>([]);

  // 2GIS A -> B Directions State
  const [fromId, setFromId] = useState('cstop_vokzal');
  const [toId, setToId] = useState('cbld_korkyt_uni');

  // Filters for roads and buildings
  const [roadFilter, setRoadFilter] = useState('');
  const [roadTerrFilter, setRoadTerrFilter] = useState('all');
  const [bldCatFilter, setBldCatFilter] = useState<'all' | 'school' | 'hospital' | 'university' | 'tson' | 'station' | 'residential'>('all');
  const [bldSearch, setBldSearch] = useState('');

  useEffect(() => {
    Promise.all([
      api.getDirectory('bus_route', 'region_kyzylorda').catch(() => []),
      api.getDirectory('street', 'region_kyzylorda').catch(() => []),
      api.getDirectory('school', 'region_kyzylorda').catch(() => []),
      api.getDirectory('building', 'region_kyzylorda').catch(() => []),
      api.getDirectory('bus_stop', 'region_kyzylorda').catch(() => []),
      api.getSmartCityOverview().catch(() => ({ intercity_routes: [] })),
    ]).then(([rt, st, sc, bld, stp, ov]) => {
      setAllRoutes(rt);
      setAllStreets(st);
      setAllSchools(sc);
      setAllBuildings(bld);
      setAllStops(stp);
      setAuylRoutes(ov?.intercity_routes || []);
    });
  }, []);

  // Combined selectable POIs for 2GIS A -> B Route Planner
  const poiOptions = useMemo(() => {
    const combined = [...allStops, ...allSchools, ...allBuildings];
    return combined
      .filter((f) => getCentroid(f) !== null)
      .sort((a, b) => (lang === 'kk' ? a.name_kk : a.name_ru).localeCompare(lang === 'kk' ? b.name_kk : b.name_ru));
  }, [allStops, allSchools, allBuildings, lang]);

  const fromPoi = poiOptions.find((p) => p.id === fromId) || poiOptions[0] || null;
  const toPoi = poiOptions.find((p) => p.id === toId) || poiOptions[1] || null;

  const twoGisDeepLink = useMemo(() => {
    const cA = fromPoi ? getCentroid(fromPoi) : null;
    const cB = toPoi ? getCentroid(toPoi) : null;
    if (cA && cB) {
      return `https://2gis.kz/kyzylorda/directions/tab/bus/points/${cA[0].toFixed(5)}%2C${cA[1].toFixed(5)}%7C${cB[0].toFixed(5)}%2C${cB[1].toFixed(5)}`;
    }
    return TWOGIS_BUS_URL;
  }, [fromPoi, toPoi]);

  const matchedRoutes = useMemo(() => {
    const cA = fromPoi ? getCentroid(fromPoi) : null;
    const cB = toPoi ? getCentroid(toPoi) : null;
    if (!cA || !cB || fromPoi?.id === toPoi?.id) return [];
    const directDist = haversineKm(cA, cB);

    return allRoutes
      .map((r) => {
        const fwd = r.properties?.directions?.forward?.coordinates || r.geometry?.coordinates || [];
        const dA = minDistToLineKm(cA, fwd);
        const dB = minDistToLineKm(cB, fwd);
        const score = dA + dB;
        const speedKmh = Number(r.properties?.speed_kmh || 22);
        const estBusMin = Math.max(4, Math.round((directDist * 1.25 / speedKmh) * 60 + Number(r.properties?.headway_min || 10) * 0.4));
        return { route: r, dA, dB, score, estBusMin };
      })
      .filter((item) => item.dA <= 1.5 && item.dB <= 1.5)
      .sort((a, b) => a.score - b.score)
      .slice(0, 4);
  }, [fromPoi, toPoi, allRoutes]);

  // Combined schools + civic + residential catalog
  const catalogObjects = useMemo(() => {
    const allItems = [...allSchools, ...allBuildings];
    return allItems.filter((item) => {
      const cat = item.feature_type === 'school' ? 'school' : item.properties?.category || 'residential';
      if (bldCatFilter !== 'all') {
        if (bldCatFilter === 'hospital' && cat !== 'hospital') return false;
        if (bldCatFilter === 'university' && cat !== 'university' && cat !== 'culture') return false;
        if (bldCatFilter === 'tson' && cat !== 'tson' && cat !== 'government') return false;
        if (bldCatFilter === 'station' && cat !== 'station' && cat !== 'mall') return false;
        if (bldCatFilter === 'school' && cat !== 'school') return false;
        if (bldCatFilter === 'residential' && cat !== 'residential') return false;
      }
      if (bldSearch.trim()) {
        const q = bldSearch.toLowerCase();
        const hay = `${item.name_ru} ${item.name_kk} ${item.address_ru || ''} ${item.address_kk || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allSchools, allBuildings, bldCatFilter, bldSearch]);

  const filteredRoads = useMemo(() => {
    return allStreets.filter((s) => {
      if (roadTerrFilter !== 'all' && s.territory_id !== roadTerrFilter) return false;
      if (roadFilter.trim()) {
        const q = roadFilter.toLowerCase();
        if (!`${s.name_ru} ${s.name_kk}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [allStreets, roadTerrFilter, roadFilter]);

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-5">
      {/* Header + Integrated 2GIS Directions Bar */}
      <div className="qt-card border-2 border-emerald-500/35 rounded-2xl p-4 md:p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Bus className="w-5 h-5 text-emerald-600" />
              {lang === 'kk'
                ? '2ГИС Кызылорда — Көлік, Жолдар, Аялдамалар, Мектептер және Ғимараттар'
                : '2ГИС Кызылорда — Маршруты автобусов, Дороги, Остановки, Школы и Здания'}
            </h2>
            <p className="text-xs qt-muted mt-0.5">
              {lang === 'kk'
                ? '2gis.kz/kyzylorda/directions/tab/bus сілтемесімен тікелей бағыт құру және облыстың барлық инфрақұрылымы.'
                : 'Прямая интеграция направлений 2gis.kz/kyzylorda/directions/tab/bus и полный каталог объектов города и области.'}
            </p>
          </div>
          <a
            href={twoGisDeepLink}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow flex items-center gap-2"
          >
            <ExternalLink className="w-4 h-4" />
            {lang === 'kk' ? '2ГИС Бағытты ашу (2gis.kz)' : 'Построить в 2ГИС (Автобусы)'}
          </a>
        </div>

        {/* Interactive A -> B Transit Finder */}
        <div className="grid grid-cols-1 md:grid-cols-11 gap-2 items-center text-xs">
          <div className="md:col-span-5">
            <label className="text-[10px] qt-muted block mb-1">
              {lang === 'kk' ? 'А нүктесі (Қайдан)' : 'Точка А (Откуда)'}
            </label>
            <select
              value={fromId}
              onChange={(e) => setFromId(e.target.value)}
              className="w-full qt-input border rounded-xl px-3 py-2 font-medium"
            >
              {poiOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {lang === 'kk' ? p.name_kk : p.name_ru}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1 flex justify-center pt-3">
            <button
              type="button"
              onClick={() => {
                setFromId(toId);
                setToId(fromId);
              }}
              className="p-2 rounded-xl qt-card-soft border hover:border-teal-500"
              title={lang === 'kk' ? 'Орын ауыстыру' : 'Поменять местами'}
            >
              <ArrowLeftRight className="w-4 h-4 text-teal-600" />
            </button>
          </div>

          <div className="md:col-span-5">
            <label className="text-[10px] qt-muted block mb-1">
              {lang === 'kk' ? 'Б нүктесі (Қайда)' : 'Точка Б (Куда)'}
            </label>
            <select
              value={toId}
              onChange={(e) => setToId(e.target.value)}
              className="w-full qt-input border rounded-xl px-3 py-2 font-medium"
            >
              {poiOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {lang === 'kk' ? p.name_kk : p.name_ru}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Matched Routes Result */}
        <div className="qt-card-soft border rounded-xl p-3 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold flex items-center gap-1.5">
              <Route className="w-4 h-4 text-teal-600" />
              {lang === 'kk'
                ? 'Таңдалған нүктелер арасындағы автобус бағыттары:'
                : 'Подходящие автобусные маршруты (по сети 2ГИС Кызылорда):'}
            </span>
            <a
              href={twoGisDeepLink}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] text-emerald-700 font-semibold hover:underline flex items-center gap-1"
            >
              2gis.kz/kyzylorda/directions/tab/bus <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          {matchedRoutes.length === 0 ? (
            <div className="text-[11px] qt-muted">
              {lang === 'kk'
                ? 'Тікелей жақын бағыт табылмады — ауысып отыру немесе дәл бағыт үшін «2ГИС Бағытты ашу» батырмасын басыңыз.'
                : 'Прямой маршрут не охватывает обе точки в радиусе 1.5 км — откройте пересадочный расчёт прямо в 2ГИС по кнопке выше.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
              {matchedRoutes.map(({ route: r, estBusMin }) => {
                const cen = getCentroid(r);
                return (
                  <div key={r.id} className="qt-card border rounded-xl p-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold flex items-center gap-1.5">
                        <span
                          className="w-6 h-6 rounded-md text-white text-[11px] flex items-center justify-center font-extrabold"
                          style={{ backgroundColor: r.properties?.color || '#14B8A6' }}
                        >
                          {r.properties?.route_number}
                        </span>
                        <span>~{estBusMin} мин</span>
                      </div>
                      <div className="text-[10px] qt-muted truncate max-w-[170px] mt-0.5">
                        {lang === 'kk' ? r.name_kk : r.name_ru}
                      </div>
                    </div>
                    {cen && (
                      <button
                        onClick={() => onFlyTo(cen[0], cen[1], 14.2)}
                        className="px-2 py-1 rounded-lg bg-teal-600 text-white text-[10px] font-bold shrink-0"
                      >
                        3D
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Internal Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5 qt-card-soft p-1.5 rounded-2xl border text-xs">
        {[
          { id: 'directions', label: lang === 'kk' ? `Автобустар мен аялдамалар (${allRoutes.length}/${allStops.length})` : `Автобусы и остановки (${allRoutes.length}/${allStops.length})`, icon: <Bus className="w-3.5 h-3.5" /> },
          { id: 'buildings', label: lang === 'kk' ? `Мектептер мен ғимараттар (${allSchools.length + allBuildings.length})` : `Школы и здания (${allSchools.length + allBuildings.length})`, icon: <Building2 className="w-3.5 h-3.5" /> },
          { id: 'roads', label: lang === 'kk' ? `Жолдар мен трассалар (${allStreets.length})` : `Дороги и улицы (${allStreets.length})`, icon: <Route className="w-3.5 h-3.5" /> },
          { id: 'region', label: lang === 'kk' ? `Облыс және аудандар (${territories.length})` : `Область и районы (${territories.length})`, icon: <Globe className="w-3.5 h-3.5" /> },
        ].map((tb) => (
          <button
            key={tb.id}
            onClick={() => setSubTab(tb.id as any)}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-1.5 transition ${
              subTab === tb.id ? 'bg-teal-600 text-white shadow' : 'qt-soft hover:bg-teal-500/10'
            }`}
          >
            {tb.icon}
            <span>{tb.label}</span>
          </button>
        ))}
      </div>

      {/* Sub-Tab 1: Full City Bus Routes & Rural AuylBus Routes (Арал — Жаңақорған) */}
      {subTab === 'directions' && (
        <div className="space-y-6">
          {auylRoutes.length > 0 && (
            <div className="qt-card border rounded-2xl p-4 space-y-3">
              <h3 className="text-base font-bold flex items-center gap-2">
                <Navigation className="w-5 h-5 text-violet-600" />
                {lang === 'kk'
                  ? `Ауыл автобустары (Арал — Жаңақорған, ${auylRoutes.length} бағыт)`
                  : `Сельские и межрайонные маршруты AuylBus (Арал — Жанакорган, ${auylRoutes.length})`}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {auylRoutes.map((ar: any) => {
                  const pt = Array.isArray(ar.route_coords) && ar.route_coords.length > 0 ? ar.route_coords[0] : null;
                  return (
                    <div key={ar.id} className="qt-card-soft border rounded-xl p-3 flex flex-col justify-between gap-2">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2 py-0.5 rounded bg-violet-600 text-white font-bold text-[11px]">
                            {ar.route_code}
                          </span>
                          <span className="text-[11px] qt-muted">
                            {ar.base_duration_min} мин · {ar.bus_capacity} {lang === 'kk' ? 'орын' : 'мест'}
                          </span>
                        </div>
                        <div className="font-bold mt-1.5">
                          {lang === 'kk' ? ar.origin_village_kk : ar.origin_village_ru} →{' '}
                          {lang === 'kk' ? ar.dest_center_kk : ar.dest_center_ru}
                        </div>
                        <div className="text-[11px] qt-muted mt-1">
                          {(lang === 'kk' ? ar.stop_names_kk : ar.stop_names_ru)?.join(' → ')}
                        </div>
                      </div>
                      {pt && (
                        <button
                          onClick={() => onFlyTo(pt[0], pt[1], ar.district_id === 'city_kyzylorda' ? 13.5 : 10.5)}
                          className="w-full py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-semibold flex items-center justify-center gap-1"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          {lang === 'kk' ? '3D-картада көрсету' : 'Показать на 3D-карте'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <TransportView lang={lang} territories={territories} scenario={scenario} onFlyTo={onFlyTo} />
        </div>
      )}

      {/* Sub-Tab 2: Schools, Hospitals, Universities, ЦОНы, Stations & Buildings */}
      {subTab === 'buildings' && (
        <div className="space-y-6">
          <div className="qt-card border rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold flex items-center gap-2">
                <Landmark className="w-5 h-5 text-teal-600" />
                {lang === 'kk'
                  ? 'Қызылорда облысының мектептері мен негізгі ғимараттары'
                  : 'Реестр школ, больниц, вузов, ЦОНов и зданий Кызылординской области'}
              </h3>
              <div className="relative">
                <Search className="w-3.5 h-3.5 qt-muted absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={bldSearch}
                  onChange={(e) => setBldSearch(e.target.value)}
                  placeholder={lang === 'kk' ? 'Атауы бойынша іздеу...' : 'Поиск по названию или адресу...'}
                  className="qt-input border rounded-xl pl-8 pr-3 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 text-xs">
              {[
                { id: 'all', ru: 'Все объекты', kk: 'Барлығы' },
                { id: 'school', ru: 'Школы и лицеи', kk: 'Мектептер' },
                { id: 'hospital', ru: 'Больницы и поликлиники', kk: 'Ауруханалар' },
                { id: 'university', ru: 'ВУЗы и культура', kk: 'ЖОО және мәдениет' },
                { id: 'tson', ru: 'ЦОНы и акиматы', kk: 'ХҚКО және әкімдік' },
                { id: 'station', ru: 'Вокзалы, аэропорт, ТРЦ', kk: 'Вокзал, әуежай, СОО' },
                { id: 'residential', ru: 'Жилые комплексы (ЖК)', kk: 'Тұрғын үйлер' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setBldCatFilter(cat.id as any)}
                  className={`px-3 py-1 rounded-full font-semibold border transition ${
                    bldCatFilter === cat.id
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'qt-card-soft hover:border-teal-500'
                  }`}
                >
                  {lang === 'kk' ? cat.kk : cat.ru}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {catalogObjects.map((obj) => {
                const cen = getCentroid(obj);
                const cat = obj.feature_type === 'school' ? 'school' : obj.properties?.category || 'residential';
                return (
                  <div key={obj.id} className="qt-card-soft border rounded-xl p-3 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-sm">
                          {lang === 'kk' ? obj.name_kk : obj.name_ru}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-teal-500/15 text-teal-800 text-[10px] font-bold shrink-0">
                          {cat === 'school' ? (
                            <School className="w-3 h-3 inline mr-0.5" />
                          ) : cat === 'hospital' ? (
                            <Hospital className="w-3 h-3 inline mr-0.5" />
                          ) : (
                            <Building2 className="w-3 h-3 inline mr-0.5" />
                          )}
                          {cat}
                        </span>
                      </div>
                      <div className="text-[11px] qt-muted mt-1">
                        {lang === 'kk' ? obj.address_kk : obj.address_ru}
                      </div>
                      <div className="flex flex-wrap gap-2 mt-1.5 text-[11px] qt-soft">
                        {obj.properties?.floors && <span>{obj.properties.floors} эт.</span>}
                        {obj.properties?.height && <span>{obj.properties.height} м</span>}
                        {obj.properties?.load_pct && (
                          <span className={obj.properties.load_pct > 100 ? 'text-rose-600 font-bold' : 'text-emerald-700 font-bold'}>
                            {obj.properties.load_pct}% загрузка
                          </span>
                        )}
                      </div>
                    </div>
                    {cen && (
                      <button
                        onClick={() => onFlyTo(cen[0], cen[1], obj.territory_id === 'city_kyzylorda' || obj.territory_id === 'pilot_kyzylorda_center' ? 15.8 : 13.5)}
                        className="w-full py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center justify-center gap-1"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        {lang === 'kk' ? '3D-картада көрсету' : 'Показать на 3D-карте'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <SchoolsAndForecastView
            lang={lang}
            territoryId={territoryId}
            territories={territories}
            scenario={scenario}
            onFlyTo={onFlyTo}
          />
        </div>
      )}

      {/* Sub-Tab 3: Regional Highways & City Streets Directory */}
      {subTab === 'roads' && (
        <div className="qt-card border rounded-2xl p-4 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-bold flex items-center gap-2">
              <Route className="w-5 h-5 text-sky-600" />
              {lang === 'kk'
                ? 'Қызылорда облысының тас жолдары мен қала көшелері'
                : 'Реестр автотрасс области (М-32, А-17) и улиц Кызылорды'}
            </h3>
            <div className="flex flex-wrap gap-2">
              <select
                value={roadTerrFilter}
                onChange={(e) => setRoadTerrFilter(e.target.value)}
                className="qt-input border rounded-xl px-2.5 py-1.5"
              >
                <option value="all">{lang === 'kk' ? 'Барлық аумақтар' : 'Вся область и город'}</option>
                {territories.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {lang === 'kk' ? tr.name_kk : tr.name_ru}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={roadFilter}
                onChange={(e) => setRoadFilter(e.target.value)}
                placeholder={lang === 'kk' ? 'Көше атауы...' : 'Поиск улицы / трассы...'}
                className="qt-input border rounded-xl px-3 py-1.5"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredRoads.map((st) => {
              const cen = getCentroid(st);
              return (
                <div key={st.id} className="qt-card-soft border rounded-xl p-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold">{lang === 'kk' ? st.name_kk : st.name_ru}</div>
                    <div className="text-[11px] qt-muted mt-0.5">
                      {st.properties?.road_class || 'street'} · {st.properties?.length_km || '—'} км · {st.properties?.lanes || 2}{' '}
                      {lang === 'kk' ? 'жолақ' : 'пол.'}
                    </div>
                  </div>
                  {cen && (
                    <button
                      onClick={() => onFlyTo(cen[0], cen[1], st.territory_id === 'region_kyzylorda' ? 9.2 : 14.8)}
                      className="px-2.5 py-1.5 rounded-lg bg-sky-600 text-white font-semibold shrink-0"
                    >
                      3D
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-Tab 4: Region & 7 Districts Overview */}
      {subTab === 'region' && (
        <RegionOverviewView lang={lang} territories={territories} onSelectTerritoryOnMap={onSelectTerritoryOnMap} />
      )}
    </div>
  );
};

// ==================== 3. UNIFIED ANALYTICS HUB (COMPARISON + REPORTS + SOURCES) ====================
export const AnalyticsHubView: React.FC<{
  lang: Lang;
  theme: ThemeMode;
  role: Role;
  scenarios: Scenario[];
  activeScenario: Scenario | null;
  datasets: DatasetSource[];
  territories: Territory[];
  mapSnapshotUrl: string | null;
  is3D: boolean;
  lowDetailMode: boolean;
  reducedMotion: boolean;
  onCaptureSnapshot: () => void;
  onRefreshData: () => void;
}> = ({
  lang,
  theme,
  role,
  scenarios,
  activeScenario,
  datasets,
  territories,
  mapSnapshotUrl,
  is3D,
  lowDetailMode,
  reducedMotion,
  onCaptureSnapshot,
  onRefreshData,
}) => {
  const [tab, setTab] = useState<'comparison' | 'reports' | 'sources'>('comparison');

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-4">
      <div className="flex flex-wrap gap-1.5 qt-card-soft p-1.5 rounded-2xl border text-xs">
        <button
          onClick={() => setTab('comparison')}
          className={`px-4 py-2 rounded-xl font-bold flex items-center gap-1.5 ${
            tab === 'comparison' ? 'bg-teal-600 text-white shadow' : 'qt-soft'
          }`}
        >
          <Columns className="w-3.5 h-3.5" />
          {lang === 'kk' ? 'Сценарийлерді салыстыру (A/B/C)' : 'Сравнение сценариев (А/Б/В)'}
        </button>
        <button
          onClick={() => setTab('reports')}
          className={`px-4 py-2 rounded-xl font-bold flex items-center gap-1.5 ${
            tab === 'reports' ? 'bg-teal-600 text-white shadow' : 'qt-soft'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          {lang === 'kk' ? 'Есептер (PDF/CSV)' : 'Официальные отчёты (PDF/CSV)'}
        </button>
        <button
          onClick={() => setTab('sources')}
          className={`px-4 py-2 rounded-xl font-bold flex items-center gap-1.5 ${
            tab === 'sources' ? 'bg-teal-600 text-white shadow' : 'qt-soft'
          }`}
        >
          <Database className="w-3.5 h-3.5" />
          {lang === 'kk' ? 'Дереккөздер және импорт' : 'Источники данных и импорт'}
        </button>
      </div>

      {tab === 'comparison' && (
        <ComparisonView
          lang={lang}
          theme={theme}
          scenarios={scenarios}
          is3D={is3D}
          lowDetailMode={lowDetailMode}
          reducedMotion={reducedMotion}
        />
      )}

      {tab === 'reports' && (
        <ReportsView
          lang={lang}
          scenario={activeScenario}
          datasets={datasets}
          mapSnapshotUrl={mapSnapshotUrl}
          onCaptureSnapshot={onCaptureSnapshot}
        />
      )}

      {tab === 'sources' && (
        <DataSourcesAndAdminView
          lang={lang}
          role={role}
          datasets={datasets}
          territories={territories}
          onRefreshData={onRefreshData}
        />
      )}
    </div>
  );
};
