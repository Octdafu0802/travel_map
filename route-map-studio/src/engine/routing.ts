import type { LngLat, RouteMode, TransitOption, TransitPreference } from '../types';
import { decodeEncodedPolyline, polylineLengthKm } from './distance';

export interface RouteFetchResult {
  coords: LngLat[];
  distanceKm: number;
  transitSummary?: string;
  transitOptions?: TransitOption[];
  selectedTransitOptionId?: string;
  source: 'transitous' | 'brouter-rail' | 'osrm-foot' | 'osrm-car' | 'mapbox' | 'fallback';
  error?: string;
}

const routeCache = new Map<string, RouteFetchResult>();

function makeCacheKey(
  mode: RouteMode,
  points: LngLat[],
  hasMapbox: boolean,
  transitPreference: TransitPreference = 'all'
): string {
  const prefTag = mode === 'transit' ? `:${transitPreference}` : '';
  return `${mode}${prefTag}:${hasMapbox ? 'mb' : 'oss'}:${points
    .map((p) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`)
    .join(';')}`;
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = 12000,
  headers?: Record<string, string>
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal, headers });
  } finally {
    window.clearTimeout(timer);
  }
}

function getTransitModesParam(preference: TransitPreference): string {
  switch (preference) {
    case 'rail':
      return '&transitModes=RAIL,SUBWAY,TRAM,REGIONAL_RAIL,LONG_DISTANCE,FUNICULAR,CABLE_CAR';
    case 'bus':
      return '&transitModes=BUS,COACH';
    case 'ferry':
      return '&transitModes=FERRY';
    case 'all':
    default:
      return '';
  }
}

/**
 * Estimate a daytime departure timestamp (approx 10:00 local solar time on the
 * current or next day) so planning a trip at night still returns normal daytime
 * subway, bus, and ferry options rather than night-only services.
 */
function buildDaytimeIso(lng: number): string {
  const offsetHours = Math.round(lng / 15);
  const now = new Date();
  const utcDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 10 - offsetHours, 0, 0);
  // Pick a timestamp close to "now" (within 24h) so it stays inside active GTFS feeds
  let targetMs = utcDay;
  if (targetMs < now.getTime() - 12 * 3600 * 1000) {
    targetMs += 24 * 3600 * 1000;
  } else if (targetMs > now.getTime() + 24 * 3600 * 1000) {
    targetMs -= 24 * 3600 * 1000;
  }
  return new Date(targetMs).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function normalizeRouteLabel(leg: any): string {
  const shortName = leg.routeShortName ? String(leg.routeShortName).trim() : '';
  if (shortName) return shortName;
  const longName = leg.routeLongName ? String(leg.routeLongName).trim() : '';
  if (longName) {
    return longName.length > 22 ? `${longName.slice(0, 21)}…` : longName;
  }
  return String(leg.mode || 'TRANSIT');
}

function parseTransitousItineraries(itineraries: any[]): TransitOption[] {
  const bySignature = new Map<string, TransitOption>();
  const walkOnlyCandidates: TransitOption[] = [];

  for (let i = 0; i < itineraries.length; i++) {
    const it = itineraries[i];
    const legs: any[] = it?.legs || [];
    const coords: LngLat[] = [];
    const summaryLabels: string[] = [];
    const modeSet: string[] = [];
    const sigParts: string[] = [];

    for (const leg of legs) {
      const mode = String(leg.mode || '');
      if (mode && mode !== 'WALK') {
        const label = normalizeRouteLabel(leg);
        sigParts.push(`${mode}:${label}`);
        if (!summaryLabels.includes(label)) summaryLabels.push(label);
        if (!modeSet.includes(mode)) modeSet.push(mode);
      }

      const geom = leg.legGeometry;
      if (geom?.points) {
        const decoded = decodeEncodedPolyline(geom.points, geom.precision ?? 7);
        for (const pt of decoded) {
          if (
            coords.length === 0 ||
            Math.abs(coords[coords.length - 1][0] - pt[0]) > 1e-6 ||
            Math.abs(coords[coords.length - 1][1] - pt[1]) > 1e-6
          ) {
            coords.push(pt);
          }
        }
      }
    }

    if (coords.length < 2) continue;

    const durationSec = typeof it.duration === 'number' ? it.duration : 0;
    const durationMin = Math.max(1, Math.round(durationSec / 60));
    const transitLegCount = sigParts.length;
    const transfers =
      typeof it.transfers === 'number' ? it.transfers : Math.max(0, transitLegCount - 1);
    const distanceKm = polylineLengthKm(coords);

    if (transitLegCount === 0) {
      walkOnlyCandidates.push({
        id: `walk-${i}`,
        summary: '步行直达',
        modes: ['WALK'],
        durationMin,
        transfers: 0,
        distanceKm,
        coords,
      });
      continue;
    }

    const sig = sigParts.join('>');
    const option: TransitOption = {
      id: `opt-${sig}`,
      summary: summaryLabels.slice(0, 3).join(' · '),
      modes: modeSet,
      durationMin,
      transfers,
      distanceKm,
      coords,
    };

    const existing = bySignature.get(sig);
    if (!existing || option.durationMin < existing.durationMin) {
      bySignature.set(sig, option);
    }
  }

  const deduped = Array.from(bySignature.values()).sort((a, b) => {
    if (a.durationMin !== b.durationMin) return a.durationMin - b.durationMin;
    if (a.transfers !== b.transfers) return a.transfers - b.transfers;
    return a.distanceKm - b.distanceKm;
  });

  if (deduped.length > 0) {
    return deduped.slice(0, 8);
  }
  return walkOnlyCandidates.slice(0, 1);
}

/**
 * 1. Transitous MOTIS Public Transit Router (Global GTFS: HK MTR/Bus/Ferry, Japan, Europe, etc.)
 * Returns deduplicated candidate itineraries so users can manually choose/modify the exact transit route.
 */
async function fetchTransitousLegOptions(
  from: LngLat,
  to: LngLat,
  preference: TransitPreference
): Promise<TransitOption[]> {
  const modeParam = getTransitModesParam(preference);
  const baseUrl = `https://api.transitous.org/api/v1/plan?fromPlace=${from[1].toFixed(
    6
  )},${from[0].toFixed(6)}&toPlace=${to[1].toFixed(6)},${to[0].toFixed(
    6
  )}&numItineraries=10${modeParam}`;

  const daytimeIso = buildDaytimeIso(from[0]);
  const urls = [`${baseUrl}&time=${encodeURIComponent(daytimeIso)}`, baseUrl];

  for (const url of urls) {
    try {
      const res = await fetchWithTimeout(url, 11000);
      if (!res.ok) continue;
      const data = await res.json();
      const itineraries: any[] = data?.itineraries ?? [];
      if (itineraries.length === 0) continue;
      const options = parseTransitousItineraries(itineraries);
      if (options.length > 0) return options;
    } catch {
      // try fallback url without explicit time
    }
  }

  return [];
}

async function fetchTransitousRoute(
  waypoints: LngLat[],
  preference: TransitPreference
): Promise<RouteFetchResult | null> {
  // Direct A -> B: preserve full list of candidate itineraries for manual selection
  if (waypoints.length === 2) {
    const options = await fetchTransitousLegOptions(waypoints[0], waypoints[1], preference);
    if (options.length === 0) return null;
    const best = options[0];
    return {
      coords: best.coords,
      distanceKm: best.distanceKm,
      transitSummary: best.summary,
      transitOptions: options,
      selectedTransitOptionId: best.id,
      source: 'transitous',
    };
  }

  // Multi-waypoint transit route (with user-inserted viaPoints): chain consecutive legs
  const allCoords: LngLat[] = [];
  const allLabels: string[] = [];

  for (let i = 0; i < waypoints.length - 1; i++) {
    const options = await fetchTransitousLegOptions(waypoints[i], waypoints[i + 1], preference);
    if (options.length === 0) return null;
    const best = options[0];
    const segCoords = [...best.coords];
    if (allCoords.length > 0) segCoords.shift();
    allCoords.push(...segCoords);
    for (const part of best.summary.split(' · ')) {
      if (part && !allLabels.includes(part)) allLabels.push(part);
    }
  }

  if (allCoords.length < 2) return null;
  return {
    coords: allCoords,
    distanceKm: polylineLengthKm(allCoords),
    transitSummary: allLabels.length > 0 ? allLabels.slice(0, 3).join(' · ') : undefined,
    source: 'transitous',
  };
}

/**
 * 2. BRouter Rail Profile (Pure OSM Railway / Subway / Tram / Funicular track routing!)
 */
async function fetchBRouterRail(waypoints: LngLat[]): Promise<RouteFetchResult | null> {
  const lonlats = waypoints.map((p) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`).join('|');
  const url = `https://brouter.de/brouter?lonlats=${encodeURIComponent(
    lonlats
  )}&profile=rail&alternativeidx=0&format=geojson`;

  try {
    const res = await fetchWithTimeout(url, 12000);
    if (!res.ok) return null;
    const data = await res.json();
    const raw: any[] | undefined = data?.features?.[0]?.geometry?.coordinates;
    if (!raw || raw.length < 2) return null;
    const coords: LngLat[] = raw.map((c) => [Number(c[0]), Number(c[1])]);
    return {
      coords,
      distanceKm: polylineLengthKm(coords),
      transitSummary: 'Rail',
      source: 'brouter-rail',
    };
  } catch {
    return null;
  }
}

