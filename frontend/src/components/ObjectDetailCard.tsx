import React, { useState } from 'react';
import { MapPin, Footprints, Bus, School, Info, ShieldCheck, X } from 'lucide-react';
import { Lang, Scenario, SpatialFeature } from '../types';
import { TRANSLATIONS } from '../i18n/translations';

interface Props {
  lang: Lang;
  feature: SpatialFeature;
  scenario: Scenario | null;
  routingPreview: any | null;
  onClose: () => void;
  onShowPathOnMap: (coords: number[][] | null) => void;
}

export const ObjectDetailCard: React.FC<Props> = ({
  lang,
  feature,
  scenario,
  routingPreview,
  onClose,
  onShowPathOnMap,
}) => {
  const t = TRANSLATIONS[lang];
  const resolveAsset = (u?: string) => {
    const raw = u || '/assets/kyzylorda_center.svg';
    if (raw.startsWith('/assets/')) {
      const base = (import.meta as any).env?.BASE_URL || './';
      return `${base.endsWith('/') ? base : `${base}/`}${raw.slice(1)}`;
    }
    return raw;
  };
  const photo = feature.properties?.photo;
  const [imgSrc, setImgSrc] = useState<string>(resolveAsset(photo?.url));

  // Sync imgSrc when feature changes
  React.useEffect(() => {
    setImgSrc(resolveAsset(feature.properties?.photo?.url));
  }, [feature.id, feature.properties?.photo?.url]);

  const isPlanned = Boolean(feature.properties?.is_planned || photo?.is_render);
  const bMetric = (scenario?.metrics_result?.buildings || []).find(
    (b: any) => b.id === feature.id
  );
  const sMetric = (scenario?.metrics_result?.schools_load || []).find(
    (s: any) => s.id === feature.id
  );

  const dataTypeBadge =
    feature.data_type === 'source'
      ? t.dataType_source
      : feature.data_type === 'demo'
      ? t.dataType_demo
      : t.dataType_estimated;

  return (
    <div className="qt-card border rounded-xl overflow-hidden shadow-xl">
      {/* Photo / Render Header */}
      <div className="relative h-40 bg-slate-900 photo-overlay">
        <img
          src={imgSrc}
          alt={lang === 'kk' ? feature.name_kk : feature.name_ru}
          onError={() => {
            const fb = resolveAsset(photo?.fallback_url);
            if (imgSrc !== fb) setImgSrc(fb);
          }}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F1B2E] via-transparent to-black/40" />
        <button
          onClick={onClose}
          className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-slate-950/70 hover:bg-slate-900 text-slate-200 border border-slate-700/70"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border backdrop-blur-md ${
              isPlanned
                ? 'bg-amber-500/90 text-slate-950 border-amber-300'
                : 'bg-slate-950/80 text-sky-200 border-sky-500/40'
            }`}
          >
            {isPlanned ? t.projectRenderBadge : t.realPhotoBadge}
          </span>
        </div>
        <div className="absolute bottom-2.5 left-3 right-3">
          <h3 className="text-sm font-bold text-white leading-snug">
            {lang === 'kk' ? feature.name_kk : feature.name_ru}
          </h3>
          {(feature.address_ru || feature.address_kk) && (
            <p className="text-xs text-slate-300 flex items-center gap-1 mt-0.5">
              <MapPin className="w-3 h-3 text-teal-400 shrink-0" />
              <span>{lang === 'kk' ? feature.address_kk : feature.address_ru}</span>
            </p>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-3.5 space-y-3 text-xs">
        {photo?.source && (
          <div className="text-[11px] qt-card-soft qt-muted px-2.5 py-1.5 rounded-lg border">
            {photo.source}
          </div>
        )}

        {/* Building Accessibility Details */}
        {feature.feature_type === 'building' && (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800">
                <div className="text-slate-400 text-[10px]">
                  {lang === 'kk' ? 'Қабат / Биіктік' : 'Этажи / Высота'}
                </div>
                <div className="font-semibold text-slate-100 tabular-nums mt-0.5">
                  {feature.properties?.floors} {lang === 'kk' ? 'қаб.' : 'эт.'} · {feature.properties?.height} м
                </div>
              </div>
              <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800">
                <div className="text-slate-400 text-[10px]">
                  {lang === 'kk' ? 'Тұрғындар' : 'Жителей'}
                </div>
                <div className="font-semibold text-slate-100 tabular-nums mt-0.5">
                  ~{feature.properties?.population}
                </div>
              </div>
              <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800">
                <div className="text-slate-400 text-[10px]">
                  {lang === 'kk' ? 'Оқушылар' : 'Школьников'}
                </div>
                <div className="font-semibold text-teal-300 tabular-nums mt-0.5">
                  ~{feature.properties?.school_age_children}
                </div>
              </div>
            </div>

            {bMetric && (
              <div className="bg-slate-900/90 border border-teal-500/30 rounded-lg p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-300 flex items-center gap-1.5 font-medium">
                    <Footprints className="w-3.5 h-3.5 text-teal-400" />
                    {lang === 'kk' ? 'Ең жақын мектепке' : 'До ближайшей школы'}
                  </span>
                  <span className="font-bold text-teal-300 tabular-nums">
                    {bMetric.nearest_school_walk_min} {t.minUnit}
                    {bMetric.delta_walk_min !== 0 && (
                      <span
                        className={`ml-1.5 text-[11px] ${
                          bMetric.delta_walk_min < 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        ({bMetric.delta_walk_min > 0 ? '+' : ''}
                        {bMetric.delta_walk_min})
                      </span>
                    )}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  {lang === 'kk' ? bMetric.nearest_school_name_kk : bMetric.nearest_school_name_ru}
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-slate-800">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    <Bus className="w-3.5 h-3.5 text-sky-400" />
                    {lang === 'kk' ? 'Аялдамаға дейін' : 'До остановки'}
                  </span>
                  <span className="font-semibold text-sky-300 tabular-nums">
                    {bMetric.nearest_stop_walk_min} {t.minUnit}
                    {bMetric.delta_stop_min !== 0 && (
                      <span
                        className={`ml-1.5 text-[11px] ${
                          bMetric.delta_stop_min < 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        ({bMetric.delta_stop_min > 0 ? '+' : ''}
                        {bMetric.delta_stop_min})
                      </span>
                    )}
                  </span>
                </div>
                {routingPreview?.nearest_school?.coordinates?.length > 1 && (
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => onShowPathOnMap(routingPreview.nearest_school.coordinates)}
                      className="flex-1 py-1.5 px-2 rounded-lg bg-teal-500/20 hover:bg-teal-500/30 border border-teal-500/40 text-teal-200 font-medium text-[11px] transition"
                    >
                      {lang === 'kk' ? 'Мектепке маршрут' : 'Путь к школе на карте'}
                    </button>
                    {routingPreview?.nearest_stop?.coordinates?.length > 1 && (
                      <button
                        onClick={() => onShowPathOnMap(routingPreview.nearest_stop.coordinates)}
                        className="flex-1 py-1.5 px-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-200 font-medium text-[11px] transition"
                      >
                        {lang === 'kk' ? 'Аялдамаға маршрут' : 'Путь к остановке'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* School Details */}
        {feature.feature_type === 'school' && (
          <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-300 flex items-center gap-1.5">
                <School className="w-4 h-4 text-teal-400" />
                {lang === 'kk' ? 'Жобалық сыйымдылық' : 'Проектная вместимость'}
              </span>
              <span className="font-bold text-white tabular-nums">
                {sMetric?.capacity ?? feature.properties?.capacity} {t.seatsUnit}
              </span>
            </div>
            {(feature.properties?.shifts || feature.properties?.built_year) && (
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  {feature.properties?.shifts ? `${feature.properties.shifts} ${t.shiftsLabel}` : ''}
                  {feature.properties?.language_medium ? ` · ${feature.properties.language_medium.toUpperCase()}` : ''}
                </span>
                <span>
                  {feature.properties?.built_year ? `${feature.properties.built_year} ж./г.` : ''}
                </span>
              </div>
            )}
            {(sMetric || feature.properties?.enrolled) && (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">
                    {lang === 'kk' ? 'Есептік / нақты жүктеме' : 'Расчётная / факт. нагрузка'}
                  </span>
                  <span
                    className={`font-bold tabular-nums ${
                      (sMetric?.is_overloaded || (feature.properties?.load_pct ?? 0) > 100) ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  >
                    {sMetric?.assigned_students ?? feature.properties?.enrolled} {t.pupilsUnit} ({sMetric?.load_pct ?? feature.properties?.load_pct}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full ${
                      (sMetric?.load_pct ?? feature.properties?.load_pct ?? 0) > 110
                        ? 'bg-rose-500'
                        : (sMetric?.is_overloaded || (feature.properties?.load_pct ?? 0) > 100)
                        ? 'bg-amber-500'
                        : 'bg-teal-400'
                    }`}
                    style={{ width: `${Math.min(100, ((sMetric?.load_pct ?? feature.properties?.load_pct ?? 0) / 150) * 100)}%` }}
                  />
                </div>
              </>
            )}
          </div>
        )}

        {/* Street Details */}
        {(feature.feature_type === 'street' || feature.feature_type === 'sidewalk') && (
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800">
              <div className="text-slate-400 text-[10px]">
                {lang === 'kk' ? 'Ұзындығы' : 'Длина'}
              </div>
              <div className="font-bold tabular-nums">{feature.properties?.length_km ?? 0.4} км</div>
            </div>
            <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800">
              <div className="text-slate-400 text-[10px]">
                {lang === 'kk' ? 'Жолақ' : 'Полосы'}
              </div>
              <div className="font-bold tabular-nums">{feature.properties?.lanes ?? 2}</div>
            </div>
            <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800">
              <div className="text-slate-400 text-[10px]">
                {lang === 'kk' ? 'Шектеу' : 'Лимит'}
              </div>
              <div className="font-bold tabular-nums">{feature.properties?.speed_limit_kmh ?? 40} {lang === 'kk' ? 'км/сағ' : 'км/ч'}</div>
            </div>
          </div>
        )}

        {/* Bus Stop / Settlement / Quarter details */}
        {feature.feature_type === 'bus_stop' && (
          <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5 space-y-1.5">
            <div className="text-slate-400">
              {lang === 'kk' ? 'Өтетін маршруттар' : 'Обслуживаемые маршруты'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(feature.properties?.routes || []).map((r: string) => (
                <span
                  key={r}
                  className="px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-500/40 font-semibold"
                >
                  {r.replace('route_', '№')}
                </span>
              ))}
            </div>
          </div>
        )}

        {feature.feature_type === 'settlement' && (
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800">
              <div className="text-slate-400 text-[10px]">
                {lang === 'kk' ? 'Халқы' : 'Население'}
              </div>
              <div className="font-bold tabular-nums">
                {Number(feature.properties?.population || 0).toLocaleString()}
              </div>
            </div>
            <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800">
              <div className="text-slate-400 text-[10px]">
                {lang === 'kk' ? 'Мектептер' : 'Школ'}
              </div>
              <div className="font-bold tabular-nums">{feature.properties?.schools_count}</div>
            </div>
            <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800">
              <div className="text-slate-400 text-[10px]">
                {lang === 'kk' ? 'Аялдамалар' : 'Остановок'}
              </div>
              <div className="font-bold tabular-nums">{feature.properties?.stops_count}</div>
            </div>
          </div>
        )}

        {/* Provenance footer */}
        <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
            {feature.data_source}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
            {dataTypeBadge} · {feature.updated_date}
          </span>
        </div>
        {feature.properties?.height_source === 'estimated_from_floors' && (
          <div className="flex items-start gap-1.5 text-[10px] text-amber-300/90 bg-amber-950/30 border border-amber-500/20 p-2 rounded-lg">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{t.layerHeightDisclosure}</span>
          </div>
        )}
      </div>
    </div>
  );
};
