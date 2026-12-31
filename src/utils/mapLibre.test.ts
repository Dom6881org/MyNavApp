import { describe, expect, it } from 'vitest';
import {
  bearingErrorDegrees,
  createSeamapTransformRequest,
  getRouteCoordinates,
  padMapBounds,
  positionsToGeoJSON,
  resolveMapBearing,
  routeLineToGeoJSON,
  routeToGeoJSON,
  speedVectorToGeoJSON
} from './mapLibre';

describe('createSeamapTransformRequest', () => {
  it('neutralise le sprite basics JSON en 404', () => {
    const transform = createSeamapTransformRequest();
    const result = transform('https://tiles.versatiles.org/assets/sprites/basics/sprites.json');
    expect(result.url).toMatch(/^data:application\/json/);
  });

  it('neutralise le sprite basics PNG en 404', () => {
    const transform = createSeamapTransformRequest();
    const result = transform('https://tiles.versatiles.org/assets/sprites/basics/sprites.png');
    expect(result.url).toMatch(/^data:image\/png/);
  });

  it('laisse les autres ressources intactes ou le contournement désactivé', () => {
    const url = 'https://tiles.openwaters.io/seamap/tiles/14/1/1.pbf';
    expect(createSeamapTransformRequest()(url)).toEqual({ url });
    expect(createSeamapTransformRequest(false)('https://tiles.versatiles.org/assets/sprites/basics/sprites.json'))
      .toEqual({ url: 'https://tiles.versatiles.org/assets/sprites/basics/sprites.json' });
  });
});

describe('resolveMapBearing', () => {
  it('conserve north up', () => {
    expect(resolveMapBearing('north', 120, 130)).toBe(0);
  });

  it('choisit heading ou course et normalise les angles', () => {
    expect(resolveMapBearing('heading', 120, 130)).toBe(120);
    expect(resolveMapBearing('course', 120, 130)).toBe(130);
    expect(resolveMapBearing('heading', -30, null)).toBe(330);
  });

  it('conserve le dernier cap connu quand le cap est absent', () => {
    expect(resolveMapBearing('heading', null, null, 275)).toBe(275);
    expect(resolveMapBearing('course', 90, null, 275)).toBe(90);
  });
});

describe('bearingErrorDegrees', () => {
  it('retourne zéro quand le cap affiché est déjà le bon', () => {
    expect(bearingErrorDegrees(0, 0)).toBe(0);
    expect(bearingErrorDegrees(190, -170)).toBe(0);
  });

  it('mesure le plus court chemin autour de 360 degrés', () => {
    expect(bearingErrorDegrees(350, 10)).toBe(20);
    expect(bearingErrorDegrees(10, 350)).toBe(20);
  });
});

describe('positionsToGeoJSON', () => {
  it('convertit les positions en coordonnées GeoJSON [lon, lat]', () => {
    const geojson = positionsToGeoJSON([
      { latitude: 42.65, longitude: 3.05 },
      { latitude: 42.66, longitude: 3.06 }
    ]);
    expect(geojson.features).toHaveLength(1);
    expect(geojson.features[0].geometry.coordinates).toEqual([[3.05, 42.65], [3.06, 42.66]]);
  });

  it('retourne une collection vide sans positions', () => {
    expect(positionsToGeoJSON([]).features).toEqual([]);
  });

  it('n’émet pas de LineString invalide avec une seule position', () => {
    expect(positionsToGeoJSON([{ latitude: 42.65, longitude: 3.05 }]).features).toEqual([]);
  });
});

describe('routeToGeoJSON', () => {
  it('utilise le GeoJSON de la route trouvée et ajoute départ/arrivée', () => {
    const geojson = routeToGeoJSON({
      found: true,
      geojson: {
        features: [{ geometry: { coordinates: [[3.05, 42.65], [3.1, 42.7]] } }]
      }
    });
    expect(geojson.features).toHaveLength(3);
    expect(geojson.features[0].geometry.type).toBe('LineString');
    expect(geojson.features[1].properties.role).toBe('departure');
    expect(geojson.features[2].properties.role).toBe('destination');
  });

  it('convertit les coords moteur [lat, lon] quand la route n’est pas trouvée', () => {
    const geojson = routeToGeoJSON({
      found: false,
      coords: [[42.65, 3.05], [42.66, 3.06]]
    });
    expect(geojson.features[0].geometry.coordinates).toEqual([[3.05, 42.65], [3.06, 42.66]]);
  });

  it('retourne une collection vide sans route', () => {
    expect(routeToGeoJSON(null).features).toEqual([]);
  });

  it('lit les deux conventions de motorFlags par point ou par tronçon', () => {
    const coordinates = [[3.05, 42.65], [3.1, 42.7], [3.2, 42.8]];
    const byPoint = routeLineToGeoJSON({ found: true, geojson: { features: [{ geometry: { coordinates } }] }, motorFlags: [false, false, true] });
    expect(byPoint.features.map((feature: { properties: { motor: boolean } }) => feature.properties.motor)).toEqual([false, true]);
    const bySegment = routeLineToGeoJSON({ found: true, geojson: { features: [{ geometry: { coordinates } }] }, motorFlags: [false, true] });
    expect(bySegment.features.map((feature: { properties: { motor: boolean } }) => feature.properties.motor)).toEqual([false, true]);
    const firstSegment = routeLineToGeoJSON({ found: true, geojson: { features: [{ geometry: { coordinates } }] }, motorFlags: [true, false] });
    expect(firstSegment.features.map((feature: { properties: { motor: boolean } }) => feature.properties.motor)).toEqual([true, false]);
  });
});

describe('getRouteCoordinates', () => {
  it('ne renvoie aucune coordonnée sans route', () => {
    expect(getRouteCoordinates(null)).toEqual([]);
  });
});

describe('speedVectorToGeoJSON', () => {
  it('calcule le vecteur SOG/COG sur 15 minutes', () => {
    const geojson = speedVectorToGeoJSON({
      position: { latitude: 42.65, longitude: 3.05 },
      compass: { cog: 90, heading: null },
      speed: { sog: 4, speed: null }
    });
    expect(geojson.features).toHaveLength(1);
    const [start, end] = geojson.features[0].geometry.coordinates;
    expect(start).toEqual([3.05, 42.65]);
    expect(end[0]).toBeGreaterThan(3.05);
    expect(end[1]).toBeCloseTo(42.65, 5);
  });

  it('retourne une collection vide sans vitesse ou sans position', () => {
    expect(speedVectorToGeoJSON({ position: null }).features).toEqual([]);
    expect(speedVectorToGeoJSON({ position: { latitude: 42.65, longitude: 3.05 }, speed: { sog: 0 } }).features).toEqual([]);
  });
});

describe('padMapBounds', () => {
  it('agrandit les limites sans modifier l’objet source', () => {
    const bounds = { getSouth: () => 42, getNorth: () => 43, getWest: () => 3, getEast: () => 4 };
    const padded = padMapBounds(bounds, 0.1);
    expect(padded.getSouth()).toBeCloseTo(41.9);
    expect(padded.getNorth()).toBeCloseTo(43.1);
    expect(padded.getWest()).toBeCloseTo(2.9);
    expect(padded.getEast()).toBeCloseTo(4.1);
    expect(bounds.getSouth()).toBe(42);
  });
});
