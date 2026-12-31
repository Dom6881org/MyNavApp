/* eslint-disable @typescript-eslint/no-explicit-any */
export const SEAMAP_STYLE_URL = 'https://tiles.openwaters.io/seamap/style.json';
export const MAPLIBRE_VERSION = '5.24.0';

const EMPTY_SPRITE_JSON = 'data:application/json,%7B%7D';
const EMPTY_SPRITE_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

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

export type MapOrientation = 'north' | 'heading' | 'course';

export function resolveMapBearing(
  orientation: MapOrientation,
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

export interface GeoJSONPosition {
  latitude: number;
  longitude: number;
}

export const emptyFeatureCollection = (): any => ({ type: 'FeatureCollection', features: [] as any[] });

export function positionsToGeoJSON(positions: GeoJSONPosition[]): any {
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

/** Coordonnées GeoJSON [lon, lat] d’une route, quel que soit le contrat moteur. */
export function getRouteCoordinates(result: any): Array<[number, number]> {
  if (!result) return [];
  const geojsonCoordinates = result.found && result.geojson?.features?.[0]?.geometry?.coordinates;
  if (Array.isArray(geojsonCoordinates)) return geojsonCoordinates;
  return (result.coords ?? []).map(([latitude, longitude]: [number, number]) =>
    [longitude, latitude] as [number, number]);
}

export function routeToGeoJSON(result: any): any {
  const coordinates = getRouteCoordinates(result);
  const features: any[] = [];
  if (coordinates.length >= 2) {
    features.push({
      type: 'Feature',
      properties: { kind: 'route', found: Boolean(result?.found) },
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

/**
 * Trace de route pour MapLibre. Les tronçons moteur sont regroupés en runs
 * pour conserver le trait orange pointillé de Leaflet (#133).
 */
export function routeLineToGeoJSON(result: any): any {
  const coordinates = getRouteCoordinates(result);
  if (coordinates.length < 2) return emptyFeatureCollection();
  const motorFlags = result?.motorFlags;
  const segmentMotor = (index: number): boolean => {
    if (!Array.isArray(motorFlags)) return false;
    if (motorFlags.length === coordinates.length) return Boolean(motorFlags[index + 1]);
    if (motorFlags.length === coordinates.length - 1) return Boolean(motorFlags[index]);
    return false;
  };
  const hasMotor = Boolean(result?.found) && Array.isArray(motorFlags)
    && motorFlags.slice(1).some((flag: boolean) => flag);
  const features: any[] = [];
  if (result?.found && hasMotor) {
    let runStart = 0;
    for (let index = 0; index <= coordinates.length - 2; index += 1) {
      const modeChange = index === coordinates.length - 2 || segmentMotor(index) !== segmentMotor(index + 1);
      if (!modeChange) continue;
      features.push({
        type: 'Feature',
        properties: { kind: 'route', found: true, motor: segmentMotor(runStart) },
        geometry: { type: 'LineString', coordinates: coordinates.slice(runStart, index + 2) }
      });
      runStart = index + 1;
    }
  } else {
    features.push({
      type: 'Feature',
      properties: { kind: 'route', found: Boolean(result?.found), motor: false },
      geometry: { type: 'LineString', coordinates }
    });
  }
  return { type: 'FeatureCollection', features };
}

/** Vecteur SOG/COG sur 15 minutes, en coordonnées GeoJSON. */
export function speedVectorToGeoJSON(data: {
  position: GeoJSONPosition | null;
  compass?: { heading?: number | null; cog?: number | null } | null;
  speed?: { sog?: number | null; speed?: number | null } | null;
}): any {
  const position = data.position;
  const course = data.compass?.cog ?? data.compass?.heading;
  const speedKnots = data.speed?.sog ?? data.speed?.speed;
  if (!position || course === null || course === undefined || speedKnots === null || speedKnots === undefined || speedKnots <= 0) {
    return emptyFeatureCollection();
  }
  const courseRad = course * Math.PI / 180;
  const distanceDegrees = (speedKnots * 1852 / 4) / 111320;
  const endLatitude = position.latitude + Math.cos(courseRad) * distanceDegrees;
  const endLongitude = position.longitude + Math.sin(courseRad) * distanceDegrees / Math.cos(position.latitude * Math.PI / 180);
  return {
    type: 'FeatureCollection',
    features: [{
      type: 'Feature',
      properties: { kind: 'speed-vector' },
      geometry: {
        type: 'LineString',
        coordinates: [[position.longitude, position.latitude], [endLongitude, endLatitude]]
      }
    }]
  };
}

/** adapte les limites MapLibre à l’interface attendue par buildWindLattice. */
export function padMapBounds(bounds: {
  getSouth(): number;
  getNorth(): number;
  getWest(): number;
  getEast(): number;
}, ratio: number) {
  const latitudePadding = (bounds.getNorth() - bounds.getSouth()) * ratio;
  const longitudePadding = (bounds.getEast() - bounds.getWest()) * ratio;
  return {
    getSouth: () => bounds.getSouth() - latitudePadding,
    getNorth: () => bounds.getNorth() + latitudePadding,
    getWest: () => bounds.getWest() - longitudePadding,
    getEast: () => bounds.getEast() + longitudePadding
  };
}
