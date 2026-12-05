import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import {
  Lang,
  LayerState,
  RouteDirection,
  Scenario,
  SpatialFeature,
  Territory,
  ThemeMode,
} from '../types';

interface MapTwinProps {
  lang: Lang;
  theme: ThemeMode;
  routeDirection: RouteDirection;
  territory: Territory | null;
  allTerritories: Territory[];
  features: SpatialFeature[];
  cityOverlayFeatures?: SpatialFeature[];
  smartCityOverlay?: {
    defects: any[];
    facilities: any[];
    closures: any[];
    intercityRoutes: any[];
  };
  scenario: Scenario | null;
  layers: LayerState;
  is3D: boolean;
  lowDetailMode: boolean;
  reducedMotion: boolean;
  useOnlineBasemap: boolean;
  selectedFeatureId: string | null;
  activePathCoords: number[][] | null;
  pickCoordinateMode: boolean;
  introActive: boolean;
  timelineMin: number;
  timelinePlaying: boolean;
  flyToTarget: { lon: number; lat: number; zoom?: number; ts: number } | null;
  onSelectFeature: (feat: SpatialFeature) => void;
  onSelectTerritory: (territoryId: string) => void;
  onPickCoordinate: (lon: number, lat: number) => void;
  onMapReady?: (captureFn: () => string | null) => void;
  onAutoSnapshot?: (dataUrl: string) => void;
}

// Interpolate a point along a polyline given fraction [0..1]
function interpolateLine(coords: number[][], frac: number): [number, number] {
  if (!coords || coords.length === 0) return [65.489, 44.8498];
  if (coords.length === 1) return [coords[0][0], coords[0][1]];

  const segLengths: number[] = [];
  let total = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    const dx = coords[i + 1][0] - coords[i][0];
    const dy = coords[i + 1][1] - coords[i][1];
    const len = Math.hypot(dx, dy);
    segLengths.push(len);
    total += len;
  }
  if (total <= 0) return [coords[0][0], coords[0][1]];

  let target = Math.max(0, Math.min(1, frac)) * total;
  for (let i = 0; i < segLengths.length; i++) {
    if (target <= segLengths[i] || i === segLengths.length - 1) {
      const t = segLengths[i] > 0 ? target / segLengths[i] : 0;
      return [
        coords[i][0] + (coords[i + 1][0] - coords[i][0]) * t,
        coords[i][1] + (coords[i + 1][1] - coords[i][1]) * t,
      ];
    }
    target -= segLengths[i];
  }
  return [coords[coords.length - 1][0], coords[coords.length - 1][1]];
}

function makeMiniFootprint(lon: number, lat: number, dx: number, dy: number) {
  return [
    [lon - dx, lat - dy],
    [lon + dx, lat - dy],
    [lon + dx, lat + dy],
    [lon - dx, lat + dy],
    [lon - dx, lat - dy],
  ];
}

function buildOfflineStyle(useOnlineBasemap: boolean, theme: ThemeMode): maplibregl.StyleSpecification {
  const isDay = theme === 'daylight';
  const sources: Record<string, any> = {
    syr_darya_river: {
      type: 'geojson',
      data: {
        type: 'Feature',
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [65.42, 44.832],
              [65.47, 44.836],
              [65.515, 44.826],
              [65.57, 44.812],
              [65.57, 44.805],
              [65.515, 44.819],
              [65.47, 44.829],
              [65.42, 44.825],
              [65.42, 44.832],
            ],
          ],
        },
      },
    },
    urban_parks: {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: {
              type: 'Polygon',
              coordinates: [[[65.489, 44.8495], [65.4935, 44.8495], [65.4935, 44.8522], [65.489, 44.8522], [65.489, 44.8495]]],
            },
          },
          {
            type: 'Feature',
            geometry: {
              type: 'Polygon',
              coordinates: [[[65.4785, 44.8448], [65.4825, 44.8448], [65.4825, 44.8478], [65.4785, 44.8478], [65.4785, 44.8448]]],
            },
          },
          {
            type: 'Feature',
            geometry: {
              type: 'Polygon',
              coordinates: [[[65.468, 44.834], [65.484, 44.834], [65.484, 44.839], [65.468, 44.839], [65.468, 44.834]]],
            },
          },
        ],
      },
    },
  };

  const layers: any[] = [
    {
      id: 'bg-canvas',
      type: 'background',
      paint: { 'background-color': isDay ? '#F2EFE9' : '#0B1D33' },
    },
  ];

  if (useOnlineBasemap) {
    sources.osm_tiles = {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    };
    layers.push({
      id: 'osm-raster',
      type: 'raster',
      source: 'osm_tiles',
      paint: {
        'raster-opacity': isDay ? 0.55 : 0.3,
        'raster-saturation': isDay ? -0.2 : -0.7,
        'raster-brightness-max': isDay ? 1.0 : 0.55,
      },
    });
  }

  layers.push({
    id: 'syrdarya-water',
    type: 'fill',
    source: 'syr_darya_river',
    paint: {
      'fill-color': isDay ? '#89CCF7' : '#104E7A',
      'fill-opacity': 0.88,
    },
  });
  layers.push({
    id: 'urban-parks-fill',
    type: 'fill',
    source: 'urban_parks',
    paint: {
      'fill-color': isDay ? '#C8E8B8' : '#0E3A36',
      'fill-opacity': isDay ? 0.85 : 0.45,
    },
  });

  return {
    version: 8,
    sources,
    layers,
  };
}

