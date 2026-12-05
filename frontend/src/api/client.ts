import {
  Territory,
  SpatialFeature,
  Scenario,
  DatasetSource,
  UserAccount,
  ScenarioChange,
} from '../types';
import { staticRequest } from './staticEngine';

const API_BASE = '/api';

const IS_STATIC_HOST =
  typeof window !== 'undefined' &&
  !['localhost', '127.0.0.1'].includes(window.location.hostname);

let currentUserId = localStorage.getItem('qt_user_id') || 'analyst_1';

export function setApiUserId(userId: string) {
  currentUserId = userId;
  localStorage.setItem('qt_user_id', userId);
}

export function getApiUserId(): string {
  return currentUserId;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (IS_STATIC_HOST) {
    return staticRequest<T>(path, init, currentUserId);
  }
  const headers = new Headers(init.headers || {});
  headers.set('X-User-Id', currentUserId);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  try {
    const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const err = await res.json();
        msg = err.detail || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return res.json();
  } catch (err: any) {
    // Fallback cleanly if backend isn't running locally during static preview
    if (err?.message === 'Failed to fetch' || err?.name === 'TypeError') {
      return staticRequest<T>(path, init, currentUserId);
    }
    throw err;
  }
}

export const api = {
  getMe: () => request<UserAccount>('/auth/me'),
  getDemoAccounts: () => request<UserAccount[]>('/auth/demo-accounts'),
  getPreferences: () => request<any>('/preferences'),
  updatePreferences: (data: any) =>
    request<any>('/preferences', { method: 'PUT', body: JSON.stringify(data) }),

  getTerritories: (params?: Record<string, string | number | boolean>) => {
    const qs = params
      ? '?' +
        Object.entries(params)
          .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
          .join('&')
      : '';
    return request<Territory[]>(`/territories${qs}`);
  },
  getTerritoryDetail: (id: string) =>
    request<{ territory: Territory; datasets: DatasetSource[] }>(`/territories/${id}`),
  getTerritoryFeatures: (id: string) =>
    request<{ territory_id: string; count: number; features: SpatialFeature[] }>(
      `/territories/${id}/features`
    ),
  searchFeatures: (q: string, territoryId?: string) =>
    request<SpatialFeature[]>(
      `/search?q=${encodeURIComponent(q)}${
        territoryId ? `&territory_id=${encodeURIComponent(territoryId)}` : ''
      }`
    ),
  getDatasets: (territoryId?: string) =>
    request<DatasetSource[]>(
      `/datasets${territoryId ? `?territory_id=${encodeURIComponent(territoryId)}` : ''}`
    ),
  getDirectory: (
    featureType: 'school' | 'street' | 'bus_route' | 'building' | 'bus_stop',
    territoryId?: string
  ) =>
    request<SpatialFeature[]>(
      `/directory?feature_type=${featureType}${
        territoryId ? `&territory_id=${encodeURIComponent(territoryId)}` : ''
      }`
    ),

  getScenarios: (territoryId?: string) =>
    request<Scenario[]>(
      `/scenarios${territoryId ? `?territory_id=${encodeURIComponent(territoryId)}` : ''}`
    ),
  getScenario: (id: string) => request<Scenario>(`/scenarios/${id}`),
  createScenario: (payload: {
    territory_id: string;
    name_ru: string;
    name_kk?: string;
    description_ru?: string;
    description_kk?: string;
    changes: ScenarioChange[];
    parameters?: Record<string, any>;
  }) => request<Scenario>('/scenarios', { method: 'POST', body: JSON.stringify(payload) }),

  updateScenario: (
    id: string,
    payload: {
      name_ru?: string;
      name_kk?: string;
      changes?: ScenarioChange[];
      parameters?: Record<string, any>;
      note_ru?: string;
      note_kk?: string;
    }
  ) => request<Scenario>(`/scenarios/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  recalculateScenario: (id: string) =>
    request<Scenario>(`/scenarios/${id}/calculate`, { method: 'POST' }),

  duplicateScenario: (id: string, name_ru?: string, name_kk?: string) =>
    request<Scenario>(`/scenarios/${id}/duplicate`, {
      method: 'POST',
      body: JSON.stringify({ name_ru, name_kk }),
    }),

  revertVersion: (scenarioId: string, versionId: string) =>
    request<Scenario>(`/scenarios/${scenarioId}/revert/${versionId}`, { method: 'POST' }),

  publishScenario: (scenarioId: string, is_published: boolean) =>
    request<Scenario>(`/scenarios/${scenarioId}/publish`, {
      method: 'POST',
      body: JSON.stringify({ is_published }),
    }),

  deleteScenario: (scenarioId: string) =>
    request<{ deleted: boolean }>(`/scenarios/${scenarioId}`, { method: 'DELETE' }),

  compareScenarios: (scenarioIds: string[]) =>
    request<any>('/scenarios/compare', {
      method: 'POST',
      body: JSON.stringify({ scenario_ids: scenarioIds }),
    }),

  routingPreview: (scenarioId: string, lon: number, lat: number) =>
    request<any>(`/scenarios/${scenarioId}/routing-preview?lon=${lon}&lat=${lat}`),

  runForecast: (payload: {
    territory_id: string;
    current_capacity: number;
    housing_growth_units_per_yr: number;
    demographic_multiplier: number;
    horizon_years: number;
  }) => request<any>('/ai/forecast', { method: 'POST', body: JSON.stringify(payload) }),

  askAssistant: (query: string, scenario_id: string, language: string) =>
    request<any>('/ai/assistant', {
      method: 'POST',
      body: JSON.stringify({ query, scenario_id, language }),
    }),

  importDataset: (payload: any) =>
    request<any>('/import', { method: 'POST', body: JSON.stringify(payload) }),

  getUsers: () => request<UserAccount[]>('/admin/users'),
  createUser: (payload: { username: string; full_name_ru: string; full_name_kk: string; role: string }) =>
    request<UserAccount>('/admin/users', { method: 'POST', body: JSON.stringify(payload) }),
  updateUserRole: (userId: string, role: string) =>
    request<any>(`/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  getAuditLogs: () => request<any[]>('/admin/audit'),

  getCsvExportUrl: (scenarioId: string, lang: string) =>
    `${API_BASE}/export/scenario/${encodeURIComponent(scenarioId)}/csv?lang=${lang}`,

  // Smart City Modules 1, 2, 3
  getSmartCityOverview: () => request<any>('/smart-city/overview'),
  getDefects: () => request<any>('/smart-city/defects'),
  submitDefect: (payload: {
    lon: number;
    lat: number;
    address_ru: string;
    address_kk?: string;
    description: string;
    language: string;
    photo_data?: string | null;
  }) => request<any>('/smart-city/defects', { method: 'POST', body: JSON.stringify(payload) }),
  mergeIncident: (payload: {
    report_ids: string[];
    title_ru?: string;
    title_kk?: string;
    priority?: string;
    assigned_crew?: string;
  }) => request<any>('/smart-city/incidents/merge', { method: 'POST', body: JSON.stringify(payload) }),
  updateIncidentStatus: (incidentId: string, status: string, assigned_crew?: string) =>
    request<any>(`/smart-city/incidents/${incidentId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, assigned_crew }),
    }),

  getAuylBusAnalytics: (dayOfWeek = 'tuesday') =>
    request<any>(`/smart-city/auylbus/analytics?day_of_week=${encodeURIComponent(dayOfWeek)}`),
  createPassengerRequest: (payload: {
    route_id: string;
    day_of_week: string;
    target_arrival_time: string;
    passengers_count: number;
  }) => request<any>('/smart-city/auylbus/requests', { method: 'POST', body: JSON.stringify(payload) }),
  approveAuylBusSchedule: (routeId: string, departures: string[]) =>
    request<any>(`/smart-city/auylbus/routes/${routeId}/approve-schedule`, {
      method: 'POST',
      body: JSON.stringify({ departures }),
    }),

  getJolImpact: () => request<any>('/smart-city/jolimpact'),
  createRoadClosure: (payload: {
    road_segment_id: string;
    road_name_ru: string;
    road_name_kk?: string;
    reason_ru: string;
    reason_kk?: string;
    lon: number;
    lat: number;
    start_time: string;
    end_time: string;
    detour_available: boolean;
    detour_extra_min: number;
    incident_id?: string | null;
  }) => request<any>('/smart-city/closures', { method: 'POST', body: JSON.stringify(payload) }),
  confirmClosureMitigation: (closureId: string, mitigationCode: 'early_departure' | 'temp_stop') =>
    request<any>(`/smart-city/closures/${closureId}/confirm-mitigation`, {
      method: 'POST',
      body: JSON.stringify({ mitigation_code: mitigationCode }),
    }),
  resolveRoadClosure: (closureId: string) =>
    request<any>(`/smart-city/closures/${closureId}/resolve`, { method: 'PATCH' }),
};