/**
 * 3. OSRM / Mapbox Walking or Driving Router
 */
async function fetchOsrmOrMapbox(
  waypoints: LngLat[],
  profile: 'driving' | 'walking',
  mapboxToken?: string
): Promise<RouteFetchResult | null> {
  const coordStr = waypoints.map((p) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`).join(';');
  const useMapbox = Boolean(mapboxToken && mapboxToken.trim().startsWith('pk.'));

  if (useMapbox) {
    try {
      const mbProfile = profile === 'walking' ? 'walking' : 'driving';
      const url = `https://api.mapbox.com/directions/v5/mapbox/${mbProfile}/${coordStr}?geometries=geojson&overview=full&access_token=${encodeURIComponent(
        mapboxToken!.trim()
      )}`;
      const res = await fetchWithTimeout(url, 10000);
      if (res.ok) {
        const data = await res.json();
        const coords: LngLat[] | undefined = data?.routes?.[0]?.geometry?.coordinates;
        if (coords && coords.length >= 2) {
          return {
            coords,
            distanceKm: polylineLengthKm(coords),
            source: 'mapbox',
          };
        }
      }
    } catch {
      // fall through to OSRM
    }
  }

  const endpoints =
    profile === 'walking'
      ? [
          `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${coordStr}?overview=full&geometries=geojson`,
          `https://router.project-osrm.org/route/v1/foot/${coordStr}?overview=full&geometries=geojson`,
        ]
      : [
          `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`,
          `https://routing.openstreetmap.de/routed-car/route/v1/driving/${coordStr}?overview=full&geometries=geojson`,
        ];

  for (const url of endpoints) {
    try {
      const res = await fetchWithTimeout(url, 11000);
      if (!res.ok) continue;
      const data = await res.json();
      const coords: LngLat[] | undefined = data?.routes?.[0]?.geometry?.coordinates;
      if (coords && coords.length >= 2) {
        return {
          coords,
          distanceKm: polylineLengthKm(coords),
          source: profile === 'walking' ? 'osrm-foot' : 'osrm-car',
        };
      }
    } catch {
      // try next
    }
  }

  return null;
}

