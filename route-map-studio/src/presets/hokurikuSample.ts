import type { ProjectData, StyleConfig, LabelDirection } from '../types';

export const DEFAULT_STYLE: StyleConfig = {
  themeId: 'hokuriku-gold',
  routeColor: '#F5EBC8',
  routeGlowColor: '#F0A63E',
  routeWidth: 1.8,
  routeGlowStrength: 0.65,
  smoothness: 0.72,
  nodeCoreColor: '#FFFDF5',
  nodeGlowColor: '#F3A845',
  majorDotRadius: 4.6,
  minorDotRadius: 3.6,
  labelColor: '#F0EFEA',
  majorFontSize: 19,
  minorFontSize: 13,
  fontFamily: 'Irohamaru',
  basemapLandColor: '#191919',
  basemapWaterColor: '#070707',
  basemapRoadOpacity: 0.9,
  basemapBoundaryOpacity: 0.55,
  showReferenceLabels: false,
  aspectRatio: '1:1',
  basemapProvider: 'openfreemap',
  mapboxToken: '',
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
 * Sample project recreating the user's Hokuriku / Kansai / Chubu route map
 * so the app opens with an immediate, live, editable 1:1 demonstration.
 */
export function createHokurikuSample(): ProjectData {
  return {
    version: 1,
    title: '北陆 · 关西中部旅行路线',
    viewport: {
      center: [136.35, 35.68],
      zoom: 6.7,
    },
    style: { ...DEFAULT_STYLE },
    nodes: [
      {
        id: 'kix',
        name: '関西空港',
        lng: 135.244,
        lat: 34.432,
        tier: 'minor',
        labelOffset: [-10, -10],
        labelAnchor: 'end',
      },
      {
        id: 'osaka',
        name: '大阪',
        lng: 135.5023,
        lat: 34.6937,
        tier: 'major',
        labelOffset: [13, 2],
        labelAnchor: 'start',
      },
      {
        id: 'tsuruga',
        name: '敦賀',
        lng: 136.0706,
        lat: 35.6452,
        tier: 'minor',
        labelOffset: [-12, 2],
        labelAnchor: 'end',
      },
      {
        id: 'kanazawa',
        name: '金沢',
        lng: 136.6562,
        lat: 36.5613,
        tier: 'major',
        labelOffset: [13, 2],
        labelAnchor: 'start',
      },
      {
        id: 'takaoka',
        name: '高岡',
        lng: 137.0257,
        lat: 36.7541,
        tier: 'minor',
        labelOffset: [-9, -11],
        labelAnchor: 'end',
      },
      {
        id: 'amaharashi',
        name: '雨晴',
        lng: 137.0419,
        lat: 36.8152,
        tier: 'minor',
        labelOffset: [11, 2],
        labelAnchor: 'start',
      },
      {
        id: 'toyama',
        name: '富山',
        lng: 137.2137,
        lat: 36.6959,
        tier: 'major',
        labelOffset: [13, 2],
        labelAnchor: 'start',
      },
      {
        id: 'shogawa',
        name: '庄川',
        lng: 136.999,
        lat: 36.525,
        tier: 'minor',
        labelOffset: [10, 4],
        labelAnchor: 'start',
      },
      {
        id: 'shirakawa',
        name: '白川',
        lng: 136.9062,
        lat: 36.2577,
        tier: 'minor',
        labelOffset: [-11, 2],
        labelAnchor: 'end',
      },
      {
        id: 'takasu',
        name: '高鷲',
        lng: 136.8855,
        lat: 35.9325,
        tier: 'minor',
        labelOffset: [-11, 2],
        labelAnchor: 'end',
      },
      {
        id: 'takayama',
        name: '高山',
        lng: 137.2522,
        lat: 36.1461,
        tier: 'major',
        labelOffset: [0, 22],
        labelAnchor: 'middle',
      },
      {
        id: 'fukuji',
        name: '福地温泉',
        lng: 137.542,
        lat: 36.2248,
        tier: 'minor',
        labelOffset: [9, 13],
        labelAnchor: 'start',
      },
      {
        id: 'kamikochi',
        name: '上高地',
        lng: 137.6382,
        lat: 36.2481,
        tier: 'minor',
        labelOffset: [11, -3],
        labelAnchor: 'start',
      },
      {
        id: 'nagoya',
        name: '名古屋',
        lng: 136.9066,
        lat: 35.1815,
        tier: 'major',
        labelOffset: [13, 2],
        labelAnchor: 'start',
      },
      {
        id: 'ngo',
        name: '中部空港',
        lng: 136.8053,
        lat: 34.8584,
        tier: 'minor',
        labelOffset: [11, 2],
        labelAnchor: 'start',
      },
    ],
    routes: [
      { id: 'r-kix-osa', fromId: 'kix', toId: 'osaka', mode: 'road', viaPoints: [], rawCoords: [] },
      { id: 'r-osa-tsu', fromId: 'osaka', toId: 'tsuruga', mode: 'road', viaPoints: [], rawCoords: [] },
      { id: 'r-tsu-kan', fromId: 'tsuruga', toId: 'kanazawa', mode: 'road', viaPoints: [], rawCoords: [] },
      { id: 'r-kan-tak', fromId: 'kanazawa', toId: 'takaoka', mode: 'road', viaPoints: [], rawCoords: [] },
      { id: 'r-tak-ama', fromId: 'takaoka', toId: 'amaharashi', mode: 'road', viaPoints: [], rawCoords: [] },
      { id: 'r-tak-toy', fromId: 'takaoka', toId: 'toyama', mode: 'road', viaPoints: [], rawCoords: [] },
      { id: 'r-toy-sho', fromId: 'toyama', toId: 'shogawa', mode: 'road', viaPoints: [], rawCoords: [] },
      { id: 'r-toy-tky', fromId: 'toyama', toId: 'takayama', mode: 'road', viaPoints: [], rawCoords: [] },
      { id: 'r-tky-fuk', fromId: 'takayama', toId: 'fukuji', mode: 'road', viaPoints: [], rawCoords: [] },
      { id: 'r-fuk-kam', fromId: 'fukuji', toId: 'kamikochi', mode: 'road', viaPoints: [], rawCoords: [] },
      { id: 'r-tky-shi', fromId: 'takayama', toId: 'shirakawa', mode: 'road', viaPoints: [], rawCoords: [] },
      { id: 'r-shi-tks', fromId: 'shirakawa', toId: 'takasu', mode: 'road', viaPoints: [], rawCoords: [] },
      { id: 'r-tks-nag', fromId: 'takasu', toId: 'nagoya', mode: 'road', viaPoints: [], rawCoords: [] },
      { id: 'r-nag-ngo', fromId: 'nagoya', toId: 'ngo', mode: 'road', viaPoints: [], rawCoords: [] },
    ],
  };
}
