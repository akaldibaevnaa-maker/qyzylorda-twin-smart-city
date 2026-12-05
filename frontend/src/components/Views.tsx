import React, { useEffect, useState } from 'react';
import {
  MapPin,
  School,
  Bus,
  BookOpen,
  Printer,
  Download,
  Camera,
  Upload,
  Users,
  Shield,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  TrendingUp,
  X,
  ArrowRight,
} from 'lucide-react';
import {
  DatasetSource,
  Lang,
  Role,
  Scenario,
  SpatialFeature,
  Territory,
  ThemeMode,
  UserAccount,
} from '../types';
import { TRANSLATIONS } from '../i18n/translations';
import { api } from '../api/client';
import { SplitCompareMaps } from './SplitCompareMaps';
import { AnimatedNumber } from './AnimatedNumber';

// ==================== 1. REGION OVERVIEW ====================
export const RegionOverviewView: React.FC<{
  lang: Lang;
  territories: Territory[];
  onSelectTerritoryOnMap: (id: string) => void;
}> = ({ lang, territories, onSelectTerritoryOnMap }) => {
  const t = TRANSLATIONS[lang];
  const [minSchool, setMinSchool] = useState(0);
  const [minTransit, setMinTransit] = useState(0);
  const [minCoverage, setMinCoverage] = useState(0);
  const [onlyWithScenarios, setOnlyWithScenarios] = useState(false);

  const filtered = territories.filter(
    (tr) =>
      tr.school_access_score >= minSchool &&
      tr.transit_access_score >= minTransit &&
      tr.data_coverage_pct >= minCoverage &&
      (!onlyWithScenarios || tr.has_calculated_scenarios)
  );

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">{t.nav_region}</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {lang === 'kk'
              ? 'Қызылорда облысының аумақтары: мектеп пен көлік қолжетімділігі, деректер қамтуы және есептелген сценарийлер.'
              : 'Территории Кызылординской области: доступность школ и остановок, охват данных и наличие рассчитанных сценариев.'}
          </p>
        </div>
        <button
          onClick={() => onSelectTerritoryOnMap('pilot_kyzylorda_center')}
          className="px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs flex items-center gap-2 self-start"
        >
          <MapPin className="w-4 h-4" />
          {lang === 'kk' ? 'Пилоттық аймаққа өту' : 'Перейти в пилотную зону Кызылорды'}
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[#0F1B2E] border border-slate-700/70 rounded-xl p-4 text-xs">
        <label className="space-y-1">
          <span className="text-slate-300 flex justify-between">
            <span>{lang === 'kk' ? 'Мектеп қолжетімділігі ≥' : 'Доступность школ ≥'}</span>
            <b className="text-teal-300">{minSchool}%</b>
          </span>
          <input
            type="range"
            min={0}
            max={80}
            value={minSchool}
            onChange={(e) => setMinSchool(Number(e.target.value))}
            className="w-full accent-teal-400"
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-300 flex justify-between">
            <span>{lang === 'kk' ? 'Аялдама қолжетімділігі ≥' : 'Доступность остановок ≥'}</span>
            <b className="text-sky-300">{minTransit}%</b>
          </span>
          <input
            type="range"
            min={0}
            max={80}
            value={minTransit}
            onChange={(e) => setMinTransit(Number(e.target.value))}
            className="w-full accent-sky-400"
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-300 flex justify-between">
            <span>{lang === 'kk' ? 'Деректер қамтуы ≥' : 'Охват данных ≥'}</span>
            <b className="text-amber-300">{minCoverage}%</b>
          </span>
          <input
            type="range"
            min={0}
            max={95}
            value={minCoverage}
            onChange={(e) => setMinCoverage(Number(e.target.value))}
            className="w-full accent-amber-400"
          />
        </label>
        <label className="flex items-center gap-2 cursor-pointer pt-2">
          <input
            type="checkbox"
            checked={onlyWithScenarios}
            onChange={(e) => setOnlyWithScenarios(e.target.checked)}
            className="rounded accent-teal-400 w-4 h-4"
          />
          <span className="text-slate-200 font-medium">
            {lang === 'kk' ? 'Тек есептелген сценарийлері бар' : 'Только с рассчитанными сценариями'}
          </span>
        </label>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((tr) => (
          <div
            key={tr.id}
            className="bg-[#0F1B2E]/95 border border-slate-700/80 hover:border-teal-500/50 rounded-xl p-4 flex flex-col justify-between gap-3 transition"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-800 text-sky-300 font-semibold">
                    {tr.level === 'pilot'
                      ? t.level_pilot
                      : tr.level === 'city'
                      ? t.level_city
                      : t.level_region}
                  </span>
                  <h3 className="text-sm font-bold text-white mt-1.5">
                    {lang === 'kk' ? tr.name_kk : tr.name_ru}
                  </h3>
                </div>
                {tr.has_calculated_scenarios && (
                  <span className="px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/40 text-[10px] font-semibold">
                    {lang === 'kk' ? 'Сценарийлер бар' : 'Сценарии'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                <div className="bg-slate-950/70 p-2 rounded-lg">
                  <div className="text-[10px] text-slate-400">
                    {lang === 'kk' ? 'Халқы' : 'Население'}
                  </div>
                  <div className="font-bold text-slate-100 tabular-nums">
                    {tr.population.toLocaleString()}
                  </div>
                </div>
                <div className="bg-slate-950/70 p-2 rounded-lg">
                  <div className="text-[10px] text-slate-400">
                    {lang === 'kk' ? 'Мектеп' : 'Школы'}
                  </div>
                  <div className="font-bold text-teal-300 tabular-nums">
                    {tr.school_access_score}%
                  </div>
                </div>
                <div className="bg-slate-950/70 p-2 rounded-lg">
                  <div className="text-[10px] text-slate-400">
                    {lang === 'kk' ? 'Көлік' : 'Остановки'}
                  </div>
                  <div className="font-bold text-sky-300 tabular-nums">
                    {tr.transit_access_score}%
                  </div>
                </div>
              </div>

              {/* Coverage Bar */}
              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between text-slate-400">
                  <span>{lang === 'kk' ? 'Деректер қамтуы' : 'Охват данных'}</span>
                  <span className="text-slate-200 font-semibold tabular-nums">
                    {tr.data_coverage_pct}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full ${
                      tr.data_coverage_pct >= 80 ? 'bg-teal-400' : 'bg-amber-400'
                    }`}
                    style={{ width: `${tr.data_coverage_pct}%` }}
                  />
                </div>
              </div>

              <div className="text-[11px] text-slate-400">
                <div>
                  {lang === 'kk' ? 'Қолжетімді қабаттар: ' : 'Слои: '}
                  <span className="text-slate-300">{tr.available_layers.join(', ')}</span>
                </div>
                <div>
                  {lang === 'kk' ? 'Есептер: ' : 'Расчёты: '}
                  <span className="text-slate-300">{tr.available_calculations.join(', ')}</span>
                </div>
                <div className="text-[10px] text-slate-500 mt-1">
                  {tr.data_source} · {tr.updated_date}
                </div>
              </div>
            </div>

            <button
              onClick={() => onSelectTerritoryOnMap(tr.id)}
              className="w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-teal-500 hover:text-slate-950 text-slate-100 font-semibold text-xs transition"
            >
              {t.flyToTarget}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

// ==================== 2. SCHOOLS, REGIONAL DIRECTORY & AI FORECAST ====================
export const SchoolsAndForecastView: React.FC<{
  lang: Lang;
  territoryId: string;
  territories: Territory[];
  scenario: Scenario | null;
  onFlyTo: (lon: number, lat: number, zoom?: number) => void;
}> = ({ lang, territoryId, territories, scenario, onFlyTo }) => {
  const t = TRANSLATIONS[lang];
  const schoolsLoad = scenario?.metrics_result?.schools_load || [];
  const totalCap = schoolsLoad.reduce((acc, s) => acc + s.capacity, 0) || 1330;

  const [housingGrowth, setHousingGrowth] = useState(240);
  const [demoMult, setDemoMult] = useState(1.0);
  const [horizon, setHorizon] = useState(5);
  const [forecastData, setForecastData] = useState<any | null>(null);
  const [dirFilter, setDirFilter] = useState<string>('region_kyzylorda');
  const [allSchools, setAllSchools] = useState<SpatialFeature[]>([]);

  useEffect(() => {
    api
      .getDirectory('school', dirFilter)
      .then(setAllSchools)
      .catch(() => {});
  }, [dirFilter]);

  useEffect(() => {
    api
      .runForecast({
        territory_id: territoryId,
        current_capacity: totalCap,
        housing_growth_units_per_yr: housingGrowth,
        demographic_multiplier: demoMult,
        horizon_years: horizon,
      })
      .then(setForecastData)
      .catch(() => {});
  }, [territoryId, totalCap, housingGrowth, demoMult, horizon]);

  const terrNameMap = React.useMemo(() => {
    const m: Record<string, string> = {};
    territories.forEach((tr) => {
      m[tr.id] = lang === 'kk' ? tr.name_kk : tr.name_ru;
    });
    return m;
  }, [territories, lang]);

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <School className="w-5 h-5 text-teal-400" />
          {t.nav_schools}
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          {lang === 'kk'
            ? 'Қызылорда қаласы мен барлық 7 аудан мектептерінің толық тізілімі, жүктемесі және ЖИ-болжам.'
            : 'Полный реестр школ г. Кызылорды и всех 7 районов области, расчётная нагрузка и ИИ-прогноз.'}
        </p>
      </div>

      {/* Pilot Scenario Schools Load Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {schoolsLoad.map((s) => (
          <div
            key={s.id}
            className={`bg-[#0F1B2E]/90 border rounded-xl p-4 space-y-2.5 ${
              s.is_planned
                ? 'border-teal-400/60'
                : s.is_overloaded
                ? 'border-amber-500/50'
                : 'border-slate-700'
            }`}
          >
            <div className="flex justify-between items-start gap-2">
              <h3 className="text-xs font-bold text-white leading-snug">
                {lang === 'kk' ? s.name_kk : s.name_ru}
              </h3>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-bold tabular-nums ${
                  s.load_pct > 110
                    ? 'bg-rose-500/20 text-rose-300'
                    : s.is_overloaded
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {s.load_pct}%
              </span>
            </div>
            <div className="text-xs text-slate-300 tabular-nums">
              {s.assigned_students} / {s.capacity} {t.seatsUnit}
              {s.deficit_seats > 0 && (
                <span className="text-amber-400 ml-2">
                  ({lang === 'kk' ? 'тапшылық' : 'дефицит'}: {s.deficit_seats})
                </span>
              )}
            </div>
            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full ${
                  s.load_pct > 110
                    ? 'bg-rose-500'
                    : s.is_overloaded
                    ? 'bg-amber-500'
                    : 'bg-teal-400'
                }`}
                style={{ width: `${Math.min(100, (s.load_pct / 160) * 100)}%` }}
              />
            </div>
            <button
              onClick={() => onFlyTo(s.centroid[0], s.centroid[1], 16.2)}
              className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-[11px] font-medium"
            >
              {t.flyToTarget}
            </button>
          </div>
        ))}
      </div>

      {/* Full Regional & City Schools Directory */}
      <div className="bg-[#0F1B2E]/90 border border-slate-700 rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">
            {t.schoolsDirectory} ({allSchools.length})
          </h3>
          <select
            value={dirFilter}
            onChange={(e) => setDirFilter(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100"
          >
            <option value="region_kyzylorda">{t.allRegion}</option>
            {territories
              .filter((tr) => tr.id !== 'region_kyzylorda')
              .map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {lang === 'kk' ? tr.name_kk : tr.name_ru}
                </option>
              ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2 pr-3">{lang === 'kk' ? 'Мектеп атауы' : 'Школа'}</th>
                <th className="py-2 pr-3">{lang === 'kk' ? 'Аудан / Аймақ' : 'Район / Зона'}</th>
                <th className="py-2 pr-3">{lang === 'kk' ? 'Мекенжай' : 'Адрес'}</th>
                <th className="py-2">{lang === 'kk' ? 'Сыйымдылық / Оқушы' : 'Мощность / Учащихся'}</th>
                <th className="py-2">{lang === 'kk' ? 'Ауысым / Тілі' : 'Смены / Язык'}</th>
                <th className="py-2 text-right">{lang === 'kk' ? 'Карта' : 'На карте'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 tabular-nums">
              {allSchools.map((sch) => {
                const cap = sch.properties?.capacity ?? 0;
                const enr = sch.properties?.enrolled;
                const load = sch.properties?.load_pct;
                const cen = sch.properties?.centroid || [65.489, 44.8498];
                return (
                  <tr key={sch.id} className="hover:bg-slate-900/50">
                    <td className="py-2 pr-3 font-semibold text-white">
                      {lang === 'kk' ? sch.name_kk : sch.name_ru}
                    </td>
                    <td className="py-2 pr-3 text-sky-300">
                      {terrNameMap[sch.territory_id] || sch.territory_id}
                    </td>
                    <td className="py-2 pr-3 text-slate-300">
                      {lang === 'kk' ? sch.address_kk : sch.address_ru}
                    </td>
                    <td className="py-2">
                      <span className="text-slate-200 font-medium">{cap}</span>
                      {enr !== undefined && (
                        <span className={`ml-1.5 ${load > 105 ? 'text-amber-300' : 'text-teal-300'}`}>
                          / {enr} ({load}%)
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-slate-400">
                      {sch.properties?.shifts ?? 2} {t.shiftsLabel} ·{' '}
                      {(sch.properties?.language_medium || 'kk').toUpperCase()}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        onClick={() => onFlyTo(cen[0], cen[1], 15.6)}
                        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-teal-500 hover:text-slate-950 text-teal-300 font-medium transition"
                      >
                        {t.flyToTarget}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* AI Forecast Section */}
      {forecastData && (
        <div className="bg-[#0F1B2E] border border-teal-500/30 rounded-xl p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-teal-300 flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                {t.forecastTitle}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {lang === 'kk' ? forecastData.note_kk : forecastData.note_ru}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-[11px] text-amber-300 self-start">
              {forecastData.is_demo_fallback
                ? t.dataType_demo
                : lang === 'kk'
                ? 'Калибрленген пилоттық жинақ'
                : 'Калиброванный пилотный набор'}
            </span>
          </div>

          {/* Interactive Simulator Sliders */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800 text-xs">
            <label className="space-y-1">
              <span className="text-slate-300 flex justify-between">
                <span>{lang === 'kk' ? 'Тұрғын үй құрылысы (пәтер/жыл)' : 'Ввод жилья (кв./год)'}</span>
                <b className="text-teal-300 tabular-nums">{housingGrowth}</b>
              </span>
              <input
                type="range"
                min={80}
                max={450}
                step={20}
                value={housingGrowth}
                onChange={(e) => setHousingGrowth(Number(e.target.value))}
                className="w-full accent-teal-400"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 flex justify-between">
                <span>{lang === 'kk' ? 'Демографиялық коэффициент' : 'Демографический фактор'}</span>
                <b className="text-sky-300 tabular-nums">{demoMult.toFixed(2)}x</b>
              </span>
              <input
                type="range"
                min={0.85}
                max={1.25}
                step={0.05}
                value={demoMult}
                onChange={(e) => setDemoMult(Number(e.target.value))}
                className="w-full accent-sky-400"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 flex justify-between">
                <span>{lang === 'kk' ? 'Болжау көкжиегі' : 'Горизонт прогноза'}</span>
                <b className="text-amber-300 tabular-nums">
                  {horizon} {lang === 'kk' ? 'жыл' : 'лет'}
                </b>
              </span>
              <input
                type="range"
                min={3}
                max={7}
                value={horizon}
                onChange={(e) => setHorizon(Number(e.target.value))}
                className="w-full accent-amber-400"
              />
            </label>
          </div>

          {/* Forecast Table & Drivers & Backtest */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 overflow-x-auto bg-slate-950/70 border border-slate-800 rounded-xl p-3">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2">{lang === 'kk' ? 'Жыл' : 'Год'}</th>
                    <th className="py-2">{lang === 'kk' ? 'Болжам (оқушы)' : 'Прогноз (уч.)'}</th>
                    <th className="py-2">{lang === 'kk' ? 'Белгісіздік аралығы' : 'Интервал (90%)'}</th>
                    <th className="py-2">{lang === 'kk' ? 'Сыйымдылық' : 'Мощность'}</th>
                    <th className="py-2">{lang === 'kk' ? 'Тапшылық' : 'Дефицит'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 tabular-nums">
                  {forecastData.forecast.map((r: any) => (
                    <tr key={r.year}>
                      <td className="py-2 font-semibold text-white">{r.year}</td>
                      <td className="py-2 font-bold text-teal-300">{r.demand_mid}</td>
                      <td className="py-2 text-slate-400">
                        {r.demand_low} – {r.demand_high}
                      </td>
                      <td className="py-2 text-slate-300">{r.capacity}</td>
                      <td className={`py-2 font-semibold ${r.seat_deficit > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                        {r.seat_deficit > 0 ? `-${r.seat_deficit}` : '0'} ({r.load_pct}%)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-3">
              {/* Holdout Backtest Card */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2 text-xs">
                <div className="font-semibold text-sky-300 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4" />
                  {t.backtestTitle}
                </div>
                <div className="grid grid-cols-2 gap-2 tabular-nums">
                  <div className="bg-slate-900 p-2 rounded-lg border border-teal-500/30">
                    <div className="text-[10px] text-slate-400">ИИ-модель (OLS)</div>
                    <div className="font-bold text-teal-300">
                      MAE: {forecastData.backtest.ai_model.mae}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      MAPE: {forecastData.backtest.ai_model.mape_pct}%
                    </div>
                  </div>
                  <div className="bg-slate-900 p-2 rounded-lg border border-slate-700">
                    <div className="text-[10px] text-slate-400">
                      {lang === 'kk' ? 'Қарапайым базалық' : 'Базовый прогноз'}
                    </div>
                    <div className="font-bold text-slate-300">
                      MAE: {forecastData.backtest.naive_baseline.mae}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      MAPE: {forecastData.backtest.naive_baseline.mape_pct}%
                    </div>
                  </div>
                </div>
                <div className="text-[11px] text-emerald-400 font-medium">
                  {lang === 'kk' ? 'Қатені азайту: ' : 'Снижение ошибки vs базовый: '}
                  {forecastData.backtest.improvement_mae_pct}%
                </div>
              </div>

              {/* Factor Drivers */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2 text-xs">
                <div className="font-semibold text-slate-200">
                  {lang === 'kk' ? 'Негізгі факторлар' : 'Основные факторы прогноза'}
                </div>
                {forecastData.drivers.map((d: any) => (
                  <div key={d.id} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-300">{lang === 'kk' ? d.name_kk : d.name_ru}</span>
                      <span className="font-bold text-teal-300">{d.weight_pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div className="h-full bg-teal-400" style={{ width: `${d.weight_pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ==================== 3. TRANSPORT, DIRECTIONAL ROUTES & STREETS DIRECTORY ====================
export const TransportView: React.FC<{
  lang: Lang;
  territories: Territory[];
  scenario: Scenario | null;
  onFlyTo: (lon: number, lat: number, zoom?: number) => void;
}> = ({ lang, territories, scenario, onFlyTo }) => {
  const t = TRANSLATIONS[lang];
  const feats = scenario?.metrics_result?.effective_features || [];
  const routes = feats.filter((f) => f.feature_type === 'bus_route');
  const stops = feats.filter((f) => f.feature_type === 'bus_stop');
  const stopMap = React.useMemo(() => {
    const m: Record<string, SpatialFeature> = {};
    stops.forEach((s) => {
      m[s.id] = s;
    });
    return m;
  }, [stops]);
  const buildings = scenario?.metrics_result?.buildings || [];

  const [routeDirs, setRouteDirs] = useState<Record<string, 'forward' | 'reverse'>>({});
  const [streetTerr, setStreetTerr] = useState<string>('region_kyzylorda');
  const [allStreets, setAllStreets] = useState<SpatialFeature[]>([]);
  const [allRoutes, setAllRoutes] = useState<SpatialFeature[]>([]);
  const [cityStops, setCityStops] = useState<SpatialFeature[]>([]);

  useEffect(() => {
    api.getDirectory('bus_route', 'region_kyzylorda').then(setAllRoutes).catch(() => {});
    api
      .getTerritoryFeatures('city_kyzylorda')
      .then((res) => setCityStops(res.features.filter((f) => f.feature_type === 'bus_stop')))
      .catch(() => {});
  }, []);

  useEffect(() => {
    api
      .getDirectory('street', streetTerr)
      .then(setAllStreets)
      .catch(() => {});
  }, [streetTerr]);

  // Prefer scenario-modified pilot routes when ids match, plus all city-wide 2GIS routes
  const displayRoutes = React.useMemo(() => {
    const scenById = new Map(routes.map((r) => [r.id, r]));
    const merged = allRoutes.map((r) => scenById.get(r.id) || r);
    routes.forEach((r) => {
      if (!merged.some((m) => m.id === r.id)) merged.push(r);
    });
    return merged.sort(
      (a, b) =>
        Number(a.properties?.route_number || 999) - Number(b.properties?.route_number || 999)
    );
  }, [allRoutes, routes]);

  const fullStopMap = React.useMemo(() => {
    const m: Record<string, SpatialFeature> = { ...stopMap };
    cityStops.forEach((s) => {
      if (!m[s.id]) m[s.id] = s;
    });
    return m;
  }, [stopMap, cityStops]);

  const terrNameMap = React.useMemo(() => {
    const m: Record<string, string> = {};
    territories.forEach((tr) => {
      m[tr.id] = lang === 'kk' ? tr.name_kk : tr.name_ru;
    });
    return m;
  }, [territories, lang]);

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6">
      <div>
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Bus className="w-5 h-5 text-teal-600" />
          {t.nav_transport} ({displayRoutes.length}{' '}
          {lang === 'kk' ? 'маршрут' : 'маршрутов'} · 2ГИС)
        </h2>
        <p className="text-xs qt-muted mt-0.5">{t.timelineNote}</p>
      </div>

      {/* Directional Bus Routes (All 19 2GIS routes) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {displayRoutes.map((r) => {
          const activeDir = routeDirs[r.id] || 'forward';
          const dirs = r.properties?.directions;
          const dirData = dirs?.[activeDir];
          const stopIds: string[] = dirData?.stop_ids || r.properties?.stop_ids || [];
          const departures: string[] = dirData?.departures || r.properties?.schedule_departures || [];
          const duration = dirData?.duration_min ?? 14;

          return (
            <div key={r.id} className="qt-card border rounded-xl p-4 space-y-3 shadow-sm">
              <div className="flex justify-between items-center">
                <span
                  className="px-2.5 py-1 rounded-lg font-bold text-sm border"
                  style={{
                    backgroundColor: `${r.properties?.color || '#14B8A6'}22`,
                    color: r.properties?.color || '#0D9488',
                    borderColor: `${r.properties?.color || '#14B8A6'}66`,
                  }}
                >
                  №{r.properties?.route_number}
                </span>
                <span className="text-xs qt-muted">{r.properties?.operating_hours}</span>
              </div>

              <h3 className="text-sm font-bold">{lang === 'kk' ? r.name_kk : r.name_ru}</h3>

              {/* Direction Switcher per route */}
              <div className="grid grid-cols-2 gap-1 qt-card-soft p-1 rounded-lg border text-[11px]">
                <button
                  onClick={() => setRouteDirs((p) => ({ ...p, [r.id]: 'forward' }))}
                  className={`py-1 px-2 rounded font-semibold transition ${
                    activeDir === 'forward'
                      ? 'bg-teal-500 text-slate-950'
                      : 'qt-muted'
                  }`}
                >
                  → {t.directionForward}
                </button>
                <button
                  onClick={() => setRouteDirs((p) => ({ ...p, [r.id]: 'reverse' }))}
                  className={`py-1 px-2 rounded font-semibold transition ${
                    activeDir === 'reverse'
                      ? 'bg-sky-500 text-white'
                      : 'qt-muted'
                  }`}
                >
                  ← {t.directionReverse}
                </button>
              </div>

              {dirData && (
                <div className="text-[11px] font-medium text-teal-600 dark:text-teal-300 qt-card-soft px-2.5 py-1.5 rounded-lg border">
                  {lang === 'kk' ? dirData.label_kk : dirData.label_ru}
                </div>
              )}

              <div className="flex gap-4 text-xs qt-soft tabular-nums">
                <span>
                  {lang === 'kk' ? 'Интервал' : 'Интервал'}:{' '}
                  <b className="text-teal-600">{r.properties?.headway_min} мин</b>
                </span>
                <span>
                  {lang === 'kk' ? 'Жол уақыты' : 'Рейс'}:{' '}
                  <b className="text-sky-600">{duration} мин</b>
                </span>
              </div>

              {/* Ordered directional stops */}
              <div className="flex flex-wrap gap-1 text-[10px]">
                {stopIds.map((sid, idx) => {
                  const st = fullStopMap[sid];
                  return (
                    <span
                      key={`${sid}-${idx}`}
                      className="px-1.5 py-0.5 rounded qt-card-soft border"
                    >
                      {idx + 1}. {st ? (lang === 'kk' ? st.name_kk : st.name_ru).replace('Ост. ', '') : sid}
                    </span>
                  );
                })}
              </div>

              <div className="text-[11px] qt-muted tabular-nums">
                {lang === 'kk' ? 'Кесте: ' : 'Отправления: '}
                {departures.join(' · ')}
              </div>
            </div>
          );
        })}
      </div>

      {/* Full Streets Directory across Kyzylorda City & 7 Districts */}
      <div className="bg-[#0F1B2E]/90 border border-slate-700 rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">
            {t.streetsDirectory} ({allStreets.length})
          </h3>
          <select
            value={streetTerr}
            onChange={(e) => setStreetTerr(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100"
          >
            <option value="region_kyzylorda">{t.allRegion}</option>
            {territories
              .filter((tr) => tr.id !== 'region_kyzylorda')
              .map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {lang === 'kk' ? tr.name_kk : tr.name_ru}
                </option>
              ))}
          </select>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 border-b border-slate-800 sticky top-0 bg-[#0F1B2E]">
              <tr>
                <th className="py-2 pr-3">{lang === 'kk' ? 'Көше атауы' : 'Улица / Проспект'}</th>
                <th className="py-2 pr-3">{lang === 'kk' ? 'Аудан / Аймақ' : 'Территория'}</th>
                <th className="py-2">{lang === 'kk' ? 'Түрі / Жолақ' : 'Класс / Полосы'}</th>
                <th className="py-2">{lang === 'kk' ? 'Ұзындығы' : 'Длина'}</th>
                <th className="py-2">{lang === 'kk' ? 'Тротуар / Шектеу' : 'Тротуар / Лимит'}</th>
                <th className="py-2 text-right">{lang === 'kk' ? 'Карта' : 'На карте'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 tabular-nums">
              {allStreets.map((st) => {
                const coords = st.geometry?.coordinates || [[65.489, 44.8498]];
                const cen = st.properties?.centroid || coords[0];
                const rcls = st.properties?.road_class || 'collector';
                const rclsLabel =
                  rcls === 'arterial'
                    ? lang === 'kk'
                      ? 'Магистраль'
                      : 'Магистраль'
                    : rcls === 'bridge'
                    ? lang === 'kk'
                      ? 'Көпір'
                      : 'Мост'
                    : lang === 'kk'
                    ? 'Көше'
                    : 'Улица';
                return (
                  <tr key={st.id} className="hover:bg-slate-900/50">
                    <td className="py-2 pr-3 font-semibold text-white">
                      {lang === 'kk' ? st.name_kk : st.name_ru}
                    </td>
                    <td className="py-2 pr-3 text-sky-300">
                      {terrNameMap[st.territory_id] || st.territory_id}
                    </td>
                    <td className="py-2 text-slate-300">
                      {rclsLabel} · {st.properties?.lanes ?? 2} {t.lanesLabel}
                    </td>
                    <td className="py-2 text-teal-300 font-medium">
                      {st.properties?.length_km ?? 0.4} км
                    </td>
                    <td className="py-2 text-slate-400">
                      {st.properties?.has_sidewalk !== false
                        ? lang === 'kk'
                          ? 'Бар'
                          : 'Есть'
                        : lang === 'kk'
                        ? 'Жоқ'
                        : 'Нет'}{' '}
                      · {st.properties?.speed_limit_kmh ?? 40} {lang === 'kk' ? 'км/сағ' : 'км/ч'}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        onClick={() => onFlyTo(cen[0], cen[1], 15.3)}
                        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-teal-500 hover:text-slate-950 text-teal-300 font-medium transition"
                      >
                        {t.flyToTarget}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Multimodal Trip Breakdown Table */}
      <div className="bg-[#0F1B2E]/90 border border-slate-700 rounded-xl p-4 overflow-x-auto">
        <h3 className="text-sm font-bold text-white mb-3">
          {lang === 'kk'
            ? 'Тұрғын үйлерден қоғамдық көлікпен сапар уақыты (жаю + күту + автобус + жаяу)'
            : 'Мультимодальная поездка от жилых зданий (пешком + ожидание + автобус + пешком)'}
        </h3>
        <table className="w-full text-xs text-left">
          <thead className="text-slate-400 border-b border-slate-800">
            <tr>
              <th className="py-2">{lang === 'kk' ? 'Ғимарат' : 'Здание'}</th>
              <th className="py-2">{lang === 'kk' ? 'Аялдамаға' : 'До ост.'}</th>
              <th className="py-2">{lang === 'kk' ? 'Күту' : 'Ожидание'}</th>
              <th className="py-2">{lang === 'kk' ? 'Автобуста' : 'В пути'}</th>
              <th className="py-2">{lang === 'kk' ? 'Жалпы' : 'Итого'}</th>
              <th className="py-2">{lang === 'kk' ? 'Бағыт' : 'Маршрут'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 tabular-nums">
            {buildings.slice(0, 12).map((b: any) => {
              const tb = b.transit_breakdown || {};
              return (
                <tr key={b.id}>
                  <td className="py-2 font-medium text-slate-200">
                    {lang === 'kk' ? b.name_kk : b.name_ru}
                  </td>
                  <td className="py-2 text-sky-300">{b.nearest_stop_walk_min} мин</td>
                  <td className="py-2 text-amber-300">{tb.wait_min ?? 0} мин</td>
                  <td className="py-2 text-teal-300">{tb.ride_min ?? 0} мин</td>
                  <td className="py-2 font-bold text-white">{b.transit_trip_min} мин</td>
                  <td className="py-2 text-slate-400">
                    {tb.mode === 'transit'
                      ? `№${tb.route_number} (${
                          tb.direction === 'reverse' ? t.directionReverse : t.directionForward
                        })`
                      : lang === 'kk'
                      ? 'Жаяу'
                      : 'Пешком'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ==================== 4. COMPARISON & METHODOLOGY ====================
export const ComparisonView: React.FC<{
  lang: Lang;
  theme: ThemeMode;
  scenarios: Scenario[];
  is3D: boolean;
  lowDetailMode: boolean;
  reducedMotion: boolean;
}> = ({ lang, theme, scenarios, is3D, lowDetailMode, reducedMotion }) => {
  const t = TRANSLATIONS[lang];
  const baseline = scenarios.find((s) => s.is_baseline) || scenarios[0] || null;
  const [afterId, setAfterId] = useState<string>(
    scenarios.find((s) => s.preset_code === 'A')?.id || scenarios[1]?.id || baseline?.id || ''
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(
    scenarios.slice(0, 4).map((s) => s.id)
  );
  const [compareData, setCompareData] = useState<any | null>(null);
  const [showMethodModal, setShowMethodModal] = useState(false);

  useEffect(() => {
    if (scenarios.length > 0 && selectedIds.length === 0) {
      setSelectedIds(scenarios.slice(0, 4).map((s) => s.id));
    }
    if (scenarios.length > 0 && !afterId) {
      setAfterId(
        scenarios.find((s) => s.preset_code === 'A')?.id || scenarios[1]?.id || scenarios[0].id
      );
    }
  }, [scenarios, selectedIds.length, afterId]);

  const afterScenario = scenarios.find((s) => s.id === afterId) || baseline;
  const baseKpis = baseline?.metrics_result?.kpis;
  const afterKpis = afterScenario?.metrics_result?.kpis;
  const afterDeltas = afterScenario?.metrics_result?.deltas_vs_baseline || {};

  const renderDeltaBadge = (key: string, lowerBetter: boolean, unit: string) => {
    const item = afterDeltas[key];
    if (!item || afterScenario?.is_baseline || item.abs === 0) {
      return (
        <span className="px-2 py-0.5 rounded-full qt-card-soft border text-[10px] font-semibold qt-muted">
          0 {unit}
        </span>
      );
    }
    const good = lowerBetter ? item.abs < 0 : item.abs > 0;
    return (
      <span
        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
          good ? 'bg-emerald-500/15 text-emerald-700 border border-emerald-500/30' : 'bg-rose-500/15 text-rose-700 border border-rose-500/30'
        }`}
      >
        {item.abs > 0 ? '+' : ''}
        {item.abs} {unit} ({item.pct > 0 ? '+' : ''}
        {item.pct}%)
      </span>
    );
  };

  useEffect(() => {
    if (selectedIds.length === 0) return;
    api.compareScenarios(selectedIds).then(setCompareData).catch(() => {});
  }, [selectedIds]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]
    );
  };

  const maxWalkVal = Math.max(
    18,
    ...((compareData?.scenarios || []).map((s: any) => Number(s.kpis?.avg_walk_to_school_min || 0)))
  );
  const maxLoadVal = Math.max(
    180,
    ...((compareData?.scenarios || []).map((s: any) => Number(s.kpis?.max_school_load_pct || 0)))
  );

  return (
    <div className="p-2 md:p-4 max-w-7xl mx-auto space-y-5">
      {/* Header & Controls */}
      <div className="qt-card border rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-sm">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-teal-600" />
            {t.beforeAfterTitle}
          </h2>
          <p className="text-xs qt-muted mt-0.5">
            {lang === 'kk'
              ? 'Бір картаны жылжытқанда екіншісі синхронды қозғалады. Базалық нұсқамен нақты айырмашылықты талдаңыз.'
              : 'Движение камеры синхронно повторяется на обеих 3D-картах. Выберите сценарий «После» для оценки эффекта.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={afterId}
            onChange={(e) => setAfterId(e.target.value)}
            className="qt-input border border-teal-500/50 rounded-xl px-3 py-2 text-xs font-semibold shadow-sm"
          >
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {lang === 'kk' ? s.name_kk : s.name_ru}
              </option>
            ))}
          </select>
          <button
            onClick={() => setShowMethodModal(true)}
            className="px-3.5 py-2 rounded-xl qt-card-soft border hover:border-teal-500 text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <BookOpen className="w-3.5 h-3.5 text-teal-600" />
            {t.methodologyBtn}
          </button>
        </div>
      </div>

      {/* Executive 4-Card "До -> После" KPI Ribbon */}
      {baseKpis && afterKpis && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="qt-card border rounded-2xl p-4 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-xs qt-muted font-medium">
              <span>{t.kpi_avgWalk}</span>
              {renderDeltaBadge('avg_walk_to_school_min', true, t.minUnit)}
            </div>
            <div className="flex items-baseline gap-2 text-lg font-extrabold tabular-nums">
              <span className="qt-muted text-sm line-through">{baseKpis.avg_walk_to_school_min}</span>
              <ArrowRight className="w-4 h-4 text-teal-600 shrink-0" />
              <span className="text-teal-600">{afterKpis.avg_walk_to_school_min} {t.minUnit}</span>
            </div>
          </div>

          <div className="qt-card border rounded-2xl p-4 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-xs qt-muted font-medium">
              <span>{t.kpi_within15}</span>
              {renderDeltaBadge('buildings_within_15min_pct', false, '%')}
            </div>
            <div className="flex items-baseline gap-2 text-lg font-extrabold tabular-nums">
              <span className="qt-muted text-sm line-through">{baseKpis.buildings_within_15min_pct}%</span>
              <ArrowRight className="w-4 h-4 text-sky-600 shrink-0" />
              <span className="text-sky-600">
                {afterKpis.buildings_within_15min_pct}% ({afterKpis.buildings_within_15min_count}/{afterKpis.buildings_total})
              </span>
            </div>
          </div>

          <div className="qt-card border rounded-2xl p-4 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-xs qt-muted font-medium">
              <span>{t.kpi_maxLoad}</span>
              {renderDeltaBadge('max_school_load_pct', true, '%')}
            </div>
            <div className="flex items-baseline gap-2 text-lg font-extrabold tabular-nums">
              <span className="qt-muted text-sm line-through">{baseKpis.max_school_load_pct}%</span>
              <ArrowRight className="w-4 h-4 text-amber-600 shrink-0" />
              <span className={afterKpis.max_school_load_pct > 110 ? 'text-rose-600' : 'text-emerald-600'}>
                {afterKpis.max_school_load_pct}%
              </span>
            </div>
          </div>

          <div className="qt-card border rounded-2xl p-4 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-xs qt-muted font-medium">
              <span>{t.kpi_transitTrip} · {t.kpi_cost}</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 border border-amber-500/30 text-[10px] font-bold">
                {afterKpis.estimated_cost_kzt_mln} {t.mlnKzt}
              </span>
            </div>
            <div className="flex items-baseline gap-2 text-lg font-extrabold tabular-nums">
              <span className="qt-muted text-sm line-through">{baseKpis.avg_transit_trip_min}</span>
              <ArrowRight className="w-4 h-4 text-violet-600 shrink-0" />
              <span className="text-violet-600">{afterKpis.avg_transit_trip_min} {t.minUnit}</span>
            </div>
          </div>
        </div>
      )}

      {/* Synchronized Split Maps */}
      <SplitCompareMaps
        lang={lang}
        theme={theme}
        beforeScenario={baseline}
        afterScenario={afterScenario}
        is3D={is3D}
        lowDetailMode={lowDetailMode}
        beforeLabel={t.beforeLabel}
        afterLabel={`${t.afterLabel}: ${
          afterScenario ? (lang === 'kk' ? afterScenario.name_kk : afterScenario.name_ru) : ''
        }`}
      />

      {/* Multi-scenario checkboxes */}
      <div className="flex flex-wrap items-center gap-2 qt-card border rounded-2xl p-3 text-xs shadow-sm">
        <span className="qt-muted font-bold mr-2">
          {lang === 'kk' ? 'Салыстыруға қосу:' : 'Сравнивать варианты:'}
        </span>
        {scenarios.map((s) => (
          <label
            key={s.id}
            className={`px-3 py-1.5 rounded-xl border cursor-pointer flex items-center gap-1.5 font-semibold transition ${
              selectedIds.includes(s.id)
                ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                : 'qt-card-soft qt-soft hover:border-teal-500'
            }`}
          >
            <input
              type="checkbox"
              checked={selectedIds.includes(s.id)}
              onChange={() => toggleId(s.id)}
              className="hidden"
            />
            <span>{lang === 'kk' ? s.name_kk : s.name_ru}</span>
          </label>
        ))}
      </div>

      {/* Visual Scenario Charts + Detailed Comparison Table */}
      {compareData && compareData.scenarios?.length > 0 && (
        <div className="space-y-5">
          {/* 3 Side-by-Side Visual Bar Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Chart 1: Average Walk Time */}
            <div className="qt-card border rounded-2xl p-4 space-y-3 shadow-sm">
              <div className="text-xs font-bold flex items-center justify-between">
                <span>{t.kpi_avgWalk}</span>
                <span className="text-[10px] qt-muted">{lang === 'kk' ? 'Аз болған жақсы ↓' : 'Меньше — лучше ↓'}</span>
              </div>
              <div className="space-y-2.5 text-xs">
                {compareData.scenarios.map((sc: any) => {
                  const val = Number(sc.kpis?.avg_walk_to_school_min || 0);
                  const wPct = Math.min(100, Math.round((val / maxWalkVal) * 100));
                  const isWin = compareData.winners?.fastest_walk === sc.id;
                  return (
                    <div key={sc.id} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-semibold truncate max-w-[190px]">
                          {isWin ? '🏆 ' : ''}{lang === 'kk' ? sc.name_kk : sc.name_ru}
                        </span>
                        <span className="font-bold tabular-nums">{val} мин</span>
                      </div>
                      <div className="h-2.5 rounded-full qt-card-soft overflow-hidden border">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isWin ? 'bg-teal-500' : sc.is_baseline ? 'bg-slate-400' : 'bg-sky-500'
                          }`}
                          style={{ width: `${wPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Chart 2: Within 15 min % */}
            <div className="qt-card border rounded-2xl p-4 space-y-3 shadow-sm">
              <div className="text-xs font-bold flex items-center justify-between">
                <span>{t.kpi_within15}</span>
                <span className="text-[10px] qt-muted">{lang === 'kk' ? 'Көп болған жақсы ↑' : 'Выше — лучше ↑'}</span>
              </div>
              <div className="space-y-2.5 text-xs">
                {compareData.scenarios.map((sc: any) => {
                  const val = Number(sc.kpis?.buildings_within_15min_pct || 0);
                  const isWin = compareData.winners?.highest_15min_coverage === sc.id;
                  return (
                    <div key={sc.id} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-semibold truncate max-w-[190px]">
                          {isWin ? '🏆 ' : ''}{lang === 'kk' ? sc.name_kk : sc.name_ru}
                        </span>
                        <span className="font-bold tabular-nums">{val}%</span>
                      </div>
                      <div className="h-2.5 rounded-full qt-card-soft overflow-hidden border">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isWin ? 'bg-emerald-500' : sc.is_baseline ? 'bg-slate-400' : 'bg-sky-500'
                          }`}
                          style={{ width: `${Math.min(100, val)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Chart 3: Max School Load % */}
            <div className="qt-card border rounded-2xl p-4 space-y-3 shadow-sm">
              <div className="text-xs font-bold flex items-center justify-between">
                <span>{t.kpi_maxLoad}</span>
                <span className="text-[10px] qt-muted">{lang === 'kk' ? 'Норма ≤100%' : 'Норма ≤100%'}</span>
              </div>
              <div className="space-y-2.5 text-xs">
                {compareData.scenarios.map((sc: any) => {
                  const val = Number(sc.kpis?.max_school_load_pct || 0);
                  const wPct = Math.min(100, Math.round((val / maxLoadVal) * 100));
                  const isWin = compareData.winners?.lowest_max_school_load === sc.id;
                  return (
                    <div key={sc.id} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-semibold truncate max-w-[190px]">
                          {isWin ? '🏫 ' : ''}{lang === 'kk' ? sc.name_kk : sc.name_ru}
                        </span>
                        <span className={`font-bold tabular-nums ${val > 110 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {val}%
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full qt-card-soft overflow-hidden border">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isWin ? 'bg-emerald-500' : val > 120 ? 'bg-rose-500' : 'bg-amber-500'
                          }`}
                          style={{ width: `${wPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Detailed KPI Matrix Table */}
          <div className="qt-card border rounded-2xl p-4 overflow-x-auto space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {lang === 'kk' ? 'Көрсеткіштер кестесі (абс. және % айырма)' : 'Сводная таблица показателей (абсолютная и % разница)'}
              </h3>
              <button
                onClick={() => setShowMethodModal(true)}
                className="text-xs text-teal-600 font-semibold hover:underline flex items-center gap-1"
              >
                <BookOpen className="w-3.5 h-3.5" />
                {t.methodologyBtn}
              </button>
            </div>

            <table className="w-full text-xs text-left">
              <thead className="qt-muted border-b">
                <tr>
                  <th className="py-2 pr-3">{lang === 'kk' ? 'Сценарий' : 'Сценарий'}</th>
                  <th className="py-2">{t.kpi_avgWalk}</th>
                  <th className="py-2">{t.kpi_within15}</th>
                  <th className="py-2">{t.kpi_maxLoad}</th>
                  <th className="py-2">{t.kpi_stopAccess}</th>
                  <th className="py-2">{t.kpi_transitTrip}</th>
                  <th className="py-2">{t.kpi_cost}</th>
                </tr>
              </thead>
              <tbody className="divide-y tabular-nums">
                {compareData.scenarios.map((sc: any) => {
                  const k = sc.kpis || {};
                  const d = sc.deltas_vs_baseline || {};
                  const fmtDelta = (key: string, lowerBetter: boolean, unit: string) => {
                    const item = d[key];
                    if (!item || sc.is_baseline || item.abs === 0) return null;
                    const good = lowerBetter ? item.abs < 0 : item.abs > 0;
                    return (
                      <div className={`text-[10px] font-semibold ${good ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {item.abs > 0 ? '+' : ''}
                        {item.abs} {unit} ({item.pct > 0 ? '+' : ''}
                        {item.pct}%)
                      </div>
                    );
                  };
                  return (
                    <tr key={sc.id} className="hover:bg-teal-500/5">
                      <td className="py-2.5 pr-3 font-bold">
                        {lang === 'kk' ? sc.name_kk : sc.name_ru}
                        <div className="flex flex-wrap gap-1 mt-1">
                          {compareData.winners?.fastest_walk === sc.id && (
                            <span className="px-1.5 py-0.5 rounded bg-teal-500/15 border border-teal-500/30 text-teal-800 text-[10px] font-semibold">
                              🏆 {lang === 'kk' ? 'Ең жылдам жаяу' : 'Лучший путь'}
                            </span>
                          )}
                          {compareData.winners?.lowest_max_school_load === sc.id && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 text-[10px] font-semibold">
                              🏫 {lang === 'kk' ? 'Мин. жүктеме' : 'Мин. нагрузка'}
                            </span>
                          )}
                          {compareData.winners?.best_transit_time === sc.id && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-800 text-[10px] font-semibold">
                              🚌 {lang === 'kk' ? 'Жылдам көлік' : 'Лучший транспорт'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 font-semibold">
                        <AnimatedNumber value={k.avg_walk_to_school_min || 0} decimals={2} suffix={` ${t.minUnit}`} reducedMotion={reducedMotion} />
                        {fmtDelta('avg_walk_to_school_min', true, t.minUnit)}
                      </td>
                      <td className="py-2.5 font-semibold">
                        {k.buildings_within_15min_count}/{k.buildings_total} ({k.buildings_within_15min_pct}%)
                        {fmtDelta('buildings_within_15min_pct', false, '%')}
                      </td>
                      <td className="py-2.5 font-semibold">
                        <span className={k.max_school_load_pct > 110 ? 'text-rose-600' : 'text-emerald-700'}>
                          {k.max_school_load_pct}%
                        </span>
                        {fmtDelta('max_school_load_pct', true, '%')}
                      </td>
                      <td className="py-2.5">
                        {k.buildings_with_stop_access_count} (+{k.gained_stop_access_count}/-{k.lost_stop_access_count})
                      </td>
                      <td className="py-2.5 font-semibold">
                        {k.avg_transit_trip_min} {t.minUnit}
                        {fmtDelta('avg_transit_trip_min', true, t.minUnit)}
                      </td>
                      <td className="py-2.5 text-amber-700 font-bold">
                        {k.estimated_cost_kzt_mln} {t.mlnKzt}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Quarter Winners */}
            {compareData.quarter_winners?.length > 0 && (
              <div className="pt-3 border-t">
                <div className="text-xs font-bold mb-2">
                  {lang === 'kk' ? 'Кварталдар бойынша жеңімпаздар:' : 'Лидер эффективности по кварталам:'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-[11px]">
                  {compareData.quarter_winners.map((qw: any) => (
                    <div key={qw.quarter_id} className="qt-card-soft border rounded-xl p-2.5">
                      <div className="font-bold text-sky-700">
                        {lang === 'kk' ? qw.name_kk : qw.name_ru}
                      </div>
                      <div className="text-teal-700 font-semibold mt-1">
                        ★ {lang === 'kk' ? qw.winner_name_kk : qw.winner_name_ru}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Methodology Modal */}
      {showMethodModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="qt-card border rounded-2xl max-w-xl w-full p-5 space-y-3 text-xs shadow-2xl">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold">{t.methodologyTitle}</h3>
              <button aria-label="Close" onClick={() => setShowMethodModal(false)} className="p-1 qt-muted hover:text-teal-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 qt-soft leading-relaxed">
              <p>
                <b>1. {lang === 'kk' ? 'Жаяу желі (Дейкстра)' : 'Пешеходный граф (Дейкстра)'}:</b>{' '}
                {lang === 'kk'
                  ? 'Тротуарлар мен өткелдер бойынша 1.25 м/с (75 м/мин) жылдамдықпен есептеледі. Бағдаршамды өткел +25 сек қосады. Назарбаев даңғылы өткелсіз кесіп өтуге жабық.'
                  : 'Расчёт ведётся по взвешенному графу тротуаров и переходов со скоростью 1.25 м/с (75 м/мин). Светофорный переход добавляет 25 с. Проспект Назарбаева без перехода является барьером.'}
              </p>
              <p>
                <b>2. {lang === 'kk' ? 'Изохроналар (5–20 мин)' : 'Изохроны (5–20 мин)'}:</b>{' '}
                {lang === 'kk'
                  ? 'Граф түйіндері мен сегменттерінің нақты қолжетімділігі негізінде салынады.'
                  : 'Строятся по достижимым сегментам уличного графа с буфером квартальной доступности.'}
              </p>
              <p>
                <b>3. {lang === 'kk' ? 'Мектеп жүктемесі' : 'Нагрузка на школы'}:</b>{' '}
                {lang === 'kk'
                  ? 'Әр үйдің оқушылары жаяу уақыт + сыйымдылық қысымы ескеріле отырып мектептерге бөлінеді.'
                  : 'Школьники каждого дома распределяются к ближайшей доступной школе с учётом фактора перегрузки.'}
              </p>
              <p>
                <b>4. {lang === 'kk' ? 'Автобус сапары' : 'Поездка на автобусе'}:</b>{' '}
                {lang === 'kk'
                  ? 'Аялдамаға жаяу + күту (кесте немесе H/2) + автобуста жүру (21 км/сағ) + түскеннен кейінгі жаяу жол.'
                  : 'Путь до остановки + ожидание (по расписанию или H/2) + время в пути (21 км/ч) + пеший выход.'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ==================== 5. REPORTS VIEW ====================
export const ReportsView: React.FC<{
  lang: Lang;
  scenario: Scenario | null;
  datasets: DatasetSource[];
  mapSnapshotUrl: string | null;
  onCaptureSnapshot: () => void;
}> = ({ lang, scenario, datasets, mapSnapshotUrl, onCaptureSnapshot }) => {
  const t = TRANSLATIONS[lang];
  const kpis = scenario?.metrics_result?.kpis;
  const quarters = scenario?.metrics_result?.quarters || [];
  const schools = scenario?.metrics_result?.schools_load || [];

  const handleDownloadCsv = () => {
    if (!scenario) return;
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows: string[] = [];
    rows.push(
      lang === 'kk'
        ? 'Санат,Көрсеткіш,Мәні'
        : 'Категория,Показатель,Значение'
    );
    const scenName = lang === 'kk' ? scenario.name_kk : scenario.name_ru;
    rows.push([esc('KPI'), esc(lang === 'kk' ? 'Сценарий' : 'Сценарий'), esc(scenName)].join(','));
    if (kpis) {
      rows.push([esc('KPI'), esc(t.kpi_avgWalk), esc(`${kpis.avg_walk_to_school_min} ${t.minUnit}`)].join(','));
      rows.push([esc('KPI'), esc(t.kpi_within15), esc(`${kpis.buildings_within_15min_pct}% (${kpis.buildings_within_15min_count}/${kpis.buildings_total})`)].join(','));
      rows.push([esc('KPI'), esc(t.kpi_maxLoad), esc(`${kpis.max_school_load_pct}%`)].join(','));
      rows.push([esc('KPI'), esc(t.kpi_stopAccess), esc(`${kpis.buildings_with_stop_access_count}`)].join(','));
      rows.push([esc('KPI'), esc(t.kpi_transitTrip), esc(`${kpis.avg_transit_trip_min} ${t.minUnit}`)].join(','));
      rows.push([esc('KPI'), esc(t.kpi_cost), esc(`${kpis.estimated_cost_kzt_mln} млн ₸`)].join(','));
    }
    quarters.forEach((q: any) => {
      rows.push([
        esc(lang === 'kk' ? 'Орам' : 'Квартал'),
        esc(lang === 'kk' ? q.name_kk : q.name_ru),
        esc(
          lang === 'kk'
            ? `Мектепке ${q.avg_walk_min} ${t.minUnit} / Аялдамаға ${q.avg_stop_walk_min} ${t.minUnit}`
            : `К школе ${q.avg_walk_min} ${t.minUnit} / К остановке ${q.avg_stop_walk_min} ${t.minUnit}`
        ),
      ].join(','));
    });
    schools.forEach((s: any) => {
      rows.push([esc(lang === 'kk' ? 'Мектеп' : 'Школа'), esc(lang === 'kk' ? s.name_kk : s.name_ru), esc(`${s.assigned_students}/${s.capacity} (${s.load_pct}%)`)].join(','));
    });
    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qyzylorda_twin_${scenario.id}_${lang}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  return (
    <div className="p-2 md:p-4 max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-xl font-bold">{t.nav_reports}</h2>
          <p className="text-xs qt-muted">
            {lang === 'kk'
              ? 'Сценарий бойынша ресми есеп, карта суреті, PDF басып шығару және CSV экспорт.'
              : 'Отчёт по сценарию со снимком карты, показателями, допущениями, PDF и CSV.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={onCaptureSnapshot}
            className="px-3 py-2 rounded-xl qt-card border hover:border-teal-500 text-xs font-semibold flex items-center gap-1.5"
          >
            <Camera className="w-4 h-4 text-sky-600" />
            {t.captureSnapshot}
          </button>
          {scenario && (
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="px-3 py-2 rounded-xl qt-card border border-teal-500/40 hover:border-teal-500 text-xs font-semibold text-teal-700 flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              {t.exportCsv}
            </button>
          )}
          <button
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-1.5 shadow"
          >
            <Printer className="w-4 h-4" />
            {t.printPdf}
          </button>
        </div>
      </div>

      {/* Printable Report Sheet */}
      <div className="qt-card border rounded-2xl p-6 space-y-5 print-only-clean shadow-sm">
        <div className="border-b pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="text-xs text-teal-600 font-semibold uppercase tracking-wider">
              {t.brand} · {new Date().toLocaleDateString()}
            </div>
            <h1 className="text-lg font-bold mt-1">
              {scenario ? (lang === 'kk' ? scenario.name_kk : scenario.name_ru) : '—'}
            </h1>
            <p className="text-xs qt-muted mt-1">
              {scenario ? (lang === 'kk' ? scenario.description_kk : scenario.description_ru) : ''}
            </p>
          </div>
          <div className="text-xs font-semibold text-teal-700 qt-card-soft px-3 py-1.5 rounded-lg border self-start">
            {t.authorsLabel}
          </div>
        </div>

        {/* Map Snapshot */}
        {mapSnapshotUrl ? (
          <div className="rounded-xl overflow-hidden border">
            <img src={mapSnapshotUrl} alt="3D Map Snapshot" className="w-full max-h-72 object-cover" />
          </div>
        ) : (
          <div className="rounded-xl border border-dashed p-6 text-center text-xs qt-muted">
            {lang === 'kk'
              ? '3D-карта бөлімінде немесе жоғарыдағы батырмамен карта суретін түсіріңіз.'
              : 'Нажмите «Снимок 3D-карты» или откройте вкладку 3D-карты для автоматического захвата снимка.'}
          </div>
        )}

        {/* KPI Grid */}
        {kpis && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="qt-card-soft p-3 rounded-xl border">
              <div className="qt-muted">{t.kpi_avgWalk}</div>
              <div className="text-base font-bold text-teal-600 mt-0.5">
                {kpis.avg_walk_to_school_min} {t.minUnit}
              </div>
            </div>
            <div className="qt-card-soft p-3 rounded-xl border">
              <div className="qt-muted">{t.kpi_within15}</div>
              <div className="text-base font-bold mt-0.5">
                {kpis.buildings_within_15min_count}/{kpis.buildings_total} ({kpis.buildings_within_15min_pct}%)
              </div>
            </div>
            <div className="qt-card-soft p-3 rounded-xl border">
              <div className="qt-muted">{t.kpi_maxLoad}</div>
              <div className="text-base font-bold text-amber-600 mt-0.5">
                {kpis.max_school_load_pct}%
              </div>
            </div>
            <div className="qt-card-soft p-3 rounded-xl border">
              <div className="qt-muted">{t.kpi_cost}</div>
              <div className="text-base font-bold text-sky-600 mt-0.5">
                {kpis.estimated_cost_kzt_mln} {t.mlnKzt}
              </div>
            </div>
          </div>
        )}

        {/* Quarters Table */}
        <div className="overflow-x-auto">
          <h3 className="text-sm font-bold mb-2">
            {lang === 'kk' ? 'Кварталдар бойынша нәтижелер' : 'Показатели по кварталам'}
          </h3>
          <table className="w-full text-xs text-left">
            <thead className="qt-muted border-b">
              <tr>
                <th className="py-2">{lang === 'kk' ? 'Квартал' : 'Квартал'}</th>
                <th className="py-2">{lang === 'kk' ? 'Мектепке' : 'К школе'}</th>
                <th className="py-2">{lang === 'kk' ? 'Аялдамаға' : 'К остановке'}</th>
                <th className="py-2">{lang === 'kk' ? 'Дельта' : 'Дельта'}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {quarters.map((q) => (
                <tr key={q.id}>
                  <td className="py-1.5 font-medium">{lang === 'kk' ? q.name_kk : q.name_ru}</td>
                  <td className="py-1.5">{q.avg_walk_min} мин</td>
                  <td className="py-1.5">{q.avg_stop_walk_min} мин</td>
                  <td className="py-1.5">
                    {q.delta_walk_min > 0 ? '+' : ''}
                    {q.delta_walk_min} / {q.delta_stop_min > 0 ? '+' : ''}
                    {q.delta_stop_min} мин
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Schools Table */}
        <div className="overflow-x-auto">
          <h3 className="text-sm font-bold mb-2">
            {lang === 'kk' ? 'Мектептер жүктемесі' : 'Загрузка школ'}
          </h3>
          <table className="w-full text-xs text-left">
            <thead className="qt-muted border-b">
              <tr>
                <th className="py-2">{lang === 'kk' ? 'Мектеп' : 'Школа'}</th>
                <th className="py-2">{lang === 'kk' ? 'Сыйымдылығы' : 'Вместимость'}</th>
                <th className="py-2">{lang === 'kk' ? 'Оқушы' : 'Учащихся'}</th>
                <th className="py-2">{lang === 'kk' ? 'Жүктеме' : 'Загрузка'}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {schools.map((s) => (
                <tr key={s.id}>
                  <td className="py-1.5 font-medium">{lang === 'kk' ? s.name_kk : s.name_ru}</td>
                  <td className="py-1.5">{s.capacity}</td>
                  <td className="py-1.5">{s.assigned_students}</td>
                  <td className="py-1.5">{s.load_pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Sources & Assumptions */}
        <div className="pt-3 border-t border-slate-700 text-[11px] text-slate-400 space-y-1">
          <div className="font-semibold text-slate-300">
            {lang === 'kk' ? 'Дереккөздер мен жорамалдар:' : 'Источники данных и допущения:'}
          </div>
          {datasets.map((d) => (
            <div key={d.id}>
              • {lang === 'kk' ? d.name_kk : d.name_ru} ({d.source_org}, {d.updated_date}) —{' '}
              {lang === 'kk' ? d.assumptions_kk : d.assumptions_ru}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// ==================== 6. DATA SOURCES, IMPORT & ADMIN ====================
export const DataSourcesAndAdminView: React.FC<{
  lang: Lang;
  role: Role;
  datasets: DatasetSource[];
  territories: Territory[];
  onRefreshData: () => void;
}> = ({ lang, role, datasets, territories, onRefreshData }) => {
  const t = TRANSLATIONS[lang];
  const isAdmin = role === 'admin';

  const [format, setFormat] = useState<'csv' | 'geojson'>('csv');
  const [category, setCategory] = useState('schools');
  const [territoryId, setTerritoryId] = useState('pilot_kyzylorda_center');
  const [sourceOrg, setSourceOrg] = useState('Управление образования (импорт)');
  const [dataType, setDataType] = useState('source');
  const [rawContent, setRawContent] = useState(
    'id,name_ru,name_kk,lon,lat,capacity\nsch_imp_1,Школа №264 (импорт),№264 мектеп,65.4920,44.8540,600'
  );
  const [importRes, setImportRes] = useState<any | null>(null);
  const [importErr, setImportErr] = useState<string | null>(null);

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  useEffect(() => {
    if (isAdmin) {
      api.getUsers().then(setUsers).catch(() => {});
      api.getAuditLogs().then(setAuditLogs).catch(() => {});
    }
  }, [isAdmin]);

  const handleImport = async () => {
    setImportErr(null);
    setImportRes(null);
    try {
      const res = await api.importDataset({
        format,
        category,
        territory_id: territoryId,
        dataset_name_ru: `Импорт ${format.toUpperCase()} (${category})`,
        dataset_name_kk: `${format.toUpperCase()} импорты (${category})`,
        source_org: sourceOrg,
        updated_date: '2026-12-04',
        data_type: dataType,
        raw_content: rawContent,
      });
      setImportRes(res);
      if (res.imported_count > 0) onRefreshData();
    } catch (e: any) {
      setImportErr(e.message);
    }
  };

  return (
    <div className="p-2 md:p-4 max-w-7xl mx-auto space-y-6">
      <div>
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Shield className="w-5 h-5 text-teal-600" />
          {t.nav_sources}
        </h2>
        <p className="text-xs qt-muted mt-0.5">
          {lang === 'kk'
            ? 'Деректер жинағының тізілімі, GeoJSON/CSV импорты және рөлдерді басқару.'
            : 'Реестр наборов данных, импорт GeoJSON/CSV с проверкой формата и администрирование ролей.'}
        </p>
      </div>

      {/* Dataset Registry */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {datasets.map((d) => (
          <div key={d.id} className="qt-card border rounded-2xl p-4 space-y-2 text-xs shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-bold text-sm">{lang === 'kk' ? d.name_kk : d.name_ru}</h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  d.data_type === 'source'
                    ? 'bg-emerald-500/15 text-emerald-700 border border-emerald-500/30'
                    : d.data_type === 'demo'
                    ? 'bg-amber-500/15 text-amber-800 border border-amber-500/30'
                    : 'bg-sky-500/15 text-sky-800 border border-sky-500/30'
                }`}
              >
                {d.data_type === 'source'
                  ? t.dataType_source
                  : d.data_type === 'demo'
                  ? t.dataType_demo
                  : t.dataType_estimated}
              </span>
            </div>
            <div className="qt-soft">
              {d.source_org} · <span className="qt-muted">{d.updated_date}</span> ·{' '}
              <span className="text-teal-600 font-bold">{d.coverage_pct}%</span> ({d.record_count}{' '}
              {lang === 'kk' ? 'жазба' : 'зап.'})
            </div>
            <p className="text-[11px] qt-muted">
              {lang === 'kk' ? d.assumptions_kk : d.assumptions_ru}
            </p>
          </div>
        ))}
      </div>

      {/* Importer & Admin Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="qt-card border rounded-2xl p-4 space-y-3 text-xs shadow-sm">
          <div className="font-bold flex items-center gap-2 text-sm">
            <Upload className="w-4 h-4 text-teal-600" />
            {t.importTitle}
          </div>
          {!isAdmin && (
            <div className="p-2.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-800">
              {lang === 'kk'
                ? 'Импорт тек Әкімші рөліне қолжетімді (жоғарыдан рөлді ауыстырыңыз).'
                : 'Импорт доступен только роли «Администратор» (переключите роль в верхней панели).'}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as 'csv' | 'geojson')}
              className="qt-input border rounded-lg px-2.5 py-1.5"
            >
              <option value="csv">
                {lang === 'kk' ? 'CSV (мектептер / аялдамалар)' : 'CSV (школы / остановки)'}
              </option>
              <option value="geojson">GeoJSON FeatureCollection</option>
            </select>
            <select
              value={territoryId}
              onChange={(e) => setTerritoryId(e.target.value)}
              className="qt-input border rounded-lg px-2.5 py-1.5"
            >
              {territories.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {lang === 'kk' ? tr.name_kk : tr.name_ru}
                </option>
              ))}
            </select>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="qt-input border rounded-lg px-2.5 py-1.5"
            >
              <option value="schools">{lang === 'kk' ? 'Мектептер' : 'Школы'}</option>
              <option value="stops">{lang === 'kk' ? 'Аялдамалар' : 'Остановки'}</option>
            </select>
            <select
              value={dataType}
              onChange={(e) => setDataType(e.target.value)}
              className="qt-input border rounded-lg px-2.5 py-1.5"
            >
              <option value="source">{t.dataType_source}</option>
              <option value="estimated">{t.dataType_estimated}</option>
              <option value="demo">{t.dataType_demo}</option>
            </select>
          </div>
          <input
            type="text"
            value={sourceOrg}
            onChange={(e) => setSourceOrg(e.target.value)}
            className="w-full qt-input border rounded-lg px-2.5 py-1.5"
          />
          <textarea
            rows={5}
            value={rawContent}
            onChange={(e) => setRawContent(e.target.value)}
            className="w-full font-mono text-[11px] qt-input border rounded-lg p-2.5"
          />
          <button
            disabled={!isAdmin}
            onClick={handleImport}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white font-bold shadow"
          >
            {t.runImport}
          </button>

          {importErr && (
            <div className="text-rose-700 bg-rose-500/15 p-2 rounded border border-rose-500/30">
              {importErr}
            </div>
          )}
          {importRes && (
            <div className="qt-card-soft border rounded-lg p-3 space-y-1.5">
              <div className="flex items-center gap-2 text-emerald-700 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                {lang === 'kk' ? 'Импортталды' : 'Импортировано'}: {importRes.imported_count} |{' '}
                {lang === 'kk' ? 'Қателер' : 'Ошибок'}: {importRes.error_count}
              </div>
              {importRes.errors?.map((e: any, i: number) => (
                <div key={i} className="text-amber-700 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Строка {e.row}: {lang === 'kk' ? e.error_kk : e.error_ru}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Admin User & Role Management */}
        <div className="qt-card border rounded-2xl p-4 space-y-3 text-xs shadow-sm">
          <div className="font-bold flex items-center gap-2 text-sm">
            <Users className="w-4 h-4 text-sky-600" />
            {lang === 'kk' ? 'Пайдаланушылар мен рөлдер' : 'Управление пользователями и правами'}
          </div>
          {!isAdmin ? (
            <div className="qt-muted">
              {lang === 'kk'
                ? 'Пайдаланушыларды басқару үшін Әкімші рөлі қажет.'
                : 'Переключитесь на роль «Администратор» для управления пользователями и аудитом.'}
            </div>
          ) : (
            <>
              <div className="space-y-2">
                {users.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between qt-card-soft border rounded-lg px-3 py-2"
                  >
                    <div>
                      <div className="font-bold">
                        {lang === 'kk' ? u.full_name_kk : u.full_name_ru}
                      </div>
                      <div className="text-[10px] qt-muted">@{u.username}</div>
                    </div>
                    <select
                      value={u.role}
                      onChange={async (e) => {
                        await api.updateUserRole(u.id, e.target.value);
                        setUsers(await api.getUsers());
                      }}
                      className="qt-input border rounded px-2 py-1"
                    >
                      <option value="resident">{t.role_resident}</option>
                      <option value="dispatcher">{t.role_dispatcher}</option>
                      <option value="carrier">{t.role_carrier}</option>
                      <option value="analyst">{t.role_analyst}</option>
                      <option value="admin">{t.role_admin}</option>
                    </select>
                  </div>
                ))}
              </div>
              {auditLogs.length > 0 && (
                <div className="pt-2 border-t">
                  <div className="font-semibold qt-soft mb-1.5">
                    {lang === 'kk' ? 'Соңғы әрекеттер журналы' : 'Журнал действий'}
                  </div>
                  <div className="space-y-1 max-h-36 overflow-y-auto text-[11px] qt-muted">
                    {auditLogs.slice(0, 8).map((l) => (
                      <div key={l.id}>
                        <span className="text-sky-700 font-semibold">{l.actor_id}</span> ({l.actor_role}) →{' '}
                        <span className="font-semibold">{l.action}</span>{' '}
                        <span>{l.target_id}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
