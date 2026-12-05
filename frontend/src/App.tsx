import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Map as MapIcon,
  Home,
  Bus,
  Sliders,
  BarChart3,
  Search,
  Layers,
  Box,
  Square,
  Play,
  Pause,
  EyeOff,
  WifiOff,
  Wifi,
  ChevronUp,
  ChevronDown,
  Sparkles,
  Info,
  Sun,
  Moon,
  ArrowLeftRight,
  ArrowLeft,
  ArrowRight,
  Wrench,
  AlertTriangle,
  Navigation,
} from 'lucide-react';
import {
  DatasetSource,
  Lang,
  LayerState,
  NavSection,
  Role,
  RouteDirection,
  Scenario,
  ScenarioChange,
  SpatialFeature,
  Territory,
  ThemeMode,
  UserAccount,
} from './types';
import { TRANSLATIONS } from './i18n/translations';
import { api, setApiUserId } from './api/client';
import { MapTwin } from './components/MapTwin';
import { ObjectDetailCard } from './components/ObjectDetailCard';
import { ScenarioEditorPanel } from './components/ScenarioEditorPanel';
import { AiAssistantWidget } from './components/AiAssistantWidget';
import { AnimatedNumber } from './components/AnimatedNumber';
import {
  AnalyticsHubView,
  AtlasAnd2GisView,
  HomeView,
} from './components/HomeAnd2GisViews';
import {
  AuylBusModuleView,
  DefectsModuleView,
  JolImpactModuleView,
} from './components/SmartCityModules';

const DEFAULT_LAYERS: LayerState = {
  boundaries: true,
  buildings: true,
  schools: true,
  streets: true,
  transit: true,
  isochrones: true,
  school_overload: true,
  scenario_changes: true,
};

