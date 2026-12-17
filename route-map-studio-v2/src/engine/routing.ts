import type { LngLat, RouteMode } from '../types';
import { decodeEncodedPolyline, polylineLengthKm } from './distance';

export interface RouteFetchResult {
  coords: LngLat[];
  distanceKm: number;
  transitSummary?: string;
  source: 'transitous' | 'brouter-rail' | 'osrm-foot' | 'osrm-car' | 'mapbox' | 'fallback';
  error?: string;
}

const routeCache = new Map<string, RouteFetchResult>();

function makeCacheKey(mode: RouteMode, points: LngLat[], hasMapbox: boolean): string {
  return `${mode}:${hasMapbox ? 'mb' : 'oss'}:${points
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

/**
 * 1. Transitous MOTIS Public Transit Router (Global GTFS: HK MTR/Bus/Ferry, Japan, Europe, etc.)
 * Handles multi-segment waypoints by chaining consecutive pairs.
 */
async function fetchTransitousLeg(
  from: LngLat,
  to: LngLat,
  railOnly: boolean
): Promise<{ coords: LngLat[]; summary: string[] } | null> {
  const modeParam = railOnly
    ? '&transitModes=RAIL,SUBWAY,TRAM,REGIONAL_RAIL,LONG_DISTANCE,FUNICULAR,CABLE_CAR'
    : '';
  // Use a midday local-ish window? Default current/next schedule works well; request 3 itineraries & pick shortest/cleanest transit leg
  const url = `https://api.transitous.org/api/v1/plan?fromPlace=${from[1].toFixed(
    6
  )},${from[0].toFixed(6)}&toPlace=${to[1].toFixed(6)},${to[0].toFixed(
    6
  )}&numItineraries=3${modeParam}`;

  try {
    const res = await fetchWithTimeout(url, 11000);
    if (!res.ok) return null;
    const data = await res.json();
    const itineraries: any[] = data?.itineraries ?? [];
    if (itineraries.length === 0) return null;

    // Prefer an itinerary that actually includes a transit leg over pure walking
    const best =
      itineraries.find((it) =>
        (it.legs || []).some((l: any) => l.mode && l.mode !== 'WALK')
      ) ?? itineraries[0];

    const coords: LngLat[] = [];
    const summarySet: string[] = [];

    for (const leg of best.legs || []) {
      const mode = String(leg.mode || '');
      const shortName = leg.routeShortName ? String(leg.routeShortName).trim() : '';
      if (mode && mode !== 'WALK') {
        const label = shortName || mode;
        if (!summarySet.includes(label)) summarySet.push(label);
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

    if (coords.length < 2) return null;
    return { coords, summary: summarySet };
  } catch {
    return null;
  }
}

async function fetchTransitousRoute(
  waypoints: LngLat[],
  railOnly: boolean
): Promise<RouteFetchResult | null> {
  const allCoords: LngLat[] = [];
  const allLabels: string[] = [];

  for (let i = 0; i < waypoints.length - 1; i++) {
    const leg = await fetchTransitousLeg(waypoints[i], waypoints[i + 1], railOnly);
    if (!leg) return null;
    if (allCoords.length > 0) leg.coords.shift();
    allCoords.push(...leg.coords);
    for (const lbl of leg.summary) {
      if (!allLabels.includes(lbl)) allLabels.push(lbl);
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
  mapboxToken?: string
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
  const cacheKey = makeCacheKey(mode, waypoints, hasMapbox);
  const cached = routeCache.get(cacheKey);
  if (cached) return cached;

  let result: RouteFetchResult | null = null;

  if (mode === 'transit') {
    result = await fetchTransitousRoute(waypoints, false);
    if (!result) result = await fetchBRouterRail(waypoints);
    if (!result) {
      const fallback = await fetchOsrmOrMapbox(waypoints, 'driving', mapboxToken);
      if (fallback) {
        result = { ...fallback, error: '该区域暂无实时公交数据，已回退沿道路贴合' };
      }
    }
  } else if (mode === 'rail') {
    result = await fetchBRouterRail(waypoints);
    if (!result) result = await fetchTransitousRoute(waypoints, true);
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
      source: 'fallback',
      error: '在线寻路暂不可用，已使用平滑曲线连接',
    };
  }

  routeCache.set(cacheKey, result);
  return result;
}
