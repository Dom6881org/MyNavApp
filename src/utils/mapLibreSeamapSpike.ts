/* eslint-disable @typescript-eslint/no-explicit-any */

export const SEAMAP_STYLE_URL = 'https://tiles.openwaters.io/seamap/style.json';
export const MAPLIBRE_VERSION = '5.24.0';

const MAPLIBRE_SCRIPT_URL = `https://cdn.jsdelivr.net/npm/maplibre-gl@${MAPLIBRE_VERSION}/dist/maplibre-gl.js`;
const MAPLIBRE_CSS_URL = `https://cdn.jsdelivr.net/npm/maplibre-gl@${MAPLIBRE_VERSION}/dist/maplibre-gl.css`;
const EMPTY_SPRITE_JSON = 'data:application/json,%7B%7D';
const EMPTY_SPRITE_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

declare global {
  interface Window {
    maplibregl?: any;
  }
}

let mapLibrePromise: Promise<any> | null = null;

export function isMapLibreSeamapSpikeEnabled(search?: string): boolean {
  const query = search ?? (typeof window === 'undefined' ? '' : window.location.search);
  return new URLSearchParams(query).get('maplibre') === '1';
}

/**
 * Contournement du bug openwatersio/seamap#84 : le sprite VersaTiles `basics`
 * renvoie 404 et MapLibre charge la liste des sprites en tout-ou-rien.
 */
export function createSeamapTransformRequest(enabled = true) {
  return (url: string) => {
    if (enabled && url.includes('/assets/sprites/basics')) {
      return { url: url.includes('.json') ? EMPTY_SPRITE_JSON : EMPTY_SPRITE_PNG };
    }
    return { url };
  };
}

export type SpikeMapOrientation = 'north' | 'heading' | 'course';

export function resolveMapBearing(
  orientation: SpikeMapOrientation,
  heading: number | null | undefined,
  course: number | null | undefined,
  previous = 0
): number {
  const normalize = (value: number) => ((value % 360) + 360) % 360;
  if (orientation === 'north') return 0;
  const selected = orientation === 'heading' ? heading ?? course : course ?? heading;
  return selected === null || selected === undefined ? normalize(previous) : normalize(selected);
}

/** Écart angulaire minimal entre deux caps, en degrés. */
export function bearingErrorDegrees(target: number, current: number): number {
  return Math.abs(((target - current + 540) % 360) - 180);
}

export function positionsToGeoJSON(positions: Array<{ latitude: number; longitude: number }>): any {
  const coordinates = positions.map(position => [position.longitude, position.latitude] as [number, number]);
  return {
    type: 'FeatureCollection',
    features: coordinates.length >= 2
      ? [{
          type: 'Feature',
          properties: { kind: 'track' },
          geometry: { type: 'LineString', coordinates }
        }]
      : []
  };
}

export function routeToGeoJSON(result: any): any {
  if (!result) return { type: 'FeatureCollection', features: [] };
  const geojsonCoordinates = result.found && result.geojson?.features?.[0]?.geometry?.coordinates;
  const coordinates: Array<[number, number]> = geojsonCoordinates
    ? geojsonCoordinates
    : (result.coords ?? []).map(([latitude, longitude]: [number, number]) =>
        [longitude, latitude] as [number, number]);
  const features: any[] = [];
  if (coordinates.length >= 2) {
    features.push({
      type: 'Feature',
      properties: { kind: 'route', found: Boolean(result.found) },
      geometry: { type: 'LineString', coordinates }
    });
  }
  if (coordinates.length > 0) {
    features.push({
      type: 'Feature',
      properties: { kind: 'route-point', role: 'departure' },
      geometry: { type: 'Point', coordinates: coordinates[0] }
    });
  }
  if (coordinates.length > 1) {
    features.push({
      type: 'Feature',
      properties: { kind: 'route-point', role: 'destination' },
      geometry: { type: 'Point', coordinates: coordinates[coordinates.length - 1] }
    });
  }
  return { type: 'FeatureCollection', features };
}

function ensureMapLibreCss(): void {
  if (document.querySelector('link[data-maplibre-spike-css="true"]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = MAPLIBRE_CSS_URL;
  link.dataset.maplibreSpikeCss = 'true';
  document.head.appendChild(link);
}

/** Charge MapLibre depuis le CDN pour ce spike en ligne, sans modifier les dépendances npm. */
export function loadMapLibre(): Promise<any> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('MapLibre ne peut être chargé que dans un navigateur.'));
  }
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  if (mapLibrePromise) return mapLibrePromise;

  ensureMapLibreCss();
  mapLibrePromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-maplibre-spike="true"]');
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.maplibregl) resolve(window.maplibregl);
        else reject(new Error('MapLibre GL JS est chargé mais window.maplibregl est absent.'));
      });
      existing.addEventListener('error', () => reject(new Error('Échec de chargement du script MapLibre GL JS.')));
      return;
    }

    const script = document.createElement('script');
    script.src = MAPLIBRE_SCRIPT_URL;
    script.async = true;
    script.dataset.maplibreSpike = 'true';
    script.addEventListener('load', () => {
      if (window.maplibregl) resolve(window.maplibregl);
      else {
        mapLibrePromise = null;
        reject(new Error('MapLibre GL JS est chargé mais window.maplibregl est absent.'));
      }
    });
    script.addEventListener('error', () => {
      mapLibrePromise = null;
      reject(new Error('Échec de chargement du script MapLibre GL JS depuis jsDelivr.'));
    });
    document.head.appendChild(script);
  });
  return mapLibrePromise;
}
