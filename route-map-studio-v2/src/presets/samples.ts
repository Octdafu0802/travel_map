import type { LabelDirection, MapHudConfig, ProjectData, StyleConfig } from '../types';

export const DEFAULT_HUD: MapHudConfig = {
  showPosterHud: true,
  corner: 'bottom-left',
  language: 'zh',
  subtitle: '3 DAYS · TRANSIT & WALKING',
  dateRange: '',
  showStats: true,
  showLegend: true,
  showRouteDistances: false,
  differentiateModes: true,
  colorByDay: false,
};

export const DEFAULT_STYLE: StyleConfig = {
  themeId: 'hokuriku-gold',
  routeColor: '#F5EBC8',
  routeGlowColor: '#F0A63E',
  routeWidth: 1.85,
  routeGlowStrength: 0.68,
  smoothness: 0.68,
  nodeCoreColor: '#FFFDF5',
  nodeGlowColor: '#F3A845',
  majorDotRadius: 4.6,
  minorDotRadius: 3.6,
  labelColor: '#F0EFEA',
  majorFontSize: 19,
  minorFontSize: 13,
  fontFamily: 'LXGW WenKai',
  basemapLandColor: '#191919',
  basemapWaterColor: '#070707',
  basemapRoadOpacity: 0.9,
  basemapRailOpacity: 0.65,
  basemapBoundaryOpacity: 0.55,
  showReferenceLabels: false,
  aspectRatio: '1:1',
  basemapProvider: 'openfreemap',
  mapboxToken: '',
  hud: { ...DEFAULT_HUD },
};

export function directionToOffset(
  dir: LabelDirection,
  isMajor: boolean
): { offset: [number, number]; anchor: 'start' | 'middle' | 'end' } {
  const dx = isMajor ? 13 : 11;
  const dy = isMajor ? 18 : 14;
  switch (dir) {
    case 'right':
      return { offset: [dx, 1], anchor: 'start' };
    case 'left':
      return { offset: [-dx, 1], anchor: 'end' };
    case 'top':
      return { offset: [0, -dy], anchor: 'middle' };
    case 'bottom':
      return { offset: [0, dy + 4], anchor: 'middle' };
    case 'top-right':
      return { offset: [dx * 0.85, -dy * 0.75], anchor: 'start' };
    case 'top-left':
      return { offset: [-dx * 0.85, -dy * 0.75], anchor: 'end' };
    case 'bottom-right':
      return { offset: [dx * 0.85, dy * 0.95], anchor: 'start' };
    case 'bottom-left':
      return { offset: [-dx * 0.85, dy * 0.95], anchor: 'end' };
  }
}

/**
 * Curated 3-Day Hong Kong Multi-Modal Sample (Airport Express, MTR Island/Tsuen Wan Line,
 * Star Ferry, Citywalk, Double-decker Bus 260) demonstrating city-friendly transit routing!
 */
