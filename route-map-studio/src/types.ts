export type LngLat = [number, number]; // [lng, lat]
export type Point2D = [number, number]; // [x, y] in pixels

export type NodeTier = 'major' | 'minor';

export type LabelDirection =
  | 'right'
  | 'left'
  | 'top'
  | 'bottom'
  | 'top-right'
  | 'top-left'
  | 'bottom-right'
  | 'bottom-left';

export interface MapNode {
  id: string;
  name: string;
  lng: number;
  lat: number;
  tier: NodeTier;
  /** Pixel offset from node dot center to label anchor point */
  labelOffset: [number, number];
  /** SVG text-anchor */
  labelAnchor: 'start' | 'middle' | 'end';
}

export type RouteMode = 'road' | 'free-curve';

export interface RouteEdge {
  id: string;
  fromId: string;
  toId: string;
  mode: RouteMode;
  /** User-added intermediate bend points / routing waypoints */
  viaPoints: LngLat[];
  /** Cached real-road geometry from OSRM / Mapbox Directions */
  rawCoords: LngLat[];
  /** Optional per-route smoothness override (0..1). Undefined uses global style.smoothness */
  smoothness?: number;
  /** Arch amount for 2-point free-curve mode (-0.6..0.6) */
  curveArch?: number;
  /** Runtime UI state (not persisted) */
  loading?: boolean;
  error?: string;
}

export type AspectRatio = '1:1' | '4:5' | '3:4' | '16:9' | 'free';
export type BasemapProvider = 'openfreemap' | 'mapbox';
export type ToolMode = 'select' | 'add-node' | 'connect';

export interface StyleConfig {
  themeId: string;
  routeColor: string;
  routeGlowColor: string;
  routeWidth: number;
  routeGlowStrength: number; // 0..1.5
  smoothness: number; // 0..1
  nodeCoreColor: string;
  nodeGlowColor: string;
  majorDotRadius: number;
  minorDotRadius: number;
  labelColor: string;
  majorFontSize: number;
  minorFontSize: number;
  fontFamily: string;
  basemapLandColor: string;
  basemapWaterColor: string;
  basemapRoadOpacity: number; // 0..1.5
  basemapBoundaryOpacity: number; // 0..1
  showReferenceLabels: boolean;
  aspectRatio: AspectRatio;
  basemapProvider: BasemapProvider;
  mapboxToken: string;
}

export interface ProjectData {
  version: 1;
  title: string;
  viewport: {
    center: LngLat;
    zoom: number;
  };
  nodes: MapNode[];
  routes: RouteEdge[];
  style: StyleConfig;
}

export interface SearchResult {
  id: string;
  name: string;
  displayName: string;
  lng: number;
  lat: number;
}
