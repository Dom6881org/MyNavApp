import { beforeEach, describe, expect, it } from 'vitest';
import type { NavigationData } from '../types';
import {
  WIND_STRIP_MODE_KEY,
  getWindStripReading,
  parseWindStripMode,
  readWindStripMode,
  writeWindStripMode
} from './windStrip';

const data = (overrides: Partial<NavigationData> = {}): NavigationData => ({
  position: { latitude: 42.5, longitude: 3.1 },
  speed: { speed: 5, sog: 5, stw: null, maxSpeed: 6, averageSpeed: 4 },
  wind: { direction: 320, speed: 12, gust: 15, source: 'GRIB' },
  apparentWind: { angleDegrees: 315, speedKnots: 15 },
  trueWind: { angleDegrees: 320, speedKnots: 12, directionDegrees: 261 },
  windGrid: [],
  windForecastStatus: { isLoading: false, error: null, updatedAt: null, gridError: null },
  compass: { heading: 132, cog: 137, magneticHeading: null, deviation: 0 },
  depth: { depth: 24.6, temperature: 17, alarm: false, alarmDepth: 2 },
  gpsTime: { utcTime: '10:00', localTime: '11:00', date: '2026-11-04' },
  gpsAccuracy: null,
  ...overrides
});

describe('windStrip #220', () => {
  beforeEach(() => window.localStorage.clear());

  it('lit les trois modes avec angles relatifs normalisés', () => {
    const complete = data();
    expect(getWindStripReading(complete, 'meteo')).toMatchObject({
      value: '12 kt · 320°',
      detail: 'TWD · TWS · GRIB'
    });
    expect(getWindStripReading(complete, 'real')).toMatchObject({
      value: '12 kt · 40°',
      detail: 'TWS · TWA · TWD 261°'
    });
    expect(getWindStripReading(complete, 'apparent')).toMatchObject({
      value: '15 kt · 45°',
      detail: 'AWS · AWA'
    });
  });

  it('ne réutilise pas la prévision comme TWD réel', () => {
    const realWithoutAbsoluteDirection = data({ trueWind: { angleDegrees: 60, speedKnots: 12 } });
    expect(getWindStripReading(realWithoutAbsoluteDirection, 'real').detail).toBe('TWS · TWA');
  });

  it('rend les absences et le repli explicites', () => {
    expect(getWindStripReading(data({ trueWind: null }), 'real')).toEqual({
      available: false,
      value: '--',
      detail: 'vent réel indisponible'
    });
    expect(getWindStripReading(data({ trueWind: null }), 'meteo', true).detail)
      .toBe('RÉEL indisponible · repli MÉTÉO · GRIB');
  });

  it('persiste uniquement un mode valide', () => {
    expect(parseWindStripMode('real')).toBe('real');
    expect(parseWindStripMode('invalide')).toBeNull();
    writeWindStripMode('apparent');
    expect(window.localStorage.getItem(WIND_STRIP_MODE_KEY)).toBe('apparent');
    expect(readWindStripMode()).toBe('apparent');
  });
});