/**
 * Fetch candidate public transit options only (for on-demand browsing in inspector).
 */
export async function fetchTransitCandidateOptions(
  waypoints: LngLat[],
  preference: TransitPreference = 'all'
): Promise<TransitOption[]> {
  if (waypoints.length !== 2) return [];
  return fetchTransitousLegOptions(waypoints[0], waypoints[1], preference);
}

/**
 * Unified Multi-Modal Route Fetcher:
 * - 'transit': Global Public Transit (Subway/MTR/Bus/Ferry/Tram via Transitous MOTIS -> BRouter Rail -> OSRM Car)
 * - 'rail': Pure Railway / MTR / Shinkansen / Tram tracks (BRouter Rail -> Transitous Rail-only -> OSRM Car)
 * - 'walking': City Stroll / Pedestrian Footbridges / Trails (OSRM Foot / Mapbox Walking)
 * - 'road': Driving / Highway (Mapbox / OSRM Driving)
 * - 'free-curve': Direct organic Bezier arc (ferries, flights, manual styling)
 */
export async function fetchMultiModalRoute(
  mode: RouteMode,
  waypoints: LngLat[],
  mapboxToken?: string,
  transitPreference: TransitPreference = 'all'
): Promise<RouteFetchResult> {
  if (waypoints.length < 2) {
    return { coords: waypoints, distanceKm: 0, source: 'fallback' };
  }

  if (mode === 'free-curve') {
    return {
      coords: waypoints,
      distanceKm: polylineLengthKm(waypoints),
      source: 'fallback',
    };
  }

  const hasMapbox = Boolean(mapboxToken && mapboxToken.trim().startsWith('pk.'));
  const cacheKey = makeCacheKey(mode, waypoints, hasMapbox, transitPreference);
  const cached = routeCache.get(cacheKey);
  if (cached) return cached;

  let result: RouteFetchResult | null = null;

  if (mode === 'transit') {
    result = await fetchTransitousRoute(waypoints, transitPreference);
    if (!result && (transitPreference === 'all' || transitPreference === 'rail')) {
      result = await fetchBRouterRail(waypoints);
    }
    if (!result && transitPreference !== 'ferry') {
      const fallback = await fetchOsrmOrMapbox(waypoints, 'driving', mapboxToken);
      if (fallback) {
        result = {
          ...fallback,
          transitOptions: [],
          error:
            transitPreference === 'all'
              ? '该区域暂无实时公交数据，已回退沿道路贴合（可双击路线插点或切换交通模式）'
              : '未找到该类型的实时班次，已回退沿道路贴合（可切换偏好或手动改道）',
        };
      }
    }
    if (!result && transitPreference === 'ferry') {
      result = {
        coords: waypoints,
        distanceKm: polylineLengthKm(waypoints),
        transitOptions: [],
        source: 'fallback',
        error: '未查到直达渡轮班次，已用曲线连接（也可切到「渡轮/弧线」调整弯曲度）',
      };
    }
  } else if (mode === 'rail') {
    result = await fetchBRouterRail(waypoints);
    if (!result) result = await fetchTransitousRoute(waypoints, 'rail');
    if (!result) {
      const fallback = await fetchOsrmOrMapbox(waypoints, 'driving', mapboxToken);
      if (fallback) {
        result = { ...fallback, error: '未匹配到连续铁轨，已沿干道生成平滑轨迹' };
      }
    }
  } else if (mode === 'walking') {
    result = await fetchOsrmOrMapbox(waypoints, 'walking', mapboxToken);
    if (!result) result = await fetchOsrmOrMapbox(waypoints, 'driving', mapboxToken);
  } else {
    result = await fetchOsrmOrMapbox(waypoints, 'driving', mapboxToken);
  }

  if (!result) {
    result = {
      coords: waypoints,
      distanceKm: polylineLengthKm(waypoints),
      transitOptions: mode === 'transit' ? [] : undefined,
      source: 'fallback',
      error: '在线寻路暂不可用，已使用平滑曲线连接',
    };
  }

  routeCache.set(cacheKey, result);
  return result;
}
