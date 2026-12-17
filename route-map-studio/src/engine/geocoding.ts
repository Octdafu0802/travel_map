import type { SearchResult } from '../types';

/**
 * Search places by name (supports Japanese, Chinese, English).
 * Uses Mapbox Geocoding if token is provided, else free OpenStreetMap Nominatim.
 */
export async function searchPlaces(
  query: string,
  mapboxToken?: string
): Promise<SearchResult[]> {
  const q = query.trim();
  if (!q) return [];

  if (mapboxToken && mapboxToken.trim().startsWith('pk.')) {
    try {
      const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
        q
      )}.json?limit=6&language=ja,zh,en&access_token=${encodeURIComponent(mapboxToken.trim())}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        return (data.features || []).map((f: any) => ({
          id: String(f.id),
          name: f.text || q,
          displayName: f.place_name || f.text || q,
          lng: f.center[0],
          lat: f.center[1],
        }));
      }
    } catch {
      // fallback to Nominatim
    }
  }

  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=6&addressdetails=1&q=${encodeURIComponent(
    q
  )}`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
  });
  if (!res.ok) return [];
  const data = await res.json();
  return (data || []).map((item: any) => {
    const shortName =
      item.name ||
      item.address?.city ||
      item.address?.town ||
      item.address?.village ||
      item.display_name?.split(',')[0] ||
      q;
    return {
      id: String(item.place_id),
      name: shortName,
      displayName: item.display_name || shortName,
      lng: parseFloat(item.lon),
      lat: parseFloat(item.lat),
    };
  });
}