export const MapTwin: React.FC<MapTwinProps> = ({
  lang,
  theme,
  routeDirection,
  territory,
  allTerritories,
  features,
  cityOverlayFeatures = [],
  smartCityOverlay,
  scenario,
  layers,
  is3D,
  lowDetailMode,
  reducedMotion,
  useOnlineBasemap,
  selectedFeatureId,
  activePathCoords,
  pickCoordinateMode,
  introActive,
  timelineMin,
  timelinePlaying,
  flyToTarget,
  onSelectFeature,
  onSelectTerritory,
  onPickCoordinate,
  onMapReady,
  onAutoSnapshot,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);

  // Refs for latest callbacks inside MapLibre event handlers
  const pickModeRef = useRef(pickCoordinateMode);
  pickModeRef.current = pickCoordinateMode;
  const onPickRef = useRef(onPickCoordinate);
  onPickRef.current = onPickCoordinate;
  const onSelectFeatRef = useRef(onSelectFeature);
  onSelectFeatRef.current = onSelectFeature;
  const onSelectTerrRef = useRef(onSelectTerritory);
  onSelectTerrRef.current = onSelectTerritory;
  const onAutoSnapRef = useRef(onAutoSnapshot);
  onAutoSnapRef.current = onAutoSnapshot;
  const introActiveRef = useRef(introActive);
  introActiveRef.current = introActive;
  const featuresMapRef = useRef<Record<string, SpatialFeature>>({});

  // Label markers & animated bus/pedestrian markers
  const labelMarkersRef = useRef<{ marker: maplibregl.Marker; minZoom: number; priority: number }[]>([]);
  const busMarkersRef = useRef<{ marker: maplibregl.Marker; routeId: string; coords: number[][]; headway: number; dir: 'forward' | 'reverse' }[]>([]);
  const pedMarkerRef = useRef<maplibregl.Marker | null>(null);

  // 1. Initialize MapLibre instance
  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildOfflineStyle(useOnlineBasemap, theme),
      center: introActive ? [64.5, 45.1] : [65.489, 44.8498],
      zoom: introActive ? 6.2 : 15.1,
      pitch: introActive ? 12 : is3D && !lowDetailMode ? 54 : 0,
      bearing: introActive ? 0 : -18,
      attributionControl: false,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');

    map.on('load', () => {
      setMapLoaded(true);
      if (onMapReady) {
        onMapReady(() => {
          map.once('render', () => {
            try {
              const url = map.getCanvas().toDataURL('image/png');
              if (url && url.length > 5000 && onAutoSnapRef.current) {
                onAutoSnapRef.current(url);
              }
            } catch {
              // ignore
            }
          });
          map.triggerRepaint();
          try {
            return map.getCanvas().toDataURL('image/png');
          } catch {
            return null;
          }
        });
      }
    });

    map.on('idle', () => {
      if ((map as any)._capturingSnap) {
        (map as any)._capturingSnap = false;
        return;
      }
      if (onAutoSnapRef.current && !introActiveRef.current && Object.keys(featuresMapRef.current).length > 0) {
        const now = performance.now();
        if ((map as any)._lastIdleSnap && now - (map as any)._lastIdleSnap < 1500) return;
        (map as any)._lastIdleSnap = now;
        (map as any)._capturingSnap = true;
        map.once('render', () => {
          try {
            const url = map.getCanvas().toDataURL('image/png');
            if (url && url.length > 5000 && onAutoSnapRef.current) {
              onAutoSnapRef.current(url);
            }
          } catch {
            // ignore
          }
        });
        map.triggerRepaint();
      }
    });

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      if (pickModeRef.current) {
        onPickRef.current(
          Number(e.lngLat.lng.toFixed(6)),
          Number(e.lngLat.lat.toFixed(6))
        );
        return;
      }

      const clickableLayers = [
        'schools-3d',
        'buildings-3d',
        'buildings-2d',
        'stops-3d',
        'stops-circle',
        'streets-line',
        'crossings-line',
        'quarters-fill',
        'settlements-circle',
        'territories-fill',
      ].filter((lid) => map.getLayer(lid));

      const hits = map.queryRenderedFeatures(e.point, { layers: clickableLayers });
      if (hits.length > 0) {
        const hit = hits[0];
        const fid = hit.properties?.id;
        if (hit.layer.id === 'territories-fill' && hit.properties?.territory_id) {
          onSelectTerrRef.current(hit.properties.territory_id);
          return;
        }
        if (fid && featuresMapRef.current[fid]) {
          onSelectFeatRef.current(featuresMapRef.current[fid]);
        }
      }
    });

    mapRef.current = map;
    return () => {
      setMapLoaded(false);
      labelMarkersRef.current.forEach((m) => m.marker.remove());
      busMarkersRef.current.forEach((b) => b.marker.remove());
      pedMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync theme colors onto map background, water & parks
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;
    const isDay = theme === 'daylight';
    if (map.getLayer('bg-canvas')) {
      map.setPaintProperty('bg-canvas', 'background-color', isDay ? '#F2EFE9' : '#0B1D33');
    }
    if (map.getLayer('syrdarya-water')) {
      map.setPaintProperty('syrdarya-water', 'fill-color', isDay ? '#89CCF7' : '#104E7A');
    }
    if (map.getLayer('urban-parks-fill')) {
      map.setPaintProperty('urban-parks-fill', 'fill-color', isDay ? '#C8E8B8' : '#0E3A36');
      map.setPaintProperty('urban-parks-fill', 'fill-opacity', isDay ? 0.85 : 0.45);
    }
    if (map.getLayer('streets-line')) {
      map.setPaintProperty('streets-line', 'line-color', [
        'case',
        ['==', ['get', 'is_planned'], 1], '#F59E0B',
        ['==', ['get', 'ftype'], 'regional_link'], '#0284C7',
        ['==', ['get', 'ftype'], 'sidewalk'], isDay ? '#CBD5E1' : '#64748B',
        isDay ? '#FFFFFF' : '#475569',
      ]);
    }
    if (map.getLayer('crossings-line')) {
      map.setPaintProperty('crossings-line', 'line-color', [
        'case',
        ['==', ['get', 'is_planned'], 1], '#F59E0B',
        isDay ? '#0F172A' : '#E2E8F0',
      ]);
    }
  }, [theme, mapLoaded]);

  // Toggle online OSM vs offline simplified basemap
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;
    if (useOnlineBasemap) {
      if (!map.getSource('osm_tiles')) {
        map.addSource('osm_tiles', {
          type: 'raster',
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
        });
      }
      if (!map.getLayer('osm-raster')) {
        map.addLayer(
          {
            id: 'osm-raster',
            type: 'raster',
            source: 'osm_tiles',
            paint: { 'raster-opacity': 0.28, 'raster-saturation': -0.7, 'raster-brightness-max': 0.55 },
          },
          'syrdarya-water'
        );
      }
    } else {
      if (map.getLayer('osm-raster')) map.removeLayer('osm-raster');
    }
  }, [useOnlineBasemap, mapLoaded]);

  // 2. Unified camera controller (intro fly-in, territory switch, and 2D/3D pitch toggle)
  const prevIntroRef = useRef(introActive);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    const targetLon = territory?.center_lon ?? 65.489;
    const targetLat = territory?.center_lat ?? 44.8498;
    const targetZoom = territory?.default_zoom ?? 15.1;
    const targetPitch =
      is3D && !lowDetailMode && territory?.level !== 'region' ? 54 : 0;
    const targetBearing =
      is3D && !lowDetailMode && territory?.level !== 'region' ? -18 : 0;

    if (introActive) {
      prevIntroRef.current = true;
      if (reducedMotion) {
        map.jumpTo({
          center: [targetLon, targetLat],
          zoom: targetZoom,
          pitch: targetPitch,
          bearing: targetBearing,
        });
        return;
      }
      map.jumpTo({ center: [64.4, 45.2], zoom: 6.2, pitch: 8, bearing: 0 });
      const t1 = setTimeout(() => {
        map.flyTo({
          center: [targetLon, targetLat],
          zoom: targetZoom,
          pitch: targetPitch,
          bearing: targetBearing,
          duration: 3200,
          essential: true,
        });
      }, 300);
      return () => clearTimeout(t1);
    }

    // Just exited intro OR switched territory OR toggled 2D/3D
    const justExitedIntro = prevIntroRef.current && !introActive;
    prevIntroRef.current = false;

    if (reducedMotion || justExitedIntro) {
      map.jumpTo({
        center: [targetLon, targetLat],
        zoom: targetZoom,
        pitch: targetPitch,
        bearing: targetBearing,
      });
    } else {
      map.flyTo({
        center: [targetLon, targetLat],
        zoom: targetZoom,
        pitch: targetPitch,
        bearing: targetBearing,
        duration: 900,
      });
    }
  }, [
    introActive,
    mapLoaded,
    territory?.id,
    territory?.center_lon,
    territory?.center_lat,
    territory?.default_zoom,
    territory?.level,
    is3D,
    lowDetailMode,
    reducedMotion,
  ]);

  // Fly to searched/selected target
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded || !flyToTarget) return;
    const opts = {
      center: [flyToTarget.lon, flyToTarget.lat] as [number, number],
      zoom: flyToTarget.zoom ?? Math.max(map.getZoom(), 16.0),
      pitch: is3D && !lowDetailMode ? 56 : 0,
    };
    if (reducedMotion) {
      map.jumpTo(opts);
    } else {
      map.flyTo({ ...opts, duration: 950 });
    }
  }, [flyToTarget, mapLoaded, is3D, lowDetailMode, reducedMotion]);

  // 3. Sync GeoJSON layers & scenario metrics into MapLibre
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    const coreFeatures =
      territory?.level === 'pilot' && scenario?.metrics_result?.effective_features?.length
        ? scenario.metrics_result.effective_features
        : features;
    const coreIds = new Set(coreFeatures.map((f) => f.id));
    const effFeatures = [...coreFeatures, ...cityOverlayFeatures.filter((f) => !coreIds.has(f.id))];

    const mapDict: Record<string, SpatialFeature> = {};
    effFeatures.forEach((f) => {
      mapDict[f.id] = f;
    });
    featuresMapRef.current = mapDict;

    const buildingMetricsMap: Record<string, any> = {};
    (scenario?.metrics_result?.buildings || []).forEach((b: any) => {
      buildingMetricsMap[b.id] = b;
    });
    const schoolLoadMap: Record<string, any> = {};
    (scenario?.metrics_result?.schools_load || []).forEach((s: any) => {
      schoolLoadMap[s.id] = s;
    });

    const upsertSource = (id: string, data: any) => {
      const src = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
      if (src) src.setData(data);
      else map.addSource(id, { type: 'geojson', data });
    };

    // A) Territory boundaries
    const terrFeatures = allTerritories
      .filter((t) =>
        territory?.level === 'region' ? t.level === 'district' || t.level === 'city' : t.id === territory?.id
      )
      .map((t) => ({
        type: 'Feature',
        properties: {
          territory_id: t.id,
          name: lang === 'kk' ? t.name_kk : t.name_ru,
          coverage: t.data_coverage_pct,
          school_access: t.school_access_score,
        },
        geometry: t.boundary_geojson,
      }));
    upsertSource('territories-src', { type: 'FeatureCollection', features: terrFeatures });

    // B) Quarters
    const quarterFeats = effFeatures
      .filter((f) => f.feature_type === 'quarter')
      .map((f) => ({
        type: 'Feature',
        properties: {
          id: f.id,
          color: f.properties?.color || '#38BDF8',
          selected: f.id === selectedFeatureId ? 1 : 0,
        },
        geometry: f.geometry,
      }));
    upsertSource('quarters-src', { type: 'FeatureCollection', features: quarterFeats });

    // C) Buildings (with walking time color, civic categories & 3D extrusion height)
    const bldFeats = effFeatures
      .filter((f) => f.feature_type === 'building')
      .map((f) => {
        const bm = buildingMetricsMap[f.id];
        const cat = f.properties?.category;
        const walkMin = bm ? bm.nearest_school_walk_min : 12;
        const deltaWalk = bm ? bm.delta_walk_min : 0;
        let fillColor = '#334155';
        if (cat === 'hospital') fillColor = '#E11D48';
        else if (cat === 'university' || cat === 'culture') fillColor = '#7C3AED';
        else if (cat === 'tson' || cat === 'government') fillColor = '#2563EB';
        else if (cat === 'station' || cat === 'mall') fillColor = '#EA580C';
        else if (walkMin <= 8) fillColor = '#14B8A6';
        else if (walkMin <= 15) fillColor = '#0284C7';
        else fillColor = '#F59E0B';
        if (!cat && deltaWalk <= -1.0) fillColor = '#2DD4BF';
        if (f.id === selectedFeatureId) fillColor = '#38BDF8';

        return {
          type: 'Feature',
          properties: {
            id: f.id,
            height: lowDetailMode ? 0 : Number(f.properties?.height || 16),
            color: fillColor,
            selected: f.id === selectedFeatureId ? 1 : 0,
          },
          geometry: f.geometry,
        };
      });
    upsertSource('buildings-src', { type: 'FeatureCollection', features: bldFeats });

    // D) Schools + 3D architectural entrance pavilion
    const schFeats: any[] = [];
    const schOverloadZones: any[] = [];
    effFeatures
      .filter((f) => f.feature_type === 'school')
      .forEach((f) => {
        const sl = schoolLoadMap[f.id];
        const loadPct = sl ? sl.load_pct : 100;
        const isPlanned = Boolean(f.properties?.is_planned);
        let color = '#10B981';
        if (isPlanned) color = '#2DD4BF';
        else if (loadPct > 110) color = '#F43F5E';
        else if (loadPct > 98) color = '#F59E0B';

        schFeats.push({
          type: 'Feature',
          properties: {
            id: f.id,
            height: Number(f.properties?.height || 14),
            color,
            is_planned: isPlanned ? 1 : 0,
          },
          geometry: f.geometry,
        });

        // Light 3D rooftop pavilion for pilot schools
        const cen = f.properties?.centroid;
        if (cen) {
          schFeats.push({
            type: 'Feature',
            properties: {
              id: f.id,
              height: Number(f.properties?.height || 14) + 4.5,
              color: isPlanned ? '#5EEAD4' : '#94A3B8',
              is_planned: isPlanned ? 1 : 0,
            },
            geometry: {
              type: 'Polygon',
              coordinates: [makeMiniFootprint(cen[0], cen[1], 0.00028, 0.00018)],
            },
          });

          if (loadPct > 100) {
            const radLon = 0.0022;
            const radLat = 0.0015;
            const ring = [];
            for (let k = 0; k <= 24; k++) {
              const a = (k / 24) * Math.PI * 2;
              ring.push([cen[0] + radLon * Math.cos(a), cen[1] + radLat * Math.sin(a)]);
            }
            schOverloadZones.push({
              type: 'Feature',
              properties: { id: f.id, load_pct: loadPct },
              geometry: { type: 'Polygon', coordinates: [ring] },
            });
          }
        }
      });
    upsertSource('schools-src', { type: 'FeatureCollection', features: schFeats });
    upsertSource('overload-src', { type: 'FeatureCollection', features: schOverloadZones });

    // E) Streets, Sidewalks, Crossings, Nazarbayev Barrier & Regional Links
    const streetFeats = effFeatures
      .filter((f) => ['street', 'sidewalk', 'regional_link'].includes(f.feature_type))
      .map((f) => ({
        type: 'Feature',
        properties: {
          id: f.id,
          ftype: f.feature_type,
          is_planned: f.properties?.is_planned ? 1 : 0,
        },
        geometry: f.geometry,
      }));
    upsertSource('streets-src', { type: 'FeatureCollection', features: streetFeats });

    const crossingFeats = effFeatures
      .filter((f) => f.feature_type === 'crossing')
      .map((f) => ({
        type: 'Feature',
        properties: {
          id: f.id,
          is_planned: f.properties?.is_planned ? 1 : 0,
        },
        geometry: f.geometry,
      }));
    upsertSource('crossings-src', { type: 'FeatureCollection', features: crossingFeats });

    // F) Bus Stops (3D shelter footprints + point markers) & Bus Routes
    const stopShelterFeats: any[] = [];
    const stopPointFeats: any[] = [];
    effFeatures
      .filter((f) => f.feature_type === 'bus_stop')
      .forEach((f) => {
        const [lon, lat] = f.geometry.coordinates;
        const isPlanned = Boolean(f.properties?.is_planned);
        stopPointFeats.push({
          type: 'Feature',
          properties: { id: f.id, is_planned: isPlanned ? 1 : 0 },
          geometry: f.geometry,
        });
        stopShelterFeats.push({
          type: 'Feature',
          properties: {
            id: f.id,
            height: 3.6,
            color: isPlanned ? '#F59E0B' : '#2DD4BF',
          },
          geometry: {
            type: 'Polygon',
            coordinates: [makeMiniFootprint(lon, lat, 0.00018, 0.00011)],
          },
        });
      });
    upsertSource('stops-points-src', { type: 'FeatureCollection', features: stopPointFeats });
    upsertSource('stops-3d-src', { type: 'FeatureCollection', features: stopShelterFeats });

    const routeFeats: any[] = [];
    const reverseRouteFeats: any[] = [];
    effFeatures
      .filter((f) => f.feature_type === 'bus_route')
      .forEach((r) => {
        const dirs = r.properties?.directions;
        const fwdCoords = dirs?.forward?.coordinates || r.geometry.coordinates;
        const revCoords = dirs?.reverse?.coordinates || [...fwdCoords].reverse();
        if (routeDirection === 'forward') {
          routeFeats.push({
            type: 'Feature',
            properties: { id: r.id, color: r.properties?.color || '#14B8A6', route_number: r.properties?.route_number || '' },
            geometry: { type: 'LineString', coordinates: fwdCoords },
          });
        } else if (routeDirection === 'reverse') {
          routeFeats.push({
            type: 'Feature',
            properties: { id: r.id, color: r.properties?.color || '#38BDF8', route_number: r.properties?.route_number || '' },
            geometry: { type: 'LineString', coordinates: revCoords },
          });
        } else {
          routeFeats.push({
            type: 'Feature',
            properties: { id: r.id, color: r.properties?.color || '#14B8A6', route_number: r.properties?.route_number || '' },
            geometry: { type: 'LineString', coordinates: fwdCoords },
          });
          reverseRouteFeats.push({
            type: 'Feature',
            properties: { id: r.id, color: r.properties?.color || '#38BDF8', route_number: r.properties?.route_number || '' },
            geometry: { type: 'LineString', coordinates: revCoords },
          });
        }
      });
    upsertSource('routes-src', { type: 'FeatureCollection', features: routeFeats });
    upsertSource('reverse-routes-src', { type: 'FeatureCollection', features: reverseRouteFeats });

    // G) Settlements (Region level)
    const settFeats = effFeatures
      .filter((f) => f.feature_type === 'settlement')
      .map((f) => ({
        type: 'Feature',
        properties: { id: f.id, pop: f.properties?.population || 10000 },
        geometry: f.geometry,
      }));
    upsertSource('settlements-src', { type: 'FeatureCollection', features: settFeats });

    // H) Isochrones
    const isoData = scenario?.metrics_result?.isochrones || {
      type: 'FeatureCollection',
      features: [],
    };
    upsertSource('isochrones-src', isoData);

    // I) Planned overlays
    const plannedFeats = (scenario?.metrics_result?.planned_overlays || []).map((p: any) => ({
      type: 'Feature',
      properties: { id: p.id, change_type: p.change_type },
      geometry: p.geometry,
    }));
    upsertSource('planned-src', { type: 'FeatureCollection', features: plannedFeats });

    // J) Active shortest walking path highlight
    const pathData = activePathCoords && activePathCoords.length >= 2
      ? {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates: activePathCoords },
            },
          ],
        }
      : { type: 'FeatureCollection', features: [] };
    upsertSource('active-path-src', pathData);

    // K) Smart City Overlays: AuylBus intercity routes, Road Closures + Detours, Defects, СЗО
    const scIntercityFeats = (smartCityOverlay?.intercityRoutes || [])
      .filter((r) => Array.isArray(r.route_coords) && r.route_coords.length >= 2)
      .map((r) => ({
        type: 'Feature',
        properties: { id: r.id, route_code: r.route_code },
        geometry: { type: 'LineString', coordinates: r.route_coords },
      }));
    upsertSource('sc-intercity-src', { type: 'FeatureCollection', features: scIntercityFeats });

    const activeClosures = (smartCityOverlay?.closures || []).filter((c) => c.status !== 'resolved');
    const scClosureSegFeats: any[] = [];
    const scDetourFeats: any[] = [];
    activeClosures.forEach((c) => {
      if (Array.isArray(c.segment_coords) && c.segment_coords.length >= 2) {
        scClosureSegFeats.push({
          type: 'Feature',
          properties: { id: c.id },
          geometry: { type: 'LineString', coordinates: c.segment_coords },
        });
      }
      if (Array.isArray(c.detour_coords) && c.detour_coords.length >= 2) {
        scDetourFeats.push({
          type: 'Feature',
          properties: { id: c.id },
          geometry: { type: 'LineString', coordinates: c.detour_coords },
        });
      }
    });
    upsertSource('sc-closures-src', { type: 'FeatureCollection', features: scClosureSegFeats });
    upsertSource('sc-detours-src', { type: 'FeatureCollection', features: scDetourFeats });

    const scDefectFeats = (smartCityOverlay?.defects || [])
      .filter((d) => typeof d.lon === 'number' && typeof d.lat === 'number')
      .map((d) => ({
        type: 'Feature',
        properties: { id: d.id, incident_id: d.incident_id || '', category: d.ai_category || 'other' },
        geometry: { type: 'Point', coordinates: [d.lon, d.lat] },
      }));
    upsertSource('sc-defects-src', { type: 'FeatureCollection', features: scDefectFeats });

    const scSzoFeats = (smartCityOverlay?.facilities || [])
      .filter((f) => typeof f.lon === 'number' && typeof f.lat === 'number')
      .map((f) => ({
        type: 'Feature',
        properties: { id: f.id, facility_type: f.facility_type },
        geometry: { type: 'Point', coordinates: [f.lon, f.lat] },
      }));
    upsertSource('sc-szo-src', { type: 'FeatureCollection', features: scSzoFeats });

    // Ensure layers exist in clean z-order
    const ensureLayer = (spec: any) => {
      if (!map.getLayer(spec.id)) {
        map.addLayer(spec);
      }
    };

    ensureLayer({
      id: 'territories-fill',
      type: 'fill',
      source: 'territories-src',
      paint: {
        'fill-color': '#0f2947',
        'fill-opacity': territory?.level === 'region' ? 0.52 : 0.14,
      },
    });
    ensureLayer({
      id: 'territories-line',
      type: 'line',
      source: 'territories-src',
      paint: { 'line-color': '#38BDF8', 'line-width': 1.6, 'line-opacity': 0.7 },
    });

    ensureLayer({
      id: 'isochrones-fill',
      type: 'fill',
      source: 'isochrones-src',
      paint: {
        'fill-color': [
          'match',
          ['get', 'minutes'],
          5, '#2DD4BF',
          10, '#14B8A6',
          15, '#0EA5E9',
          '#3B82F6',
        ],
        'fill-opacity': [
          'match',
          ['get', 'minutes'],
          5, 0.24,
          10, 0.17,
          15, 0.12,
          0.07,
        ],
      },
    });

    ensureLayer({
      id: 'quarters-fill',
      type: 'fill',
      source: 'quarters-src',
      paint: {
        'fill-color': ['get', 'color'],
        'fill-opacity': ['case', ['==', ['get', 'selected'], 1], 0.28, 0.08],
      },
    });
    ensureLayer({
      id: 'quarters-line',
      type: 'line',
      source: 'quarters-src',
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 1.2,
        'line-dasharray': [3, 2],
        'line-opacity': 0.55,
      },
    });

    ensureLayer({
      id: 'overload-fill',
      type: 'fill',
      source: 'overload-src',
      paint: {
        'fill-color': '#F43F5E',
        'fill-opacity': 0.18,
      },
    });

    ensureLayer({
      id: 'streets-casing',
      type: 'line',
      source: 'streets-src',
      paint: {
        'line-color': theme === 'daylight' ? '#94A3B8' : '#1E293B',
        'line-width': [
          'case',
          ['==', ['get', 'ftype'], 'regional_link'], 5.2,
          ['==', ['get', 'ftype'], 'sidewalk'], 3.4,
          6.8,
        ],
        'line-opacity': 0.55,
      },
    });

    ensureLayer({
      id: 'streets-line',
      type: 'line',
      source: 'streets-src',
      paint: {
        'line-color': [
          'case',
          ['==', ['get', 'is_planned'], 1], '#F59E0B',
          ['==', ['get', 'ftype'], 'regional_link'], '#0284C7',
          ['==', ['get', 'ftype'], 'sidewalk'], theme === 'daylight' ? '#CBD5E1' : '#64748B',
          theme === 'daylight' ? '#FFFFFF' : '#475569',
        ],
        'line-width': [
          'case',
          ['==', ['get', 'ftype'], 'regional_link'], 3.4,
          ['==', ['get', 'ftype'], 'sidewalk'], 2.4,
          theme === 'daylight' ? 4.8 : 3.4,
        ],
        'line-opacity': 0.92,
      },
    });

    ensureLayer({
      id: 'crossings-line',
      type: 'line',
      source: 'crossings-src',
      paint: {
        'line-color': ['case', ['==', ['get', 'is_planned'], 1], '#F59E0B', theme === 'daylight' ? '#0F172A' : '#E2E8F0'],
        'line-width': 5.0,
        'line-dasharray': [1.2, 1.0],
      },
    });

    ensureLayer({
      id: 'routes-glow',
      type: 'line',
      source: 'routes-src',
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 7.5,
        'line-opacity': 0.22,
      },
    });
    ensureLayer({
      id: 'routes-line',
      type: 'line',
      source: 'routes-src',
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 3.2,
        'line-opacity': 0.95,
      },
    });
    ensureLayer({
      id: 'reverse-routes-line',
      type: 'line',
      source: 'reverse-routes-src',
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 2.5,
        'line-dasharray': [2.2, 1.5],
        'line-opacity': 0.8,
      },
    });

    // Buildings 3D & 2D
    ensureLayer({
      id: 'buildings-2d',
      type: 'fill',
      source: 'buildings-src',
      paint: {
        'fill-color': ['get', 'color'],
        'fill-opacity': 0.78,
        'fill-outline-color': '#94A3B8',
      },
    });
    ensureLayer({
      id: 'buildings-3d',
      type: 'fill-extrusion',
      source: 'buildings-src',
      paint: {
        'fill-extrusion-color': ['get', 'color'],
        'fill-extrusion-height': ['get', 'height'],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 0.88,
      },
    });

    // Schools 3D
    ensureLayer({
      id: 'schools-3d',
      type: 'fill-extrusion',
      source: 'schools-src',
      paint: {
        'fill-extrusion-color': ['get', 'color'],
        'fill-extrusion-height': ['get', 'height'],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 0.95,
      },
    });

    // Bus Stop 3D Shelters & Points
    ensureLayer({
      id: 'stops-3d',
      type: 'fill-extrusion',
      source: 'stops-3d-src',
      paint: {
        'fill-extrusion-color': ['get', 'color'],
        'fill-extrusion-height': ['get', 'height'],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 0.95,
      },
    });
    ensureLayer({
      id: 'stops-circle',
      type: 'circle',
      source: 'stops-points-src',
      paint: {
        'circle-radius': 6,
        'circle-color': ['case', ['==', ['get', 'is_planned'], 1], '#F59E0B', '#14B8A6'],
        'circle-stroke-width': 2,
        'circle-stroke-color': '#0F172A',
      },
    });

    ensureLayer({
      id: 'settlements-circle',
      type: 'circle',
      source: 'settlements-src',
      paint: {
        'circle-radius': 7,
        'circle-color': '#38BDF8',
        'circle-stroke-width': 2,
        'circle-stroke-color': '#0B1324',
      },
    });

    ensureLayer({
      id: 'planned-halo',
      type: 'line',
      source: 'planned-src',
      paint: {
        'line-color': '#F59E0B',
        'line-width': 3.5,
      },
    });

    ensureLayer({
      id: 'active-path-line',
      type: 'line',
      source: 'active-path-src',
      paint: {
        'line-color': '#FBBF24',
        'line-width': 4.2,
        'line-dasharray': [2, 1.2],
      },
    });

    ensureLayer({
      id: 'sc-intercity-line',
      type: 'line',
      source: 'sc-intercity-src',
      paint: {
        'line-color': '#8B5CF6',
        'line-width': 3,
        'line-dasharray': [3, 1.5],
        'line-opacity': 0.85,
      },
    });

    ensureLayer({
      id: 'sc-detours-line',
      type: 'line',
      source: 'sc-detours-src',
      paint: {
        'line-color': '#F59E0B',
        'line-width': 4.5,
        'line-dasharray': [2, 1.2],
      },
    });

    ensureLayer({
      id: 'sc-closures-line',
      type: 'line',
      source: 'sc-closures-src',
      paint: {
        'line-color': '#E11D48',
        'line-width': 6.5,
      },
    });

    ensureLayer({
      id: 'sc-szo-circle',
      type: 'circle',
      source: 'sc-szo-src',
      paint: {
        'circle-radius': 6,
        'circle-color': [
          'match',
          ['get', 'facility_type'],
          'hospital', '#E11D48',
          'tson', '#2563EB',
          '#10B981',
        ],
        'circle-stroke-width': 2,
        'circle-stroke-color': '#FFFFFF',
      },
    });

    ensureLayer({
      id: 'sc-defects-circle',
      type: 'circle',
      source: 'sc-defects-src',
      paint: {
        'circle-radius': 5.5,
        'circle-color': '#F97316',
        'circle-stroke-width': 2,
        'circle-stroke-color': '#0F172A',
      },
    });

    // Toggle layer visibility
    const setVis = (ids: string[], visible: boolean) => {
      const v = visible ? 'visible' : 'none';
      ids.forEach((lid) => {
        if (map.getLayer(lid)) map.setLayoutProperty(lid, 'visibility', v);
      });
    };

    const show3DExtrusions = is3D && !lowDetailMode;
    setVis(['territories-fill'], layers.boundaries && territory?.level === 'region');
    setVis(['territories-line', 'quarters-fill', 'quarters-line'], layers.boundaries);
    setVis(['buildings-3d'], layers.buildings && show3DExtrusions);
    setVis(['buildings-2d'], layers.buildings && !show3DExtrusions);
    setVis(['schools-3d'], layers.schools);
    setVis(['overload-fill'], layers.school_overload);
    setVis(['streets-casing', 'streets-line', 'crossings-line'], layers.streets);
    setVis(['routes-glow', 'routes-line', 'reverse-routes-line', 'stops-circle'], layers.transit);
    setVis(['stops-3d'], layers.transit && show3DExtrusions);
    setVis(['sc-intercity-line'], layers.transit && territory?.level === 'region');
    setVis(['isochrones-fill'], layers.isochrones);
    setVis(['planned-halo'], layers.scenario_changes);
    setVis(['settlements-circle'], territory?.level === 'region');

    // Rebuild collision-aware concise labels (strict non-overlapping + max cap!)
    labelMarkersRef.current.forEach((m) => m.marker.remove());
    labelMarkersRef.current = [];

    const trimText = (txt: string, max = 18) =>
      txt.length > max ? `${txt.slice(0, max - 1)}…` : txt;

    const createLabel = (lon: number, lat: number, text: string, badge: string, minZoom: number, priority: number, cls: string) => {
      const el = document.createElement('div');
      el.className = `pointer-events-none select-none ${cls}`;
      el.innerHTML = `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold shadow-md border whitespace-nowrap">${badge ? `<span class="font-bold">${badge}</span>` : ''}${text}</span>`;
      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([lon, lat])
        .addTo(map);
      labelMarkersRef.current.push({ marker, minZoom, priority });
    };

    const isDayTheme = theme === 'daylight';
    if (territory?.level === 'region') {
      allTerritories
        .filter((t) => t.level === 'district' || t.level === 'city')
        .forEach((t) => {
          createLabel(
            t.center_lon,
            t.center_lat,
            trimText(lang === 'kk' ? t.name_kk : t.name_ru, 20),
            `${t.data_coverage_pct}%`,
            5.5,
            t.id === 'city_kyzylorda' ? 10 : 6,
            isDayTheme
              ? '[&>span]:bg-white/95 [&>span]:text-slate-900 [&>span]:border-sky-500/60'
              : '[&>span]:bg-slate-900/90 [&>span]:text-slate-100 [&>span]:border-sky-500/40'
          );
        });
    } else {
      // Active Road Closure badges (Highest priority)
      (smartCityOverlay?.closures || [])
        .filter((c) => c.status !== 'resolved' && Array.isArray(c.segment_coords) && c.segment_coords.length >= 2)
        .forEach((c) => {
          const mid = c.segment_coords[Math.floor(c.segment_coords.length / 2)];
          if (mid) {
            createLabel(
              mid[0],
              mid[1],
              trimText(lang === 'kk' ? c.street_name_kk : c.street_name_ru, 18),
              '🚧',
              11.0,
              11,
              '[&>span]:bg-rose-600 [&>span]:text-white [&>span]:border-rose-200'
            );
          }
        });

      if (layers.schools) {
        effFeatures
          .filter((f) => f.feature_type === 'school')
          .forEach((s) => {
            const cen = s.properties?.centroid;
            if (!cen) return;
            const sl = schoolLoadMap[s.id];
            const loadTxt = sl ? `${sl.load_pct}%` : (s.properties?.load_pct ? `${s.properties.load_pct}%` : '');
            const isOver = sl?.is_overloaded || (s.properties?.load_pct ?? 0) > 100;
            const isPlan = Boolean(s.properties?.is_planned);
            const rawName = lang === 'kk' ? s.name_kk : s.name_ru;
            const numMatch = rawName.match(/№\s*\d+/);
            const shortSch = numMatch ? `Шк. ${numMatch[0]}` : trimText(rawName, 14);
            const cls = isDayTheme
              ? isPlan
                ? '[&>span]:bg-teal-50/95 [&>span]:text-teal-900 [&>span]:border-teal-500'
                : isOver
                ? '[&>span]:bg-rose-50/95 [&>span]:text-rose-900 [&>span]:border-rose-500'
                : '[&>span]:bg-emerald-50/95 [&>span]:text-emerald-900 [&>span]:border-emerald-500'
              : isPlan
              ? '[&>span]:bg-teal-950/90 [&>span]:text-teal-200 [&>span]:border-teal-400/70'
              : isOver
              ? '[&>span]:bg-rose-950/90 [&>span]:text-rose-200 [&>span]:border-rose-400/70'
              : '[&>span]:bg-slate-900/90 [&>span]:text-emerald-200 [&>span]:border-emerald-400/60';
            createLabel(
              cen[0],
              cen[1],
              shortSch,
              loadTxt,
              territory?.level === 'city' ? 12.0 : 13.6,
              9,
              cls
            );
          });
      }

      if (layers.buildings) {
        effFeatures
          .filter((f) => f.feature_type === 'building' && f.properties?.category && f.properties?.centroid)
          .forEach((b) => {
            const cen = b.properties.centroid;
            const cat = b.properties.category;
            const icon = cat === 'hospital' ? '🏥' : cat === 'university' ? '🎓' : cat === 'tson' ? '🏛' : cat === 'station' ? '🚆' : '🏢';
            createLabel(
              cen[0],
              cen[1],
              trimText(lang === 'kk' ? b.name_kk : b.name_ru, 18),
              icon,
              12.8,
              7,
              isDayTheme
                ? '[&>span]:bg-white/95 [&>span]:text-slate-800 [&>span]:border-slate-300'
                : '[&>span]:bg-slate-900/90 [&>span]:text-slate-100 [&>span]:border-slate-600'
            );
          });
      }

      if (layers.boundaries) {
        effFeatures
          .filter((f) => f.feature_type === 'quarter' && f.properties?.center)
          .forEach((q) => {
            const [cx, cy] = q.properties.center;
            createLabel(
              cx,
              cy,
              trimText(lang === 'kk' ? q.name_kk : q.name_ru, 18),
              '',
              territory?.level === 'city' ? 11.8 : 14.0,
              6,
              isDayTheme
                ? '[&>span]:bg-sky-50/90 [&>span]:text-sky-900 [&>span]:border-sky-300'
                : '[&>span]:bg-slate-900/80 [&>span]:text-sky-200 [&>span]:border-sky-400/30'
            );
          });
      }

      if (layers.transit) {
        effFeatures
          .filter((f) => f.feature_type === 'bus_stop')
          .forEach((st) => {
            const [sx, sy] = st.geometry.coordinates;
            createLabel(
              sx,
              sy,
              trimText((lang === 'kk' ? st.name_kk : st.name_ru).replace(/^Ост\.\s*/, ''), 16),
              '🚏',
              15.2,
              4,
              isDayTheme
                ? '[&>span]:bg-white/95 [&>span]:text-teal-900 [&>span]:border-teal-400'
                : '[&>span]:bg-slate-950/90 [&>span]:text-teal-200 [&>span]:border-teal-500/40'
            );
          });
      }
    }

    const updateLabelCollisions = () => {
      const zoom = map.getZoom();
      const canvasRect = map.getCanvas().getBoundingClientRect();
      const placedBoxes: { x1: number; y1: number; x2: number; y2: number }[] = [];
      const sorted = [...labelMarkersRef.current].sort((a, b) => b.priority - a.priority);
      const maxLabels = zoom >= 14.5 ? 14 : 10;
      let shownCount = 0;

      sorted.forEach(({ marker, minZoom }) => {
        const el = marker.getElement();
        if (zoom < minZoom || shownCount >= maxLabels) {
          el.style.display = 'none';
          return;
        }
        const pt = map.project(marker.getLngLat());
        if (pt.x < 24 || pt.x > canvasRect.width - 24 || pt.y < 36 || pt.y > canvasRect.height - 24) {
          el.style.display = 'none';
          return;
        }
        el.style.display = 'block';
        const pillRect = el.firstElementChild?.getBoundingClientRect();
        const w = Math.max(115, (pillRect?.width || 140) + 18);
        const h = (pillRect?.height || 24) + 10;
        const box = { x1: pt.x - w / 2, y1: pt.y - h, x2: pt.x + w / 2, y2: pt.y };
        const overlaps = placedBoxes.some(
          (b) => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2)
        );
        if (overlaps) {
          el.style.display = 'none';
        } else {
          placedBoxes.push(box);
          shownCount += 1;
        }
      });
    };

    let visibleBusFn: (() => void) | null = null;
    const handleViewportUpdate = () => {
      updateLabelCollisions();
      if (visibleBusFn) visibleBusFn();
    };

    // Setup animated bus markers along routes (per direction!)
    busMarkersRef.current.forEach((b) => b.marker.remove());
    busMarkersRef.current = [];
    if (layers.transit && territory?.level !== 'region') {
      effFeatures
        .filter((f) => f.feature_type === 'bus_route')
        .forEach((r) => {
          const dirs = r.properties?.directions;
          const fwdCoords = dirs?.forward?.coordinates || r.geometry.coordinates;
          const revCoords = dirs?.reverse?.coordinates || [...fwdCoords].reverse();
          const rNum = r.properties?.route_number || '7';
          const headway = Number(r.properties?.headway_min || 10);

          const addBus = (coords: number[][], dir: 'forward' | 'reverse', bgCls: string, arrow: string) => {
            const el = document.createElement('div');
            el.className = 'pointer-events-none';
            el.style.display = 'none';
            el.innerHTML = `<div class="px-1 py-0.5 rounded ${bgCls} text-slate-950 font-bold text-[9px] shadow border border-white/80 flex items-center gap-0.5"><span>🚌</span><span>${rNum}${arrow}</span></div>`;
            const marker = new maplibregl.Marker({ element: el })
              .setLngLat([coords[0][0], coords[0][1]] as [number, number])
              .addTo(map);
            busMarkersRef.current.push({ marker, routeId: r.id, coords, headway, dir });
          };

          if (routeDirection === 'forward' || routeDirection === 'both') {
            addBus(fwdCoords, 'forward', 'bg-teal-400', '→');
          }
          if (routeDirection === 'reverse' || routeDirection === 'both') {
            addBus(revCoords, 'reverse', 'bg-sky-400', '←');
          }
        });
    }

    visibleBusFn = () => {
      const z = map.getZoom();
      const boxes: { x1: number; y1: number; x2: number; y2: number }[] = [];
      const rect = map.getCanvas().getBoundingClientRect();
      let cnt = 0;
      busMarkersRef.current.forEach((b) => {
        const el = b.marker.getElement();
        if (z < 13.3 || cnt >= 8) {
          el.style.display = 'none';
          return;
        }
        const pt = map.project(b.marker.getLngLat());
        if (pt.x < 20 || pt.x > rect.width - 20 || pt.y < 20 || pt.y > rect.height - 20) {
          el.style.display = 'none';
          return;
        }
        const box = { x1: pt.x - 30, y1: pt.y - 16, x2: pt.x + 30, y2: pt.y + 16 };
        if (boxes.some((bx) => !(box.x2 < bx.x1 || box.x1 > bx.x2 || box.y2 < bx.y1 || box.y1 > bx.y2))) {
          el.style.display = 'none';
        } else {
          boxes.push(box);
          el.style.display = 'block';
          cnt += 1;
        }
      });
    };

    handleViewportUpdate();
    map.on('move', handleViewportUpdate);
    map.on('zoom', handleViewportUpdate);

    return () => {
      map.off('move', handleViewportUpdate);
      map.off('zoom', handleViewportUpdate);
    };
  }, [
    mapLoaded,
    features,
    scenario,
    layers,
    is3D,
    lowDetailMode,
    selectedFeatureId,
    activePathCoords,
    territory,
    allTerritories,
    lang,
    routeDirection,
    theme,
    cityOverlayFeatures,
    smartCityOverlay,
  ]);

  // 4. Sync bus & pedestrian positions with timelineMin (one-way directional progress!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    const zoom = map.getZoom();
    const busBoxes: { x1: number; y1: number; x2: number; y2: number }[] = [];
    const canvasRect = map.getCanvas().getBoundingClientRect();
    let shownBuses = 0;

    busMarkersRef.current.forEach((b, idx) => {
      const el = b.marker.getElement();
      if (zoom < 13.3 || shownBuses >= 8) {
        el.style.display = 'none';
        return;
      }
      const cycleMin = b.headway;
      const offset = b.dir === 'reverse' ? cycleMin * 0.5 : 0;
      const frac = (((timelineMin + idx * 2.7 + offset) % cycleMin) / cycleMin);
      const pos = interpolateLine(b.coords, frac);
      b.marker.setLngLat(pos);

      const pt = map.project(pos);
      if (pt.x < 20 || pt.x > canvasRect.width - 20 || pt.y < 20 || pt.y > canvasRect.height - 20) {
        el.style.display = 'none';
        return;
      }
      const box = { x1: pt.x - 28, y1: pt.y - 14, x2: pt.x + 28, y2: pt.y + 14 };
      const collides = busBoxes.some(
        (bx) => !(box.x2 < bx.x1 || box.x1 > bx.x2 || box.y2 < bx.y1 || box.y1 > bx.y2)
      );
      if (collides) {
        el.style.display = 'none';
      } else {
        busBoxes.push(box);
        el.style.display = 'block';
        shownBuses += 1;
      }
    });

    // Pedestrian along activePathCoords
    pedMarkerRef.current?.remove();
    pedMarkerRef.current = null;
    if (activePathCoords && activePathCoords.length >= 2 && !lowDetailMode) {
      const el = document.createElement('div');
      el.className = 'pointer-events-none';
      el.innerHTML = `<div class="w-4 h-4 rounded-full bg-amber-400 border-2 border-slate-950 shadow-lg flex items-center justify-center text-[9px]">🚶</div>`;
      const frac = ((timelineMin * 1.5) % 10) / 10;
      const pos = interpolateLine(activePathCoords, frac);
      pedMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat(pos)
        .addTo(map);
    }
  }, [timelineMin, timelinePlaying, activePathCoords, mapLoaded, lowDetailMode]);

  return (
    <div className="relative w-full h-full">
      <div
        ref={containerRef}
        className={`w-full h-full ${pickCoordinateMode ? 'cursor-crosshair' : 'cursor-grab'}`}
      />
      {pickCoordinateMode && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-full bg-amber-500 text-slate-950 font-semibold text-xs shadow-xl animate-pulse">
          {lang === 'kk'
            ? 'Координат таңдау үшін картаны басыңыз'
            : 'Кликните на карту для размещения объекта'}
        </div>
      )}
    </div>
  );
};