export function createHongKongSample(): ProjectData {
  return {
    version: 2,
    title: '香港 · 维港三日漫游',
    viewport: {
      center: [114.075, 22.275],
      zoom: 10.35,
    },
    style: {
      ...DEFAULT_STYLE,
      fontFamily: 'LXGW WenKai',
      smoothness: 0.58,
      hud: {
        ...DEFAULT_HUD,
        showPosterHud: true,
        corner: 'top-left',
        language: 'zh',
        subtitle: 'HONG KONG · MTR, FERRY & WALK',
        dateRange: 'Day 1 — Day 3',
        showStats: true,
        showLegend: true,
        showRouteDistances: false,
        differentiateModes: true,
        colorByDay: false,
      },
    },
    nodes: [
      {
        id: 'hk-airport',
        name: '香港国际机场',
        lng: 113.9365,
        lat: 22.316,
        tier: 'minor',
        day: 1,
        labelOffset: [0, -16],
        labelAnchor: 'middle',
      },
      {
        id: 'hk-central',
        name: '中环',
        lng: 114.1581,
        lat: 22.2849,
        tier: 'major',
        day: 1,
        labelOffset: [13, 2],
        labelAnchor: 'start',
      },
      {
        id: 'hk-kennedy',
        name: '坚尼地城',
        lng: 114.1288,
        lat: 22.2812,
        tier: 'minor',
        day: 1,
        labelOffset: [-11, 2],
        labelAnchor: 'end',
      },
      {
        id: 'hk-peak',
        name: '太平山顶',
        lng: 114.1499,
        lat: 22.2759,
        tier: 'minor',
        day: 1,
        labelOffset: [-11, 10],
        labelAnchor: 'end',
      },
      {
        id: 'hk-tst',
        name: '尖沙咀',
        lng: 114.1722,
        lat: 22.2972,
        tier: 'major',
        day: 2,
        labelOffset: [13, 2],
        labelAnchor: 'start',
      },
      {
        id: 'hk-wk',
        name: '西九龙',
        lng: 114.156,
        lat: 22.3016,
        tier: 'minor',
        day: 2,
        labelOffset: [-11, -6],
        labelAnchor: 'end',
      },
      {
        id: 'hk-mk',
        name: '旺角',
        lng: 114.1694,
        lat: 22.3193,
        tier: 'major',
        day: 2,
        labelOffset: [13, 0],
        labelAnchor: 'start',
      },
      {
        id: 'hk-stanley',
        name: '赤柱',
        lng: 114.2121,
        lat: 22.2194,
        tier: 'minor',
        day: 3,
        labelOffset: [11, 4],
        labelAnchor: 'start',
      },
    ],
    routes: [
      {
        id: 'r-hk-ael',
        fromId: 'hk-airport',
        toId: 'hk-central',
        mode: 'rail',
        day: 1,
        viaPoints: [],
        rawCoords: [],
      },
      {
        id: 'r-hk-isl',
        fromId: 'hk-central',
        toId: 'hk-kennedy',
        mode: 'transit',
        day: 1,
        viaPoints: [],
        rawCoords: [],
      },
      {
        id: 'r-hk-peak',
        fromId: 'hk-central',
        toId: 'hk-peak',
        mode: 'walking',
        day: 1,
        viaPoints: [],
        rawCoords: [],
      },
      {
        id: 'r-hk-ferry',
        fromId: 'hk-central',
        toId: 'hk-tst',
        mode: 'free-curve',
        day: 2,
        curveArch: 0.22,
        viaPoints: [],
        rawCoords: [],
      },
      {
        id: 'r-hk-wk',
        fromId: 'hk-tst',
        toId: 'hk-wk',
        mode: 'walking',
        day: 2,
        viaPoints: [],
        rawCoords: [],
      },
      {
        id: 'r-hk-twl',
        fromId: 'hk-tst',
        toId: 'hk-mk',
        mode: 'transit',
        day: 2,
        viaPoints: [],
        rawCoords: [],
      },
      {
        id: 'r-hk-bus',
        fromId: 'hk-central',
        toId: 'hk-stanley',
        mode: 'transit',
        day: 3,
        viaPoints: [],
        rawCoords: [],
      },
    ],
  };
}

/**
 * Hokuriku / Kansai / Chubu Sample upgraded with Day 1-5 itinerary & stats
 */