function formatClock(minutesSinceMidnight: number): string {
  const m = Math.floor(minutesSinceMidnight) % (24 * 60);
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

const VALID_SECTIONS: NavSection[] = [
  'home',
  'map3d',
  'atlas',
  'defects',
  'auylbus',
  'jolimpact',
  'analytics',
];

function getSectionFromHash(): NavSection {
  if (typeof window === 'undefined') return 'home';
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as NavSection;
  return VALID_SECTIONS.includes(raw) ? raw : 'home';
}

export function App() {
  const [lang, setLang] = useState<Lang>('ru');
  const [section, setSection] = useState<NavSection>(() => getSectionFromHash());
  const [navHistory, setNavHistory] = useState<NavSection[]>(() => [getSectionFromHash()]);
  const [navIndex, setNavIndex] = useState(0);
  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);

  const [territories, setTerritories] = useState<Territory[]>([]);
  const [activeTerritoryId, setActiveTerritoryId] = useState('pilot_kyzylorda_center');
  const [features, setFeatures] = useState<SpatialFeature[]>([]);
  const [datasets, setDatasets] = useState<DatasetSource[]>([]);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [activeScenarioId, setActiveScenarioId] = useState('scen_baseline');

  const [layers, setLayers] = useState<LayerState>(DEFAULT_LAYERS);
  const [is3D, setIs3D] = useState(true);
  const [theme, setTheme] = useState<ThemeMode>('daylight');
  const [routeDirection, setRouteDirection] = useState<RouteDirection>('both');
  const [cityOverlayFeatures, setCityOverlayFeatures] = useState<SpatialFeature[]>([]);
  const [lowDetailMode, setLowDetailMode] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [useOnlineBasemap, setUseOnlineBasemap] = useState(true);
  const [leftPanelOpen, setLeftPanelOpen] = useState(true);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [showMapHud, setShowMapHud] = useState(true);

  const [introActive, setIntroActive] = useState(false);
  const [selectedFeature, setSelectedFeature] = useState<SpatialFeature | null>(null);
  const [routingPreview, setRoutingPreview] = useState<any | null>(null);
  const [activePathCoords, setActivePathCoords] = useState<number[][] | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SpatialFeature[]>([]);

  const [pickCoordinateMode, setPickCoordinateMode] = useState(false);
  const [pickedCoord, setPickedCoord] = useState<{ lon: number; lat: number } | null>(null);
  const [returnSectionAfterPick, setReturnSectionAfterPick] = useState<NavSection | null>(null);
  const [jolImpactRoadHint, setJolImpactRoadHint] = useState<{
    address: string;
    lon: number;
    lat: number;
    ts: number;
  } | null>(null);
  const [smartCityOverlay, setSmartCityOverlay] = useState<{
    defects: any[];
    facilities: any[];
    closures: any[];
    intercityRoutes: any[];
  }>({ defects: [], facilities: [], closures: [], intercityRoutes: [] });
  const [rightTab, setRightTab] = useState<'scenario' | 'ai'>('scenario');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Timeline playback (07:30 = 450 min)
  const [timelineMin, setTimelineMin] = useState(465);
  const [timelinePlaying, setTimelinePlaying] = useState(true);

  const [flyToTarget, setFlyToTarget] = useState<{
    lon: number;
    lat: number;
    zoom?: number;
    ts: number;
  } | null>(null);

  const captureFnRef = useRef<(() => string | null) | null>(null);
  const [mapSnapshotUrl, setMapSnapshotUrl] = useState<string | null>(null);

  const t = TRANSLATIONS[lang];
  const role: Role = currentUser?.role || 'analyst';
  const activeTerritory = territories.find((x) => x.id === activeTerritoryId) || null;
  const activeScenario = scenarios.find((s) => s.id === activeScenarioId) || scenarios[0] || null;

  // Initial load & preference restoration
  const loadInitial = useCallback(async () => {
    try {
      const [accs, me, prefs, terrs, dsets] = await Promise.all([
        api.getDemoAccounts(),
        api.getMe(),
        api.getPreferences(),
        api.getTerritories(),
        api.getDatasets(),
      ]);
      setAccounts(accs);
      setCurrentUser(me);
      setTerritories(terrs);
      setDatasets(dsets);

      if (prefs.language === 'kk' || prefs.language === 'ru') setLang(prefs.language);
      if (typeof prefs.low_detail_mode === 'boolean') setLowDetailMode(prefs.low_detail_mode);
      if (typeof prefs.reduced_motion === 'boolean') setReducedMotion(prefs.reduced_motion);
      if (prefs.active_territory_id) setActiveTerritoryId(prefs.active_territory_id);
      if (prefs.active_scenario_id) setActiveScenarioId(prefs.active_scenario_id);
    } catch (e) {
      console.error('Bootstrap error:', e);
    }
  }, []);

  const refreshSmartCity = useCallback(async () => {
    try {
      const [overview, defectsData] = await Promise.all([
        api.getSmartCityOverview(),
        api.getDefects(),
      ]);
      setSmartCityOverlay({
        defects: defectsData.reports || [],
        facilities: overview.social_facilities || [],
        closures: overview.road_closures || [],
        intercityRoutes: overview.intercity_routes || [],
      });
    } catch {
      // ignore if tables are initializing
    }
  }, []);

  useEffect(() => {
    loadInitial();
    refreshSmartCity();
  }, [loadInitial, refreshSmartCity]);

  // Load features & scenarios whenever activeTerritoryId or user changes
  const refreshTerritoryData = useCallback(async () => {
    try {
      const [featRes, scens, allSt, allRt, allSc, allBld, allStp] = await Promise.all([
        api.getTerritoryFeatures(activeTerritoryId),
        api.getScenarios('pilot_kyzylorda_center'),
        api.getDirectory('street', 'region_kyzylorda'),
        api.getDirectory('bus_route', 'region_kyzylorda'),
        api.getDirectory('school', 'region_kyzylorda'),
        api.getDirectory('building', 'region_kyzylorda'),
        api.getDirectory('bus_stop', 'region_kyzylorda'),
      ]);
      setFeatures(featRes.features);
      setCityOverlayFeatures([...allSt, ...allRt, ...allSc, ...allBld, ...allStp]);
      setScenarios(scens);
      if (scens.length > 0 && !scens.some((s) => s.id === activeScenarioId)) {
        setActiveScenarioId(scens[0].id);
      }
    } catch (e) {
      console.error(e);
    }
  }, [activeTerritoryId, activeScenarioId]);

  useEffect(() => {
    refreshTerritoryData();
  }, [refreshTerritoryData, currentUser?.id]);

  // Persist user preferences
  const savePrefs = useCallback(
    (patch: Record<string, any>) => {
      api.updatePreferences(patch).catch(() => {});
    },
    []
  );

  // Timeline clock ticker
  useEffect(() => {
    if (!timelinePlaying || reducedMotion || lowDetailMode) return;
    const id = setInterval(() => {
      setTimelineMin((prev) => (prev >= 1200 ? 450 : prev + 0.12));
    }, 120);
    return () => clearInterval(id);
  }, [timelinePlaying, reducedMotion, lowDetailMode]);

  useEffect(() => {
    const id = setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
    return () => clearTimeout(id);
  }, [leftPanelOpen, rightPanelOpen, section]);

  // Search handler
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      api.searchFeatures(q, activeTerritoryId).then(setSearchResults).catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery, activeTerritoryId]);

  // Select feature & fetch live shortest path preview if building
  const handleSelectFeature = async (feat: SpatialFeature) => {
    setSelectedFeature(feat);
    setRightPanelOpen(true);
    setMobileDrawerOpen(true);
    setActivePathCoords(null);
    setRoutingPreview(null);

    if (feat.feature_type === 'building' && feat.properties?.centroid && activeScenario) {
      const [lon, lat] = feat.properties.centroid;
      try {
        const preview = await api.routingPreview(activeScenario.id, lon, lat);
        setRoutingPreview(preview);
        if (preview?.nearest_school?.coordinates?.length > 1) {
          setActivePathCoords(preview.nearest_school.coordinates);
        }
      } catch {
        // ignore
      }
    }
  };

  const handleSwitchRole = async (userId: string) => {
    setApiUserId(userId);
    const me = await api.getMe();
    setCurrentUser(me);
    const scens = await api.getScenarios('pilot_kyzylorda_center');
    setScenarios(scens);
  };

  const navigateToSection = useCallback(
    (nextSec: NavSection, pushBrowser = true) => {
      if (nextSec === 'analytics') {
        if (captureFnRef.current) {
          const url = captureFnRef.current();
          if (url) setMapSnapshotUrl(url);
        }
      }
      if (nextSec === 'map3d') setIntroActive(false);
      setSection(nextSec);
      if (pushBrowser) {
        setNavHistory((prev) => {
          const base = prev.slice(0, navIndex + 1);
          if (base[base.length - 1] === nextSec) return base;
          const next = [...base, nextSec];
          setNavIndex(next.length - 1);
          return next;
        });
        try {
          window.history.pushState({ section: nextSec }, '', `#/${nextSec}`);
        } catch {
          window.location.hash = `#/${nextSec}`;
        }
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [navIndex]
  );

  const canGoBack = navIndex > 0;
  const canGoForward = navIndex < navHistory.length - 1;

  const handleHistoryBack = useCallback(() => {
    if (navIndex > 0) {
      const targetIdx = navIndex - 1;
      const targetSec = navHistory[targetIdx];
      setNavIndex(targetIdx);
      setSection(targetSec);
      if (targetSec === 'map3d') setIntroActive(false);
      try {
        window.history.replaceState({ section: targetSec }, '', `#/${targetSec}`);
      } catch {
        // ignore
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [navIndex, navHistory]);

  const handleHistoryForward = useCallback(() => {
    if (navIndex < navHistory.length - 1) {
      const targetIdx = navIndex + 1;
      const targetSec = navHistory[targetIdx];
      setNavIndex(targetIdx);
      setSection(targetSec);
      if (targetSec === 'map3d') setIntroActive(false);
      try {
        window.history.replaceState({ section: targetSec }, '', `#/${targetSec}`);
      } catch {
        // ignore
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [navIndex, navHistory]);

  useEffect(() => {
    const onPopOrHash = () => {
      const next = getSectionFromHash();
      setSection(next);
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('popstate', onPopOrHash);
    window.addEventListener('hashchange', onPopOrHash);
    return () => {
      window.removeEventListener('popstate', onPopOrHash);
      window.removeEventListener('hashchange', onPopOrHash);
    };
  }, []);

  const handleFlyTo = (lon: number, lat: number, zoom = 16.0) => {
    setIntroActive(false);
    navigateToSection('map3d');
    setFlyToTarget({ lon, lat, zoom, ts: Date.now() });
  };

  const handleCaptureSnapshot = () => {
    if (captureFnRef.current) {
      const url = captureFnRef.current();
      if (url) setMapSnapshotUrl(url);
    }
  };

  // Scenario CRUD handlers
  const handleCreateScenario = async (nameRu: string, nameKk: string, changes: ScenarioChange[]) => {
    const created = await api.createScenario({
      territory_id: 'pilot_kyzylorda_center',
      name_ru: nameRu,
      name_kk: nameKk,
      changes,
    });
    const list = await api.getScenarios('pilot_kyzylorda_center');
    setScenarios(list);
    setActiveScenarioId(created.id);
    savePrefs({ active_scenario_id: created.id });
  };

  const handleUpdateScenario = async (
    id: string,
    changes: ScenarioChange[],
    parameters: Record<string, any>,
    noteRu: string
  ) => {
    const updated = await api.updateScenario(id, {
      changes,
      parameters,
      note_ru: noteRu,
      note_kk: noteRu,
    });
    setScenarios((prev) => prev.map((s) => (s.id === id ? updated : s)));
  };

  const handleDuplicateScenario = async (id: string) => {
    const copy = await api.duplicateScenario(id);
    const list = await api.getScenarios('pilot_kyzylorda_center');
    setScenarios(list);
    setActiveScenarioId(copy.id);
  };

  const handleRevertVersion = async (scenarioId: string, versionId: string) => {
    const reverted = await api.revertVersion(scenarioId, versionId);
    setScenarios((prev) => prev.map((s) => (s.id === scenarioId ? reverted : s)));
  };

  const handleDeleteScenario = async (id: string) => {
    await api.deleteScenario(id);
    const list = await api.getScenarios('pilot_kyzylorda_center');
    setScenarios(list);
    if (list.length > 0) setActiveScenarioId(list[0].id);
  };

  const kpis = activeScenario?.metrics_result?.kpis;
  const deltas = activeScenario?.metrics_result?.deltas_vs_baseline || {};

  const navItems: { id: NavSection; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: t.nav_home, icon: <Home className="w-3.5 h-3.5" /> },
    { id: 'map3d', label: t.nav_map3d, icon: <MapIcon className="w-3.5 h-3.5" /> },
    { id: 'atlas', label: t.nav_atlas, icon: <Bus className="w-3.5 h-3.5" /> },
    { id: 'defects', label: t.nav_defects, icon: <Wrench className="w-3.5 h-3.5" /> },
    { id: 'auylbus', label: t.nav_auylbus, icon: <Navigation className="w-3.5 h-3.5" /> },
    { id: 'jolimpact', label: t.nav_jolimpact, icon: <AlertTriangle className="w-3.5 h-3.5" /> },
    { id: 'analytics', label: t.nav_analytics, icon: <BarChart3 className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      className={`${
        section === 'map3d' ? 'h-screen overflow-hidden' : 'min-h-screen'
      } flex flex-col qt-shell ${
        theme === 'daylight' ? 'theme-daylight' : 'theme-twilight'
      } ${reducedMotion ? 'reduced-motion' : ''}`}
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-30 qt-header backdrop-blur-xl border-b px-3 py-2 no-print shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Brand + Nav */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setIntroActive(false);
                navigateToSection('home');
              }}
              className="flex items-center gap-2 text-left"
              title={t.fullTitle}
            >
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-teal-500 to-sky-600 flex items-center justify-center font-black text-white text-sm shadow-md">
                QT
              </div>
              <div className="hidden sm:block">
                <div className="text-sm font-bold leading-none whitespace-nowrap">{t.brand}</div>
                <div className="text-[10px] text-teal-600 font-semibold mt-0.5 whitespace-nowrap">{t.authorsLabel}</div>
              </div>
            </button>

            {/* Browser / App Back & Forward Buttons */}
            <div className="flex items-center gap-1 border-r pr-1.5">
              <button
                onClick={handleHistoryBack}
                disabled={!canGoBack}
                title={lang === 'kk' ? 'Артқа (алдыңғы бет)' : 'Назад (предыдущий раздел)'}
                aria-label={lang === 'kk' ? 'Артқа' : 'Назад'}
                className="w-7 h-7 rounded-lg qt-card border flex items-center justify-center disabled:opacity-35 hover:border-teal-500 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleHistoryForward}
                disabled={!canGoForward}
                title={lang === 'kk' ? 'Алға (келесі бет)' : 'Вперёд (следующий раздел)'}
                aria-label={lang === 'kk' ? 'Алға' : 'Вперёд'}
                className="w-7 h-7 rounded-lg qt-card border flex items-center justify-center disabled:opacity-35 hover:border-teal-500 transition"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <nav className="flex flex-wrap items-center gap-1 py-0.5">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => navigateToSection(item.id)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap flex items-center gap-1 transition ${
                    section === item.id
                      ? 'bg-teal-500 text-white shadow-sm'
                      : 'qt-soft hover:bg-teal-500/10 border border-transparent'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
          </div>

          {/* Controls: Theme, Accessibility, Role, Lang */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={() => setTheme((prev) => (prev === 'twilight' ? 'daylight' : 'twilight'))}
              title={theme === 'daylight' ? t.themeDaylight : t.themeTwilight}
              className="px-2.5 py-1.5 rounded-lg qt-card border text-[11px] font-semibold flex items-center gap-1.5"
            >
              {theme === 'daylight' ? (
                <Sun className="w-3.5 h-3.5 text-amber-500" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-sky-400" />
              )}
              <span className="hidden xl:inline">
                {theme === 'daylight' ? t.themeDaylight : t.themeTwilight}
              </span>
            </button>

            <button
              onClick={() => setUseOnlineBasemap((v) => !v)}
              title={useOnlineBasemap ? t.onlineBasemap : t.offlineBasemap}
              className="px-2 py-1.5 rounded-lg qt-card border text-[11px] flex items-center gap-1"
            >
              {useOnlineBasemap ? (
                <Wifi className="w-3.5 h-3.5 text-teal-500" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 qt-muted" />
              )}
              <span className="hidden xl:inline">
                {useOnlineBasemap ? 'OSM' : 'Offline'}
              </span>
            </button>

            {/* Role Selector */}
            <select
              value={currentUser?.id || 'analyst_1'}
              onChange={(e) => handleSwitchRole(e.target.value)}
              className="qt-input border rounded-lg px-2 py-1.5 text-[11px] font-medium"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {t[`role_${a.role}`]} ({a.username.split('.')[0]})
                </option>
              ))}
            </select>

            {/* RU / KK Switch */}
            <div className="flex rounded-lg overflow-hidden border border-slate-300 text-[11px] font-bold">
              <button
                onClick={() => {
                  setLang('ru');
                  savePrefs({ language: 'ru' });
                }}
                className={`px-2.5 py-1.5 ${
                  lang === 'ru' ? 'bg-teal-600 text-white' : 'qt-card'
                }`}
              >
                RU
              </button>
              <button
                onClick={() => {
                  setLang('kk');
                  savePrefs({ language: 'kk' });
                }}
                className={`px-2.5 py-1.5 ${
                  lang === 'kk' ? 'bg-teal-600 text-white' : 'qt-card'
                }`}
              >
                KK
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content — Each Section Renders on Its Own Isolated Page */}
      <main key={section} className={`flex-1 flex flex-col ${section === 'map3d' ? 'min-h-0 overflow-hidden' : 'min-h-[calc(100vh-58px)]'}`}>
        {section === 'home' && (
          <HomeView
            lang={lang}
            territories={territories}
            smartCitySummary={{
              defectsCount: smartCityOverlay.defects.length,
              closuresCount: smartCityOverlay.closures.filter((c) => c.status !== 'resolved').length,
              intercityCount: smartCityOverlay.intercityRoutes.length,
              facilitiesCount: smartCityOverlay.facilities.length,
            }}
            onNavigate={(sec) => navigateToSection(sec)}
            onStartFlyover={() => {
              navigateToSection('map3d');
              setIntroActive(true);
            }}
          />
        )}

        {section === 'atlas' && (
          <AtlasAnd2GisView
            lang={lang}
            territoryId={activeTerritoryId}
            territories={territories}
            scenario={activeScenario}
            onSelectTerritoryOnMap={(tid) => {
              setActiveTerritoryId(tid);
              savePrefs({ active_territory_id: tid });
              navigateToSection('map3d');
            }}
            onFlyTo={handleFlyTo}
          />
        )}

        {section === 'defects' && (
          <DefectsModuleView
            lang={lang}
            role={role}
            pickedCoord={pickedCoord}
            onPickOnMainMap={() => {
              setReturnSectionAfterPick('defects');
              setPickCoordinateMode(true);
              navigateToSection('map3d');
            }}
            onFlyTo={handleFlyTo}
            onEscalateToJolImpact={(hint) => {
              setJolImpactRoadHint({ ...hint, ts: Date.now() });
              navigateToSection('jolimpact');
            }}
            onDataChanged={refreshSmartCity}
          />
        )}

        {section === 'auylbus' && (
          <AuylBusModuleView
            lang={lang}
            role={role}
            onDataChanged={refreshSmartCity}
          />
        )}

        {section === 'jolimpact' && (
          <JolImpactModuleView
            lang={lang}
            role={role}
            preselectedRoadHint={jolImpactRoadHint}
            onFlyTo={handleFlyTo}
            onDataChanged={refreshSmartCity}
          />
        )}

        {section === 'analytics' && (
          <AnalyticsHubView
            lang={lang}
            theme={theme}
            role={role}
            scenarios={scenarios}
            activeScenario={activeScenario}
            datasets={datasets}
            territories={territories}
            mapSnapshotUrl={mapSnapshotUrl}
            is3D={is3D}
            lowDetailMode={lowDetailMode}
            reducedMotion={reducedMotion}
            onCaptureSnapshot={() => {
              setSection('map3d');
              setIntroActive(false);
              setTimeout(() => {
                handleCaptureSnapshot();
                setSection('analytics');
              }, 850);
            }}
            onRefreshData={refreshTerritoryData}
          />
        )}

        {/* Primary 3D Map Workspace */}
        {section === 'map3d' && (
          <div className="relative flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            {/* LEFT SIDEBAR: Search, Territory, Layers (Desktop, collapsible) */}
            {leftPanelOpen && (
              <aside className="hidden lg:flex lg:w-64 xl:w-72 flex-col qt-panel border-r overflow-y-auto p-2.5 space-y-2.5 z-10">
              {/* Search */}
              <div className="relative">
                <Search className="w-4 h-4 qt-muted absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="w-full qt-input border rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-none focus:border-teal-500"
                />
                {searchResults.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1 qt-card border rounded-xl shadow-2xl max-h-56 overflow-y-auto z-30 divide-y divide-slate-200/20">
                    {searchResults.map((res) => (
                      <button
                        key={res.id}
                        onClick={() => {
                          setSearchQuery('');
                          setSearchResults([]);
                          handleSelectFeature(res);
                          const c =
                            res.properties?.centroid ||
                            res.properties?.center ||
                            (res.geometry.type === 'Point' ? res.geometry.coordinates : [65.489, 44.8498]);
                          handleFlyTo(c[0], c[1], 16.2);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-teal-500/10 text-xs"
                      >
                        <div className="font-semibold">
                          {lang === 'kk' ? res.name_kk : res.name_ru}
                        </div>
                        <div className="text-[10px] qt-muted">
                          {lang === 'kk' ? res.address_kk : res.address_ru}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Territory & Scale Level Selector */}
              <div className="qt-card border rounded-xl p-3 space-y-2 text-xs shadow-sm">
                <div className="font-semibold">{t.territorySelector}</div>
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { id: 'region_kyzylorda', label: t.level_region },
                    { id: 'city_kyzylorda', label: t.level_city },
                    { id: 'pilot_kyzylorda_center', label: t.level_pilot },
                  ].map((lvl) => (
                    <button
                      key={lvl.id}
                      onClick={() => {
                        setActiveTerritoryId(lvl.id);
                        savePrefs({ active_territory_id: lvl.id });
                      }}
                      className={`py-1.5 px-1 rounded-lg font-medium text-[11px] border transition ${
                        activeTerritoryId === lvl.id
                          ? 'bg-teal-500 text-white border-teal-600'
                          : 'qt-card-soft qt-soft'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>

                <select
                  value={activeTerritoryId}
                  onChange={(e) => {
                    setActiveTerritoryId(e.target.value);
                    savePrefs({ active_territory_id: e.target.value });
                  }}
                  className="w-full qt-input border rounded-lg px-2.5 py-1.5"
                >
                  {territories.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {lang === 'kk' ? tr.name_kk : tr.name_ru} ({tr.data_coverage_pct}%)
                    </option>
                  ))}
                </select>

                {activeTerritory && (
                  <div className="text-[10px] qt-muted flex justify-between pt-0.5">
                    <span>{activeTerritory.data_source.split('/')[0]}</span>
                    <span className="text-teal-600 font-semibold">
                      {activeTerritory.data_coverage_pct}%
                    </span>
                  </div>
                )}
              </div>

              {/* 8 Toggleable Layers */}
              <div className="qt-card border rounded-xl p-3 space-y-2 text-xs shadow-sm">
                <div className="font-semibold flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-teal-500" />
                  {t.layersTitle}
                </div>
                {(Object.keys(DEFAULT_LAYERS) as (keyof LayerState)[]).map((lk) => (
                  <label
                    key={lk}
                    className="flex items-center justify-between gap-2 py-1 cursor-pointer hover:bg-teal-500/10 px-1.5 rounded"
                  >
                    <span className="qt-soft text-[11px]">{t[`layer_${lk}`]}</span>
                    <input
                      type="checkbox"
                      checked={layers[lk]}
                      onChange={(e) =>
                        setLayers((prev) => ({ ...prev, [lk]: e.target.checked }))
                      }
                      className="rounded accent-teal-600 w-3.5 h-3.5"
                    />
                  </label>
                ))}
                <div className="text-[10px] qt-muted qt-card-soft p-2 rounded-lg border flex items-start gap-1.5">
                  <Info className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                  <span>{t.layerHeightDisclosure}</span>
                </div>

                {/* Graphics & Accessibility Settings (moved cleanly from global header) */}
                <div className="pt-2 border-t space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider qt-muted">
                    {lang === 'kk' ? 'Графика баптаулары' : 'Настройки графики'}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => {
                        const next = !lowDetailMode;
                        setLowDetailMode(next);
                        savePrefs({ low_detail_mode: next });
                      }}
                      title={t.lowDetail}
                      className={`px-2 py-1.5 rounded-lg border text-[11px] flex items-center justify-center gap-1 ${
                        lowDetailMode
                          ? `bg-amber-500/20 border-amber-500 font-semibold ${theme === 'daylight' ? 'text-amber-700' : 'text-amber-200'}`
                          : 'qt-card-soft'
                      }`}
                    >
                      <EyeOff className="w-3 h-3 shrink-0" />
                      <span className="truncate">{t.lowDetail}</span>
                    </button>
                    <button
                      onClick={() => {
                        const next = !reducedMotion;
                        setReducedMotion(next);
                        savePrefs({ reduced_motion: next });
                      }}
                      title={t.reducedMotion}
                      className={`px-2 py-1.5 rounded-lg border text-[11px] truncate ${
                        reducedMotion
                          ? `bg-amber-500/20 border-amber-500 font-semibold ${theme === 'daylight' ? 'text-amber-700' : 'text-amber-200'}`
                          : 'qt-card-soft'
                      }`}
                    >
                      {lang === 'kk' ? 'Анимация: баяу' : 'Меньше анимации'}
                    </button>
                  </div>
                </div>
              </div>
              </aside>
            )}

            {/* CENTER MAP CANVAS */}
            <div className="relative flex-1 h-full">
              <MapTwin
                lang={lang}
                theme={theme}
                routeDirection={routeDirection}
                territory={activeTerritory}
                allTerritories={territories}
                features={features}
                cityOverlayFeatures={cityOverlayFeatures}
                smartCityOverlay={smartCityOverlay}
                scenario={activeScenario}
                layers={layers}
                is3D={is3D}
                lowDetailMode={lowDetailMode}
                reducedMotion={reducedMotion}
                useOnlineBasemap={useOnlineBasemap}
                selectedFeatureId={selectedFeature?.id || null}
                activePathCoords={activePathCoords}
                pickCoordinateMode={pickCoordinateMode}
                introActive={introActive}
                timelineMin={timelineMin}
                timelinePlaying={timelinePlaying}
                flyToTarget={flyToTarget}
                onSelectFeature={handleSelectFeature}
                onSelectTerritory={(tid) => {
                  setActiveTerritoryId(tid);
                  savePrefs({ active_territory_id: tid });
                }}
                onPickCoordinate={(lon, lat) => {
                  setPickedCoord({ lon, lat });
                  setPickCoordinateMode(false);
                  if (returnSectionAfterPick) {
                    navigateToSection(returnSectionAfterPick);
                    setReturnSectionAfterPick(null);
                  }
                }}
                onMapReady={(fn) => {
                  captureFnRef.current = fn;
                }}
                onAutoSnapshot={(url) => {
                  setMapSnapshotUrl(url);
                }}
              />

              {/* Top Floating KPI Bar & 2D/3D Toggle */}
              {!introActive && (
                <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                  {/* Quick Preset Pills */}
                  <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto qt-panel backdrop-blur-md p-1.5 rounded-xl border shadow-lg">
                    {scenarios.slice(0, 4).map((sc) => (
                      <button
                        key={sc.id}
                        onClick={() => {
                          setActiveScenarioId(sc.id);
                          savePrefs({ active_scenario_id: sc.id });
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                          activeScenario?.id === sc.id
                            ? 'bg-teal-600 text-white shadow'
                            : 'qt-soft hover:bg-teal-500/10'
                        }`}
                      >
                        {sc.preset_code === 'BASELINE'
                          ? lang === 'kk'
                            ? 'Базалық'
                            : 'Базовый'
                          : sc.preset_code
                          ? `${lang === 'kk' ? 'Сценарий' : 'Сценарий'} ${
                              sc.preset_code === 'A'
                                ? 'А'
                                : sc.preset_code === 'B'
                                ? 'Б'
                                : sc.preset_code === 'C'
                                ? 'В'
                                : sc.preset_code
                            }`
                          : sc.name_ru.slice(0, 14)}
                      </button>
                    ))}
                  </div>

                  {/* Route Direction, Panel Collapsers & 2D / 3D Switch */}
                  <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
                    <button
                      onClick={() => setLeftPanelOpen((v) => !v)}
                      className={`hidden lg:flex px-2 py-1.5 rounded-xl qt-panel backdrop-blur-md border text-[11px] font-semibold items-center gap-1 shadow-lg ${
                        !leftPanelOpen ? 'border-teal-500 text-teal-600' : ''
                      }`}
                      title={lang === 'kk' ? 'Сол панельді көрсету/жасыру' : 'Показать/скрыть слои'}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span className="hidden xl:inline">{lang === 'kk' ? 'Қабаттар' : 'Слои'}</span>
                    </button>

                    <button
                      onClick={() => setRightPanelOpen((v) => !v)}
                      className={`hidden lg:flex px-2 py-1.5 rounded-xl qt-panel backdrop-blur-md border text-[11px] font-semibold items-center gap-1 shadow-lg ${
                        !rightPanelOpen ? 'border-teal-500 text-teal-600' : ''
                      }`}
                      title={lang === 'kk' ? 'Оң панельді көрсету/жасыру' : 'Показать/скрыть сценарий'}
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span className="hidden xl:inline">{lang === 'kk' ? 'Сценарий' : 'Сценарий'}</span>
                    </button>

                    <button
                      onClick={() => setShowMapHud((v) => !v)}
                      className={`px-2 py-1.5 rounded-xl qt-panel backdrop-blur-md border text-[11px] font-semibold shadow-lg ${
                        !showMapHud ? 'border-teal-500 text-teal-600' : ''
                      }`}
                      title="KPI"
                    >
                      {showMapHud ? (lang === 'kk' ? 'KPI жасыру' : 'Скрыть KPI') : (lang === 'kk' ? 'KPI ашу' : 'Показать KPI')}
                    </button>

                    <div className="flex items-center qt-panel backdrop-blur-md border rounded-xl p-0.5 text-[11px] shadow-lg">
                      <ArrowLeftRight className="w-3.5 h-3.5 text-teal-600 mx-1.5 hidden sm:block" />
                      {(['both', 'forward', 'reverse'] as RouteDirection[]).map((dir) => (
                        <button
                          key={dir}
                          onClick={() => setRouteDirection(dir)}
                          className={`px-2 py-1 rounded-lg font-semibold transition ${
                            routeDirection === dir
                              ? 'bg-teal-600 text-white'
                              : 'qt-soft hover:bg-teal-500/10'
                          }`}
                        >
                          {dir === 'both'
                            ? t.directionAll
                            : dir === 'forward'
                            ? t.directionForward
                            : t.directionReverse}
                        </button>
                      ))}
                    </div>

                    <button
                      onClick={() => setIs3D((v) => !v)}
                      className="px-3 py-1.5 rounded-xl qt-panel backdrop-blur-md border text-xs font-semibold flex items-center gap-1.5 shadow-lg hover:border-teal-500"
                    >
                      {is3D ? (
                        <>
                          <Box className="w-3.5 h-3.5 text-teal-400" />
                          <span>{t.mode3D}</span>
                        </>
                      ) : (
                        <>
                          <Square className="w-3.5 h-3.5 text-sky-400" />
                          <span>{t.mode2D}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Compact Bottom KPI Strip & Bus/Pedestrian Timeline */}
              {!introActive && kpis && showMapHud && (
                <div className="absolute bottom-2.5 left-2.5 right-2.5 z-10 flex flex-col gap-1.5 pointer-events-none">
                  {/* Live Animated KPI Strip (Compact) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pointer-events-auto">
                    <div className="qt-panel backdrop-blur-md border rounded-xl px-2.5 py-1.5 shadow-md">
                      <div className="text-[10px] qt-muted">{t.kpi_avgWalk}</div>
                      <div className="text-sm font-bold text-teal-600 flex items-baseline gap-1.5">
                        <AnimatedNumber
                          value={kpis.avg_walk_to_school_min}
                          decimals={2}
                          suffix={` ${t.minUnit}`}
                          reducedMotion={reducedMotion}
                        />
                        {deltas.avg_walk_to_school_min && deltas.avg_walk_to_school_min.abs !== 0 && (
                          <span
                            className={`text-[10px] ${
                              deltas.avg_walk_to_school_min.abs < 0
                                ? 'text-emerald-600'
                                : 'text-rose-600'
                            }`}
                          >
                            {deltas.avg_walk_to_school_min.abs > 0 ? '+' : ''}
                            {deltas.avg_walk_to_school_min.abs}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="qt-panel backdrop-blur-md border rounded-xl px-3 py-2 shadow-lg">
                      <div className="text-[10px] qt-muted">{t.kpi_within15}</div>
                      <div className="text-sm font-bold flex items-baseline gap-1.5">
                        <AnimatedNumber
                          value={kpis.buildings_within_15min_pct}
                          decimals={1}
                          suffix="%"
                          reducedMotion={reducedMotion}
                        />
                        <span className="text-[10px] qt-muted">
                          ({kpis.buildings_within_15min_count}/{kpis.buildings_total})
                        </span>
                      </div>
                    </div>

                    <div className="qt-panel backdrop-blur-md border rounded-xl px-3 py-2 shadow-lg">
                      <div className="text-[10px] qt-muted">{t.kpi_maxLoad}</div>
                      <div
                        className={`text-sm font-bold flex items-baseline gap-1.5 ${
                          kpis.max_school_load_pct > 110
                            ? 'text-rose-600'
                            : kpis.max_school_load_pct > 100
                            ? 'text-amber-600'
                            : 'text-emerald-600'
                        }`}
                      >
                        <AnimatedNumber
                          value={kpis.max_school_load_pct}
                          decimals={1}
                          suffix="%"
                          reducedMotion={reducedMotion}
                        />
                        <span className="text-[10px] qt-muted">
                          ({kpis.overloaded_schools_count} {lang === 'kk' ? 'артық' : 'перегр.'})
                        </span>
                      </div>
                    </div>

                    <div className="qt-panel backdrop-blur-md border rounded-xl px-3 py-2 shadow-lg">
                      <div className="text-[10px] qt-muted">{t.kpi_stopAccess}</div>
                      <div className="text-sm font-bold text-sky-600 flex items-baseline gap-1.5">
                        <AnimatedNumber
                          value={kpis.buildings_with_stop_access_count}
                          decimals={0}
                          reducedMotion={reducedMotion}
                        />
                        {(kpis.gained_stop_access_count > 0 || kpis.lost_stop_access_count > 0) && (
                          <span className="text-[10px]">
                            <span className="text-emerald-600">
                              +{kpis.gained_stop_access_count}
                            </span>{' '}
                            <span className="text-rose-600">-{kpis.lost_stop_access_count}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Timeline Playback Control */}
                  <div className="pointer-events-auto qt-panel backdrop-blur-md border rounded-xl px-3 py-1.5 flex items-center gap-3 text-xs shadow-lg max-w-xl">
                    <button
                      onClick={() => setTimelinePlaying((p) => !p)}
                      className={`px-2.5 py-1 rounded-lg bg-teal-500/20 hover:bg-teal-500/30 border border-teal-500/40 font-semibold flex items-center gap-1 ${
                        theme === 'daylight' ? 'text-teal-800' : 'text-teal-200'
                      }`}
                    >
                      {timelinePlaying ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>{t.pause}</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>{t.play}</span>
                        </>
                      )}
                    </button>
                    <span className="font-mono font-bold text-teal-600 tabular-nums">
                      {formatClock(timelineMin)}
                    </span>
                    <input
                      type="range"
                      min={450}
                      max={1200}
                      step={1}
                      value={timelineMin}
                      onChange={(e) => setTimelineMin(Number(e.target.value))}
                      className="flex-1 accent-teal-600"
                    />
                    <span className="hidden sm:inline text-[10px] qt-muted">
                      {t.timelineNote}
                    </span>
                  </div>
                </div>
              )}

              {/* Cinematic Intro Overlay (Button available immediately!) */}
              {introActive && (
                <div className="absolute inset-0 z-30 bg-gradient-to-t from-slate-900/75 via-slate-900/25 to-transparent flex flex-col justify-end p-6 md:p-12">
                  <div className="max-w-2xl space-y-3 qt-card backdrop-blur-xl border-2 border-teal-500/40 rounded-2xl p-6 shadow-2xl">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-widest text-teal-600">
                        {t.introTagline}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-teal-500/15 border border-teal-500/40 text-teal-700 text-[11px] font-semibold">
                        {t.authorsLabel}
                      </span>
                    </div>
                    <h1 className="text-xl md:text-2xl font-extrabold leading-tight">
                      {t.fullTitle}
                    </h1>
                    <p className="text-xs md:text-sm qt-soft">{t.introSub}</p>
                    <div className="pt-2 flex flex-wrap gap-3">
                      <button
                        onClick={() => setIntroActive(false)}
                        className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-sm shadow-lg transition flex items-center gap-2"
                      >
                        <MapIcon className="w-4 h-4" />
                        {t.open3DMap}
                      </button>
                      <button
                        onClick={() => {
                          setIntroActive(false);
                          setSection('atlas');
                        }}
                        className="px-4 py-2.5 rounded-xl qt-card-soft border font-semibold text-sm transition"
                      >
                        {t.nav_atlas}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Mobile Bottom Drawer Toggle */}
              {!introActive && (
                <button
                  onClick={() => setMobileDrawerOpen((v) => !v)}
                  className="lg:hidden fixed bottom-24 right-3 z-20 px-3 py-2 rounded-full bg-teal-500 text-slate-950 font-bold text-xs shadow-xl flex items-center gap-1"
                >
                  {mobileDrawerOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                  {selectedFeature ? t.objectCard : t.scenarioPanel}
                </button>
              )}
            </div>

            {/* RIGHT SIDEBAR (Desktop collapsible + Mobile Slide-up Drawer) */}
            {(rightPanelOpen || mobileDrawerOpen) && (
              <aside
                className={`${
                  mobileDrawerOpen
                    ? 'fixed inset-x-0 bottom-0 h-[62vh] z-30 flex'
                    : rightPanelOpen
                    ? 'hidden lg:flex'
                    : 'hidden'
                } lg:static lg:w-72 xl:w-80 flex-col qt-panel border-l border-t lg:border-t-0 overflow-y-auto p-2.5 space-y-2.5`}
              >
              {selectedFeature ? (
                <ObjectDetailCard
                  lang={lang}
                  feature={selectedFeature}
                  scenario={activeScenario}
                  routingPreview={routingPreview}
                  onClose={() => {
                    setSelectedFeature(null);
                    setActivePathCoords(null);
                  }}
                  onShowPathOnMap={(coords) => setActivePathCoords(coords)}
                />
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-1 qt-card-soft p-1 rounded-xl border text-xs">
                    <button
                      onClick={() => setRightTab('scenario')}
                      className={`py-1.5 rounded-lg font-semibold flex items-center justify-center gap-1.5 ${
                        rightTab === 'scenario'
                          ? 'bg-teal-600 text-white'
                          : 'qt-muted'
                      }`}
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      {t.scenarioPanel}
                    </button>
                    <button
                      onClick={() => setRightTab('ai')}
                      className={`py-1.5 rounded-lg font-semibold flex items-center justify-center gap-1.5 ${
                        rightTab === 'ai'
                          ? 'bg-teal-600 text-white'
                          : 'qt-muted'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      ИИ
                    </button>
                  </div>

                  {rightTab === 'scenario' ? (
                    <ScenarioEditorPanel
                      lang={lang}
                      role={role}
                      scenarios={scenarios}
                      activeScenario={activeScenario}
                      pickedCoord={pickedCoord}
                      pickCoordinateMode={pickCoordinateMode}
                      onTogglePickCoord={setPickCoordinateMode}
                      onSelectScenario={(id) => {
                        setActiveScenarioId(id);
                        savePrefs({ active_scenario_id: id });
                      }}
                      onCreateScenario={handleCreateScenario}
                      onUpdateScenario={handleUpdateScenario}
                      onDuplicateScenario={handleDuplicateScenario}
                      onRevertVersion={handleRevertVersion}
                      onDeleteScenario={handleDeleteScenario}
                      onClearPickedCoord={() => setPickedCoord(null)}
                    />
                  ) : (
                    <AiAssistantWidget
                      lang={lang}
                      scenarioId={activeScenario?.id || 'scen_baseline'}
                      onFlyTo={handleFlyTo}
                    />
                  )}
                </>
              )}
            </aside>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
