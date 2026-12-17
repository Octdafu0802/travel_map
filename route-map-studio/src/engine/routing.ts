import type { LngLat } from '../types';

const routeCache = new Map<string, LngLat[]>();

function makeCacheKey(points: LngLat[], provider: string): string {
  return `${provider}:${points.map((p) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`).join(';')}`;
}

/**
 * Fetch real road geometry between ordered waypoints [from, ...viaPoints, to].
 * Uses Mapbox Directions if a valid Mapbox token is provided, otherwise falls back
 * to the free public OSRM driving router (and gracefully falls back to a smooth line if offline).
 */
export async function fetchRoadGeometry(
  waypoints: LngLat[],
  mapboxToken?: string
): Promise<{ coords: LngLat[]; source: 'mapbox' | 'osrm' | 'fallback'; error?: string }> {
  if (waypoints.length < 2) {
    return { coords: waypoints, source: 'fallback' };
  }

  const useMapbox = Boolean(mapboxToken && mapboxToken.trim().startsWith('pk.'));
  const provider = useMapbox ? 'mapbox' : 'osrm';
  const cacheKey = makeCacheKey(waypoints, provider);
  const cached = routeCache.get(cacheKey);
  if (cached) {
    return { coords: cached, source: provider };
  }

  const coordStr = waypoints.map((p) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`).join(';');

  // 1. Try Mapbox Directions if token configured
  if (useMapbox) {
    try {
      const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${coordStr}?geometries=geojson&overview=full&access_token=${encodeURIComponent(
        mapboxToken!.trim()
      )}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const coords: LngLat[] | undefined = data?.routes?.[0]?.geometry?.coordinates;
        if (coords && coords.length >= 2) {
          routeCache.set(cacheKey, coords);
          return { coords, source: 'mapbox' };
        }
      }
    } catch {
      // Fall through to OSRM
    }
  }

  // 2. Try OSRM public driving router (free, zero-config)
  const osrmEndpoints = [
    `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`,
    `https://routing.openstreetmap.de/routed-car/route/v1/driving/${coordStr}?overview=full&geometries=geojson`,
  ];

  for (const url of osrmEndpoints) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 12000);
      const res = await fetch(url, { signal: controller.signal });
      window.clearTimeout(timer);
      if (!res.ok) continue;
      const data = await res.json();
      const coords: LngLat[] | undefined = data?.routes?.[0]?.geometry?.coordinates;
      if (coords && coords.length >= 2) {
        routeCache.set(cacheKey, coords);
        return { coords, source: 'osrm' };
      }
    } catch {
      // Try next endpoint
    }
  }

  return {
    coords: waypoints,
    source: 'fallback',
    error: '道路寻路暂不可用，已回退为平滑曲线',
  };
}
