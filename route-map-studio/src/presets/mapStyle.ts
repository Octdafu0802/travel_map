import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import type { StyleConfig } from '../types';

export interface FontPreset {
  id: string;
  family: string;
  label: string;
  langTag: string;
  preview: string;
  description: string;
}

export const FONT_PRESETS: FontPreset[] = [
  {
    id: 'irohamaru',
    family: 'Irohamaru',
    label: 'いろはマル',
    langTag: '日文',
    preview: '金沢 · 高山',
    description: '温柔圆角明朝（原图同款）',
  },
  {
    id: 'lxgw-wenkai',
    family: 'LXGW WenKai',
    label: '霞鹜文楷',
    langTag: '中文',
    preview: '川西 · 丽江',
    description: '温润书卷柔楷（简繁全覆盖）',
  },
  {
    id: 'fraunces-soft',
    family: 'Fraunces Soft',
    label: 'Fraunces Soft',
    langTag: '英文',
    preview: 'Kyoto · Alps',
    description: '柔角复古衬线（Soft Serif）',
  },
];

export function buildFontStack(primaryFamily: string): string {
  const clean = primaryFamily.replace(/"/g, '');
  if (clean === 'LXGW WenKai') {
    return `"LXGW WenKai", "Fraunces Soft", "Irohamaru", "Hiragino Mincho ProN", serif`;
  }
  if (clean === 'Fraunces Soft') {
    return `"Fraunces Soft", "Irohamaru", "LXGW WenKai", Georgia, serif`;
  }
  return `"${clean}", "Irohamaru", "LXGW WenKai", "Hiragino Mincho ProN", serif`;
}

export interface ThemePreset {
  id: string;
  name: string;
  subtitle: string;
  patch: Partial<StyleConfig>;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'hokuriku-gold',
    name: '北陆暖金',
    subtitle: '暗黑底图 · 香槟金曲线',
    patch: {
      themeId: 'hokuriku-gold',
      routeColor: '#F5EBC8',
      routeGlowColor: '#F0A63E',
      routeWidth: 1.8,
      routeGlowStrength: 0.65,
      nodeCoreColor: '#FFFDF5',
      nodeGlowColor: '#F3A845',
      labelColor: '#F0EFEA',
      basemapLandColor: '#191919',
      basemapWaterColor: '#070707',
      basemapRoadOpacity: 0.9,
      basemapBoundaryOpacity: 0.55,
    },
  },
  {
    id: 'kyoto-amber',
    name: '古都琥珀',
    subtitle: '暖炭黑底图 · 焦糖橙光',
    patch: {
      themeId: 'kyoto-amber',
      routeColor: '#FFE0B5',
      routeGlowColor: '#E8742E',
      routeWidth: 2.3,
      routeGlowStrength: 1.0,
      nodeCoreColor: '#FFF8EE',
      nodeGlowColor: '#F08334',
      labelColor: '#F5EFE6',
      basemapLandColor: '#1C1A18',
      basemapWaterColor: '#090807',
      basemapRoadOpacity: 0.85,
      basemapBoundaryOpacity: 0.5,
    },
  },
  {
    id: 'hokkaido-frost',
    name: '冬日冰蓝',
    subtitle: '深靛夜色 · 冰白星光',
    patch: {
      themeId: 'hokkaido-frost',
      routeColor: '#E3F2FF',
      routeGlowColor: '#5EB4FF',
      routeWidth: 2.1,
      routeGlowStrength: 0.9,
      nodeCoreColor: '#FFFFFF',
      nodeGlowColor: '#69BCFF',
      labelColor: '#EEF5FC',
      basemapLandColor: '#141920',
      basemapWaterColor: '#06090D',
      basemapRoadOpacity: 0.85,
      basemapBoundaryOpacity: 0.55,
    },
  },
  {
    id: 'sakura-dusk',
    name: '樱吹夜樱',
    subtitle: '深绯夜幕 · 淡樱流光',
    patch: {
      themeId: 'sakura-dusk',
      routeColor: '#FCE4EC',
      routeGlowColor: '#F0759D',
      routeWidth: 2.1,
      routeGlowStrength: 0.9,
      nodeCoreColor: '#FFF8FA',
      nodeGlowColor: '#F27FA5',
      labelColor: '#F5EFF1',
      basemapLandColor: '#1B171A',
      basemapWaterColor: '#080608',
      basemapRoadOpacity: 0.82,
      basemapBoundaryOpacity: 0.5,
    },
  },
  {
    id: 'paper-ink',
    name: '和纸墨迹',
    subtitle: '暖白宣纸 · 深墨轨迹',
    patch: {
      themeId: 'paper-ink',
      routeColor: '#2E2A26',
      routeGlowColor: '#8C7B6B',
      routeWidth: 2.2,
      routeGlowStrength: 0.25,
      nodeCoreColor: '#1F1C19',
      nodeGlowColor: '#B55239',
      labelColor: '#1F1C19',
      basemapLandColor: '#EFECE6',
      basemapWaterColor: '#DDD8CE',
      basemapRoadOpacity: 0.75,
      basemapBoundaryOpacity: 0.45,
    },
  },
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [25, 25, 25];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function isLightColor(hex: string): boolean {
  const [r, g, b] = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 140;
}

/**
 * Build a custom MapLibre StyleSpecification closely matching Mapbox Monochrome Dark
 * (or Paper Ink light theme) using free OpenFreeMap vector tiles, OR Mapbox Streets v8
 * when the user configures a Mapbox Token.
 */
export function createBasemapStyle(style: StyleConfig): StyleSpecification {
  const light = isLightColor(style.basemapLandColor);
  const roadOp = Math.max(0, Math.min(1.5, style.basemapRoadOpacity));
  const bndOp = Math.max(0, Math.min(1, style.basemapBoundaryOpacity));

  const useMapbox =
    style.basemapProvider === 'mapbox' && style.mapboxToken.trim().startsWith('pk.');

  // Road color palette tuned to replicate the delicate gray spiderweb texture in Mapbox Dark
  const colMotorway = light ? '#B8B1A5' : '#4E4E4E';
  const colTrunk = light ? '#C4BEB2' : '#434343';
  const colPrimary = light ? '#CCC7BC' : '#3B3B3B';
  const colSecondary = light ? '#D6D1C7' : '#333333';
  const colMinor = light ? '#DFDBD2' : '#2A2A2A';
  const colRail = light ? '#C8C2B8' : '#323232';
  const colBoundaryState = light ? '#AEA79A' : '#4A4A4A';
  const colBoundaryCountry = light ? '#948D80' : '#585858';
  const colRefLabel = light ? 'rgba(40,36,32,0.55)' : 'rgba(210,210,210,0.42)';
  const colRefHalo = light ? 'rgba(239,236,230,0.85)' : 'rgba(15,15,15,0.85)';

  const clampOp = (v: number) => Math.max(0, Math.min(1, v));

  if (useMapbox) {
    const token = encodeURIComponent(style.mapboxToken.trim());
    return {
      version: 8,
      name: 'RouteMap Studio Mapbox Dark',
      sources: {
        composite: {
          type: 'vector',
          url: `https://api.mapbox.com/v4/mapbox.mapbox-streets-v8.json?secure&access_token=${token}`,
        },
      },
      glyphs: `https://api.mapbox.com/fonts/v1/mapbox/{fontstack}/{range}.pbf?access_token=${token}`,
      layers: [
        {
          id: 'background',
          type: 'background',
          paint: { 'background-color': style.basemapLandColor },
        },
        {
          id: 'water',
          type: 'fill',
          source: 'composite',
          'source-layer': 'water',
          paint: { 'fill-color': style.basemapWaterColor },
        },
        {
          id: 'waterway',
          type: 'line',
          source: 'composite',
          'source-layer': 'waterway',
          paint: {
            'line-color': style.basemapWaterColor,
            'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.4, 12, 1.4],
            'line-opacity': 0.7,
          },
        },
        {
          id: 'road-minor',
          type: 'line',
          source: 'composite',
          'source-layer': 'road',
          minzoom: 9,
          filter: ['in', 'class', 'street', 'street_limited', 'service'],
          paint: {
            'line-color': colMinor,
            'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.35, 14, 1.2],
            'line-opacity': clampOp(0.55 * roadOp),
          },
        },
        {
          id: 'road-secondary',
          type: 'line',
          source: 'composite',
          'source-layer': 'road',
          filter: ['in', 'class', 'secondary', 'tertiary', 'secondary_link', 'tertiary_link'],
          paint: {
            'line-color': colSecondary,
            'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.45, 9, 0.85, 13, 1.5],
            'line-opacity': clampOp(0.72 * roadOp),
          },
        },
        {
          id: 'road-primary',
          type: 'line',
          source: 'composite',
          'source-layer': 'road',
          filter: ['in', 'class', 'primary', 'primary_link'],
          paint: {
            'line-color': colPrimary,
            'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.6, 9, 1.05, 13, 1.8],
            'line-opacity': clampOp(0.82 * roadOp),
          },
        },
        {
          id: 'road-trunk',
          type: 'line',
          source: 'composite',
          'source-layer': 'road',
          filter: ['in', 'class', 'trunk', 'trunk_link'],
          paint: {
            'line-color': colTrunk,
            'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.6, 8, 1.15, 13, 2.0],
            'line-opacity': clampOp(0.88 * roadOp),
          },
        },
        {
          id: 'road-motorway',
          type: 'line',
          source: 'composite',
          'source-layer': 'road',
          filter: ['in', 'class', 'motorway', 'motorway_link'],
          paint: {
            'line-color': colMotorway,
            'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.75, 8, 1.35, 13, 2.4],
            'line-opacity': clampOp(0.92 * roadOp),
          },
        },
        {
          id: 'admin-state',
          type: 'line',
          source: 'composite',
          'source-layer': 'admin',
          filter: ['==', 'admin_level', 1],
          paint: {
            'line-color': colBoundaryState,
            'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.7, 10, 1.1],
            'line-dasharray': [3, 3],
            'line-opacity': bndOp,
          },
        },
        {
          id: 'admin-country',
          type: 'line',
          source: 'composite',
          'source-layer': 'admin',
          filter: ['==', 'admin_level', 0],
          paint: {
            'line-color': colBoundaryCountry,
            'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.8, 10, 1.4],
            'line-dasharray': [4, 2.5],
            'line-opacity': clampOp(bndOp * 1.15),
          },
        },
        ...(style.showReferenceLabels
          ? ([
              {
                id: 'ref-place-labels',
                type: 'symbol',
                source: 'composite',
                'source-layer': 'place_label',
                layout: {
                  'text-field': ['coalesce', ['get', 'name_ja'], ['get', 'name_zh-Hans'], ['get', 'name']],
                  'text-font': ['DIN Pro Regular', 'Arial Unicode MS Regular'],
                  'text-size': ['interpolate', ['linear'], ['zoom'], 5, 10, 10, 13],
                },
                paint: {
                  'text-color': colRefLabel,
                  'text-halo-color': colRefHalo,
                  'text-halo-width': 1.2,
                },
              },
            ] as LayerSpecification[])
          : []),
      ],
    };
  }

  // Default: Free OpenFreeMap Planet vector tiles (zero API key, OpenMapTiles schema)
  return {
    version: 8,
    name: 'RouteMap Studio OpenFreeMap Dark',
    sources: {
      openmaptiles: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
      },
    },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: {
          'background-color': style.basemapLandColor,
        },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        paint: {
          'fill-color': style.basemapWaterColor,
        },
      },
      {
        id: 'waterway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'waterway',
        paint: {
          'line-color': style.basemapWaterColor,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.4, 12, 1.4],
          'line-opacity': 0.75,
        },
      },
      {
        id: 'road-minor',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 9,
        filter: ['in', 'class', 'minor', 'service', 'track'],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': colMinor,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.4, 14, 1.3],
          'line-opacity': clampOp(0.55 * roadOp),
        },
      },
      {
        id: 'road-rail',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 7,
        filter: ['==', 'class', 'rail'],
        paint: {
          'line-color': colRail,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.4, 12, 0.85],
          'line-opacity': clampOp(0.35 * roadOp),
        },
      },
      {
        id: 'road-tertiary',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', 'class', 'tertiary'],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': colSecondary,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.45, 10, 0.85, 14, 1.6],
          'line-opacity': clampOp(0.65 * roadOp),
        },
      },
      {
        id: 'road-secondary',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', 'class', 'secondary'],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': colSecondary,
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.5, 9, 0.9, 13, 1.7],
          'line-opacity': clampOp(0.76 * roadOp),
        },
      },
      {
        id: 'road-primary',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', 'class', 'primary'],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': colPrimary,
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.6, 9, 1.05, 13, 1.9],
          'line-opacity': clampOp(0.84 * roadOp),
        },
      },
      {
        id: 'road-trunk',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', 'class', 'trunk'],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': colTrunk,
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.65, 8, 1.15, 13, 2.1],
          'line-opacity': clampOp(0.9 * roadOp),
        },
      },
      {
        id: 'road-motorway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', 'class', 'motorway'],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': colMotorway,
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.75, 8, 1.35, 13, 2.4],
          'line-opacity': clampOp(0.95 * roadOp),
        },
      },
      {
        id: 'boundary-state',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'boundary',
        filter: ['all', ['==', 'admin_level', 4], ['!=', 'maritime', 1]],
        paint: {
          'line-color': colBoundaryState,
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.75, 10, 1.1],
          'line-dasharray': [3, 3],
          'line-opacity': bndOp,
        },
      },
      {
        id: 'boundary-country',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'boundary',
        filter: ['all', ['==', 'admin_level', 2], ['!=', 'maritime', 1]],
        paint: {
          'line-color': colBoundaryCountry,
          'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.85, 10, 1.4],
          'line-dasharray': [4, 2.5],
          'line-opacity': clampOp(bndOp * 1.15),
        },
      },
      ...(style.showReferenceLabels
        ? ([
            {
              id: 'ref-place-labels',
              type: 'symbol',
              source: 'openmaptiles',
              'source-layer': 'place',
              filter: ['in', 'class', 'city', 'town', 'village'],
              layout: {
                'text-field': ['coalesce', ['get', 'name:ja'], ['get', 'name:zh'], ['get', 'name']],
                'text-font': ['Noto Sans Regular'],
                'text-size': ['interpolate', ['linear'], ['zoom'], 5, 10, 10, 12.5],
              },
              paint: {
                'text-color': colRefLabel,
                'text-halo-color': colRefHalo,
                'text-halo-width': 1.2,
              },
            },
          ] as LayerSpecification[])
        : []),
    ],
  };
}
