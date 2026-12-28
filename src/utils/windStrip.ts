import type { NavigationData } from '../types';
import { formatRelativeAngle, normalizeDeg } from './instrumentPrimitives';

/** Modes de la tuile WIND du bandeau COASTAL/OVERVIEW (#220). */
export const WIND_STRIP_MODES = ['meteo', 'real', 'apparent'] as const;
export type WindStripMode = (typeof WIND_STRIP_MODES)[number];

export const WIND_STRIP_MODE_KEY = 'mynav:wind-strip-mode';
export const WIND_STRIP_MODE_EVENT = 'mynav:wind-strip-mode-change';

export const WIND_STRIP_MODE_LABELS: Record<WindStripMode, string> = {
  meteo: 'MÉTÉO',
  real: 'RÉEL',
  apparent: 'APPARENT'
};

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** Direction absolue normalisée, sans réutiliser le vent de prévision. */
export function formatAbsoluteAngle(value: number | null | undefined): string {
  if (!isFiniteNumber(value)) return '--';
  return `${Math.round(normalizeDeg(value))}°`;
}

export function hasMeteoWind(data: NavigationData): boolean {
  const wind = data.wind;
  return Boolean(
    wind &&
    isFiniteNumber(wind.speed) && wind.speed >= 0 &&
    isFiniteNumber(wind.direction)
  );
}

export function hasRealWind(data: NavigationData): boolean {
  const wind = data.trueWind;
  return Boolean(
    wind &&
    isFiniteNumber(wind.speedKnots) && wind.speedKnots >= 0 &&
    isFiniteNumber(wind.angleDegrees)
  );
}

export function hasApparentWind(data: NavigationData): boolean {
  const wind = data.apparentWind;
  return Boolean(
    wind &&
    isFiniteNumber(wind.speedKnots) && wind.speedKnots >= 0 &&
    isFiniteNumber(wind.angleDegrees)
  );
}

export function hasWindStripMode(data: NavigationData, mode: WindStripMode): boolean {
  if (mode === 'meteo') return hasMeteoWind(data);
  if (mode === 'real') return hasRealWind(data);
  return hasApparentWind(data);
}

/** Seul un mode exact est persisté ; une valeur corrompue ne bloque pas l'app. */
export function parseWindStripMode(value: string | null): WindStripMode | null {
  if (value === 'meteo' || value === 'real' || value === 'apparent') return value;
  return null;
}

export function readWindStripMode(): WindStripMode | null {
  if (typeof window === 'undefined') return null;
  try {
    return parseWindStripMode(window.localStorage.getItem(WIND_STRIP_MODE_KEY));
  } catch {
    return null;
  }
}

export function writeWindStripMode(mode: WindStripMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WIND_STRIP_MODE_KEY, mode);
  } catch {
    // Le choix reste partagé dans la vue même si le stockage est indisponible.
  }
}

/** Persiste et synchronise les instances COASTAL/OVERVIEW de la même page. */
export function publishWindStripMode(mode: WindStripMode): void {
  writeWindStripMode(mode);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<WindStripMode>(WIND_STRIP_MODE_EVENT, { detail: mode }));
  }
}

export interface WindStripReading {
  available: boolean;
  value: string;
  detail: string;
}

const unavailableReading = (mode: WindStripMode, fallback: boolean): WindStripReading => {
  const detail = mode === 'meteo'
    ? 'prévision indisponible'
    : mode === 'real'
      ? 'vent réel indisponible'
      : 'vent apparent indisponible';
  return {
    available: false,
    value: '--',
    detail: fallback && mode === 'meteo'
      ? `RÉEL indisponible · repli MÉTÉO · ${detail}`
      : detail
  };
};

/** Lecture pure des trois modes. `fallback` signale un repli RÉEL -> MÉTÉO. */
export function getWindStripReading(
  data: NavigationData,
  mode: WindStripMode,
  fallback = false
): WindStripReading {
  if (mode === 'meteo') {
    const wind = data.wind;
    if (!wind || !hasMeteoWind(data)) return unavailableReading(mode, fallback);
    return {
      available: true,
      value: `${wind.speed.toFixed(0)} kt · ${formatAbsoluteAngle(wind.direction)}`,
      detail: fallback
        ? `RÉEL indisponible · repli MÉTÉO · ${wind.source}`
        : `TWD · TWS · ${wind.source}`
    };
  }

  if (mode === 'real') {
    const wind = data.trueWind;
    if (!wind || !hasRealWind(data)) return unavailableReading(mode, fallback);
    // TWD n'est affiché que si une source dédiée le fournit. La prévision
    // `data.wind` ne doit jamais être présentée comme le vent réel mesuré.
    const twd = isFiniteNumber(wind.directionDegrees)
      ? ` · TWD ${formatAbsoluteAngle(wind.directionDegrees)}`
      : '';
    return {
      available: true,
      value: `${wind.speedKnots.toFixed(0)} kt · ${formatRelativeAngle(wind.angleDegrees)}`,
      detail: `TWS · TWA${twd}`
    };
  }

  const wind = data.apparentWind;
  if (!wind || !hasApparentWind(data)) return unavailableReading(mode, fallback);
  return {
    available: true,
    value: `${wind.speedKnots.toFixed(0)} kt · ${formatRelativeAngle(wind.angleDegrees)}`,
    detail: 'AWS · AWA'
  };
}
