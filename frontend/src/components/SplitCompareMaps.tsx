import React, { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import { Lang, Scenario, ThemeMode } from '../types';

interface Props {
  lang: Lang;
  theme?: ThemeMode;
  beforeScenario: Scenario | null;
  afterScenario: Scenario | null;
  is3D: boolean;
  lowDetailMode: boolean;
  beforeLabel: string;
  afterLabel: string;
}

function renderScenarioOnMap(
  map: maplibregl.Map,
  scenario: Scenario | null,
  lowDetailMode: boolean
) {
  const feats = scenario?.metrics_result?.effective_features || [];
  const bMap: Record<string, any> = {};
  (scenario?.metrics_result?.buildings || []).forEach((b: any) => {
    bMap[b.id] = b;
  });
  const sMap: Record<string, any> = {};
  (scenario?.metrics_result?.schools_load || []).forEach((s: any) => {
    sMap[s.id] = s;
  });

  const upsert = (id: string, data: any) => {
    const src = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
    if (src) src.setData(data);
    else map.addSource(id, { type: 'geojson', data });
  };

  upsert('iso-src', scenario?.metrics_result?.isochrones || { type: 'FeatureCollection', features: [] });
  upsert('streets-src', {
    type: 'FeatureCollection',
    features: feats
      .filter((f) => ['street', 'sidewalk', 'crossing'].includes(f.feature_type))
      .map((f) => ({
        type: 'Feature',
        properties: { ftype: f.feature_type, is_planned: f.properties?.is_planned ? 1 : 0 },
        geometry: f.geometry,
      })),
  });
  upsert('routes-src', {
    type: 'FeatureCollection',
    features: feats
      .filter((f) => f.feature_type === 'bus_route')
      .map((f) => ({
        type: 'Feature',
        properties: { color: f.properties?.color || '#14B8A6' },
        geometry: f.geometry,
      })),
  });
  upsert('stops-src', {
    type: 'FeatureCollection',
    features: feats
      .filter((f) => f.feature_type === 'bus_stop')
      .map((f) => ({
        type: 'Feature',
        properties: { is_planned: f.properties?.is_planned ? 1 : 0 },
        geometry: f.geometry,
      })),
  });
  upsert('buildings-src', {
    type: 'FeatureCollection',
    features: feats
      .filter((f) => f.feature_type === 'building')
      .map((f) => {
        const w = bMap[f.id]?.nearest_school_walk_min ?? 12;
        const c = w <= 8 ? '#14B8A6' : w <= 15 ? '#0284C7' : '#F59E0B';
        return {
          type: 'Feature',
          properties: { height: lowDetailMode ? 0 : f.properties?.height || 16, color: c },
          geometry: f.geometry,
        };
      }),
  });
  upsert('schools-src', {
    type: 'FeatureCollection',
    features: feats
      .filter((f) => f.feature_type === 'school')
      .map((f) => {
        const load = sMap[f.id]?.load_pct ?? 100;
        const isPlan = Boolean(f.properties?.is_planned);
        const c = isPlan ? '#2DD4BF' : load > 110 ? '#F43F5E' : load > 98 ? '#F59E0B' : '#10B981';
        return {
          type: 'Feature',
          properties: { height: lowDetailMode ? 0 : f.properties?.height || 14, color: c },
          geometry: f.geometry,
        };
      }),
  });

  const addIfMissing = (spec: any) => {
    if (!map.getLayer(spec.id)) map.addLayer(spec);
  };
  addIfMissing({
    id: 'iso-fill',
    type: 'fill',
    source: 'iso-src',
    paint: {
      'fill-color': ['match', ['get', 'minutes'], 5, '#2DD4BF', 10, '#14B8A6', 15, '#0EA5E9', '#3B82F6'],
      'fill-opacity': 0.16,
    },
  });
  addIfMissing({
    id: 'streets-line',
    type: 'line',
    source: 'streets-src',
    paint: {
      'line-color': ['case', ['==', ['get', 'is_planned'], 1], '#F59E0B', ['==', ['get', 'ftype'], 'crossing'], '#E2E8F0', '#475569'],
      'line-width': ['case', ['==', ['get', 'ftype'], 'crossing'], 4.5, 2.5],
    },
  });
  addIfMissing({
    id: 'routes-line',
    type: 'line',
    source: 'routes-src',
    paint: { 'line-color': ['get', 'color'], 'line-width': 3 },
  });
  addIfMissing({
    id: 'stops-pt',
    type: 'circle',
    source: 'stops-src',
    paint: {
      'circle-radius': 5.5,
      'circle-color': ['case', ['==', ['get', 'is_planned'], 1], '#F59E0B', '#2DD4BF'],
      'circle-stroke-width': 1.5,
      'circle-stroke-color': '#0F172A',
    },
  });
  addIfMissing({
    id: 'bld-3d',
    type: 'fill-extrusion',
    source: 'buildings-src',
    paint: {
      'fill-extrusion-color': ['get', 'color'],
      'fill-extrusion-height': ['get', 'height'],
      'fill-extrusion-opacity': 0.85,
    },
  });
  addIfMissing({
    id: 'sch-3d',
    type: 'fill-extrusion',
    source: 'schools-src',
    paint: {
      'fill-extrusion-color': ['get', 'color'],
      'fill-extrusion-height': ['get', 'height'],
      'fill-extrusion-opacity': 0.95,
    },
  });
}

export const SplitCompareMaps: React.FC<Props> = ({
  lang,
  theme = 'twilight',
  beforeScenario,
  afterScenario,
  is3D,
  lowDetailMode,
  beforeLabel,
  afterLabel,
}) => {
  const leftRef = useRef<HTMLDivElement | null>(null);
  const rightRef = useRef<HTMLDivElement | null>(null);
  const mapsRef = useRef<{ left: maplibregl.Map | null; right: maplibregl.Map | null }>({
    left: null,
    right: null,
  });

  useEffect(() => {
    if (!leftRef.current || !rightRef.current) return;
    const baseStyle: maplibregl.StyleSpecification = {
      version: 8,
      sources: {},
      layers: [{ id: 'bg', type: 'background', paint: { 'background-color': theme === 'daylight' ? '#F2EFE9' : '#0B1D33' } }],
    };

    const leftMap = new maplibregl.Map({
      container: leftRef.current,
      style: baseStyle,
      center: [65.489, 44.8498],
      zoom: 14.9,
      pitch: is3D && !lowDetailMode ? 52 : 0,
      bearing: -18,
      attributionControl: false,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });
    const rightMap = new maplibregl.Map({
      container: rightRef.current,
      style: baseStyle,
      center: [65.489, 44.8498],
      zoom: 14.9,
      pitch: is3D && !lowDetailMode ? 52 : 0,
      bearing: -18,
      attributionControl: false,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });

    let syncing = false;
    const sync = (src: maplibregl.Map, dst: maplibregl.Map) => {
      if (syncing) return;
      syncing = true;
      dst.jumpTo({
        center: src.getCenter(),
        zoom: src.getZoom(),
        bearing: src.getBearing(),
        pitch: src.getPitch(),
      });
      syncing = false;
    };

    leftMap.on('move', () => sync(leftMap, rightMap));
    rightMap.on('move', () => sync(rightMap, leftMap));

    leftMap.on('load', () => {
      renderScenarioOnMap(leftMap, beforeScenario, lowDetailMode);
      leftMap.resize();
      leftMap.jumpTo({ center: [65.489, 44.8498], zoom: 14.95 });
      setTimeout(() => {
        leftMap.resize();
        leftMap.panBy([1, 0], { duration: 0 });
        leftMap.panBy([-1, 0], { duration: 0 });
      }, 300);
    });
    rightMap.on('load', () => {
      renderScenarioOnMap(rightMap, afterScenario, lowDetailMode);
      rightMap.resize();
      rightMap.jumpTo({ center: [65.489, 44.8498], zoom: 14.95 });
      setTimeout(() => {
        rightMap.resize();
        rightMap.panBy([1, 0], { duration: 0 });
        rightMap.panBy([-1, 0], { duration: 0 });
      }, 300);
    });

    leftMap.on('sourcedata', () => leftMap.triggerRepaint());
    rightMap.on('sourcedata', () => rightMap.triggerRepaint());

    mapsRef.current = { left: leftMap, right: rightMap };
    return () => {
      leftMap.remove();
      rightMap.remove();
      mapsRef.current = { left: null, right: null };
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const { left, right } = mapsRef.current;
    const bg = theme === 'daylight' ? '#F2EFE9' : '#0B1D33';
    if (left && left.isStyleLoaded() && left.getLayer('bg')) {
      left.setPaintProperty('bg', 'background-color', bg);
      left.triggerRepaint();
    }
    if (right && right.isStyleLoaded() && right.getLayer('bg')) {
      right.setPaintProperty('bg', 'background-color', bg);
      right.triggerRepaint();
    }
  }, [theme]);

  useEffect(() => {
    const { left, right } = mapsRef.current;
    if (left && left.isStyleLoaded()) renderScenarioOnMap(left, beforeScenario, lowDetailMode);
    if (right && right.isStyleLoaded()) renderScenarioOnMap(right, afterScenario, lowDetailMode);
  }, [beforeScenario, afterScenario, lowDetailMode]);

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 h-[340px] md:h-[390px]">
        <div className="relative rounded-2xl overflow-hidden qt-card border shadow-sm">
          <div ref={leftRef} className="w-full h-full" />
          <div
            className={`absolute top-3 left-3 px-3 py-1 rounded-full border text-xs font-bold shadow-md ${
              theme === 'daylight'
                ? 'bg-white/95 border-slate-300 text-slate-900'
                : 'bg-slate-950/90 border-slate-700 text-slate-100'
            }`}
          >
            {beforeLabel}
          </div>
          <div className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-white/90 text-slate-800 border border-slate-200 text-[10px] font-semibold shadow flex items-center gap-2">
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />{lang === 'kk' ? 'Мектеп' : 'Школа'}</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block" />{lang === 'kk' ? 'Жүктеме >100%' : 'Перегрузка'}</span>
          </div>
        </div>
        <div className="relative rounded-2xl overflow-hidden qt-card border-2 border-teal-500/45 shadow-sm">
          <div ref={rightRef} className="w-full h-full" />
          <div
            className={`absolute top-3 left-3 px-3 py-1 rounded-full border text-xs font-bold shadow-md ${
              theme === 'daylight'
                ? 'bg-teal-50/95 border-teal-400 text-teal-900'
                : 'bg-teal-950/90 border-teal-500/50 text-teal-100'
            }`}
          >
            {afterLabel}
          </div>
          <div className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-white/90 text-slate-800 border border-teal-300 text-[10px] font-semibold shadow flex items-center gap-2">
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />{lang === 'kk' ? 'Жоба/өзгеріс' : 'Новые объекты'}</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-teal-400 inline-block" />{lang === 'kk' ? 'Изохрона 5–15м' : 'Доступность 5–15м'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