export function createHokurikuSample(): ProjectData {
  return {
    version: 2,
    title: '北陆 · 关西中部旅行路线',
    viewport: {
      center: [136.35, 35.68],
      zoom: 6.7,
    },
    style: {
      ...DEFAULT_STYLE,
      fontFamily: 'Irohamaru',
      smoothness: 0.72,
      hud: {
        ...DEFAULT_HUD,
        showPosterHud: true,
        corner: 'top-left',
        language: 'zh',
        subtitle: 'HOKURIKU & CHUBU · JAPAN',
        dateRange: 'Day 1 — Day 6',
        showStats: true,
        showLegend: false,
        showRouteDistances: false,
        differentiateModes: false,
        colorByDay: false,
      },
    },
    nodes: [
      { id: 'kix', name: '関西空港', lng: 135.244, lat: 34.432, tier: 'minor', day: 1, labelOffset: [-10, -10], labelAnchor: 'end' },
      { id: 'osaka', name: '大阪', lng: 135.5023, lat: 34.6937, tier: 'major', day: 1, labelOffset: [13, 2], labelAnchor: 'start' },
      { id: 'tsuruga', name: '敦賀', lng: 136.0706, lat: 35.6452, tier: 'minor', day: 2, labelOffset: [-12, 2], labelAnchor: 'end' },
      { id: 'kanazawa', name: '金沢', lng: 136.6562, lat: 36.5613, tier: 'major', day: 2, labelOffset: [13, 2], labelAnchor: 'start' },
      { id: 'takaoka', name: '高岡', lng: 137.0257, lat: 36.7541, tier: 'minor', day: 3, labelOffset: [-9, -11], labelAnchor: 'end' },
      { id: 'amaharashi', name: '雨晴', lng: 137.0419, lat: 36.8152, tier: 'minor', day: 3, labelOffset: [11, 2], labelAnchor: 'start' },
      { id: 'toyama', name: '富山', lng: 137.2137, lat: 36.6959, tier: 'major', day: 3, labelOffset: [13, 2], labelAnchor: 'start' },
      { id: 'shogawa', name: '庄川', lng: 136.999, lat: 36.525, tier: 'minor', day: 3, labelOffset: [10, 4], labelAnchor: 'start' },
      { id: 'shirakawa', name: '白川', lng: 136.9062, lat: 36.2577, tier: 'minor', day: 5, labelOffset: [-11, 2], labelAnchor: 'end' },
      { id: 'takasu', name: '高鷲', lng: 136.8855, lat: 35.9325, tier: 'minor', day: 5, labelOffset: [-11, 2], labelAnchor: 'end' },
      { id: 'takayama', name: '高山', lng: 137.2522, lat: 36.1461, tier: 'major', day: 4, labelOffset: [0, 22], labelAnchor: 'middle' },
      { id: 'fukuji', name: '福地温泉', lng: 137.542, lat: 36.2248, tier: 'minor', day: 4, labelOffset: [9, 13], labelAnchor: 'start' },
      { id: 'kamikochi', name: '上高地', lng: 137.6382, lat: 36.2481, tier: 'minor', day: 4, labelOffset: [11, -3], labelAnchor: 'start' },
      { id: 'nagoya', name: '名古屋', lng: 136.9066, lat: 35.1815, tier: 'major', day: 6, labelOffset: [13, 2], labelAnchor: 'start' },
      { id: 'ngo', name: '中部空港', lng: 136.8053, lat: 34.8584, tier: 'minor', day: 6, labelOffset: [11, 2], labelAnchor: 'start' },
    ],
    routes: [
      { id: 'r-kix-osa', fromId: 'kix', toId: 'osaka', mode: 'road', day: 1, viaPoints: [], rawCoords: [] },
      { id: 'r-osa-tsu', fromId: 'osaka', toId: 'tsuruga', mode: 'road', day: 2, viaPoints: [], rawCoords: [] },
      { id: 'r-tsu-kan', fromId: 'tsuruga', toId: 'kanazawa', mode: 'road', day: 2, viaPoints: [], rawCoords: [] },
      { id: 'r-kan-tak', fromId: 'kanazawa', toId: 'takaoka', mode: 'road', day: 3, viaPoints: [], rawCoords: [] },
      { id: 'r-tak-ama', fromId: 'takaoka', toId: 'amaharashi', mode: 'road', day: 3, viaPoints: [], rawCoords: [] },
      { id: 'r-tak-toy', fromId: 'takaoka', toId: 'toyama', mode: 'road', day: 3, viaPoints: [], rawCoords: [] },
      { id: 'r-toy-sho', fromId: 'toyama', toId: 'shogawa', mode: 'road', day: 3, viaPoints: [], rawCoords: [] },
      { id: 'r-toy-tky', fromId: 'toyama', toId: 'takayama', mode: 'road', day: 4, viaPoints: [], rawCoords: [] },
      { id: 'r-tky-fuk', fromId: 'takayama', toId: 'fukuji', mode: 'road', day: 4, viaPoints: [], rawCoords: [] },
      { id: 'r-fuk-kam', fromId: 'fukuji', toId: 'kamikochi', mode: 'road', day: 4, viaPoints: [], rawCoords: [] },
      { id: 'r-tky-shi', fromId: 'takayama', toId: 'shirakawa', mode: 'road', day: 5, viaPoints: [], rawCoords: [] },
      { id: 'r-shi-tks', fromId: 'shirakawa', toId: 'takasu', mode: 'road', day: 5, viaPoints: [], rawCoords: [] },
      { id: 'r-tks-nag', fromId: 'takasu', toId: 'nagoya', mode: 'road', day: 6, viaPoints: [], rawCoords: [] },
      { id: 'r-nag-ngo', fromId: 'nagoya', toId: 'ngo', mode: 'road', day: 6, viaPoints: [], rawCoords: [] },
    ],
  };
}
