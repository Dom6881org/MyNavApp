import { useEffect, useRef, useState } from 'react';
import type { NavigationData } from '../types';
import {
  WIND_STRIP_MODE_EVENT,
  WIND_STRIP_MODE_KEY,
  getWindStripReading,
  hasApparentWind,
  hasMeteoWind,
  hasRealWind,
  parseWindStripMode,
  publishWindStripMode,
  readWindStripMode,
  type WindStripMode,
  type WindStripReading
} from '../utils/windStrip';

export interface WindStripState {
  mode: WindStripMode;
  fallback: boolean;
  showFallback: boolean;
  reading: WindStripReading;
  changeMode: (next: WindStripMode) => void;
}

/** Lecture du vent du bandeau, partagée par le bandeau et la fenêtre flottante (#233).
 *
 * Le mode utilisateur est persisté et synchronisé entre les instances. RÉEL
 * est le choix par défaut ; si ses données disparaissent, MÉTÉO est utilisé
 * avec un avertissement visible. Un choix RÉEL explicite sans donnée reste
 * en indisponibilité, sans repli silencieux. */
export function useWindStrip(data: NavigationData): WindStripState {
  const [mode, setMode] = useState<WindStripMode>(() => readWindStripMode() ?? 'real');
  const [fallback, setFallback] = useState(false);
  const modeRef = useRef(mode);
  const fallbackRef = useRef(fallback);
  modeRef.current = mode;
  fallbackRef.current = fallback;

  const realAvailable = hasRealWind(data);
  const meteoAvailable = hasMeteoWind(data);
  const apparentAvailable = hasApparentWind(data);
  const availabilityKey = `${realAvailable ? '1' : '0'}${meteoAvailable ? '1' : '0'}${apparentAvailable ? '1' : '0'}`;
  const previousAvailabilityKey = useRef<string | null>(null);

  // Ne réagir qu'aux changements de disponibilités, pas au clic sur un mode :
  // un RÉEL explicitement choisi sans donnée doit afficher son indisponibilité.
  useEffect(() => {
    const previousKey = previousAvailabilityKey.current;
    previousAvailabilityKey.current = availabilityKey;
    if (previousKey === availabilityKey) return;

    const currentMode = modeRef.current;
    const currentFallback = fallbackRef.current;
    if (currentMode === 'real' && !realAvailable && meteoAvailable) {
      setMode('meteo');
      setFallback(true);
      return;
    }
    if (currentFallback && realAvailable) {
      setMode('real');
      setFallback(false);
      return;
    }
    const currentAvailable = currentMode === 'real'
      ? realAvailable
      : currentMode === 'meteo'
        ? meteoAvailable
        : apparentAvailable;
    if (!currentAvailable) setFallback(false);
  }, [availabilityKey, realAvailable, meteoAvailable, apparentAvailable]);

  useEffect(() => {
    const onModeChange = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      const next = typeof detail === 'string' ? parseWindStripMode(detail) : null;
      if (next) {
        setMode(next);
        setFallback(false);
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== WIND_STRIP_MODE_KEY) return;
      const next = parseWindStripMode(event.newValue);
      if (next) {
        setMode(next);
        setFallback(false);
      }
    };
    window.addEventListener(WIND_STRIP_MODE_EVENT, onModeChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(WIND_STRIP_MODE_EVENT, onModeChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const changeMode = (next: WindStripMode) => {
    setMode(next);
    setFallback(false);
    publishWindStripMode(next);
  };

  const showFallback = fallback && mode === 'meteo' && !realAvailable;
  const reading = getWindStripReading(data, mode, showFallback);
  return { mode, fallback, showFallback, reading, changeMode };
}

export default useWindStrip;
