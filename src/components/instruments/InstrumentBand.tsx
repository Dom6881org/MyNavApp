import React, { useEffect, useRef, useState } from 'react';
import type { NavigationData } from '../../types';
import { formatCoordinate } from '../../utils/formatCoordinate';
import {
  WIND_STRIP_MODE_EVENT,
  WIND_STRIP_MODE_KEY,
  WIND_STRIP_MODE_LABELS,
  WIND_STRIP_MODES,
  getWindStripReading,
  hasApparentWind,
  hasMeteoWind,
  hasRealWind,
  parseWindStripMode,
  publishWindStripMode,
  readWindStripMode,
  type WindStripMode
} from '../../utils/windStrip';

interface InstrumentBandProps {
  data: NavigationData;
  view?: 'coastal' | 'overview';
}

/** Bandeau d'instruments partagé par COASTAL et OVERVIEW (#220).
 *
 * Le mode utilisateur est persisté et synchronisé entre les instances. RÉEL
 * est le choix par défaut ; si ses données disparaissent, MÉTÉO est utilisé
 * avec un avertissement visible. Un choix RÉEL explicite sans donnée reste
 * en indisponibilité, sans repli silencieux. */
const InstrumentBand: React.FC<InstrumentBandProps> = ({ data, view = 'overview' }) => {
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
  const viewLabel = view === 'coastal' ? 'COASTAL' : 'OVERVIEW';
  const position = data.position;
  const sog = data.speed?.sog ?? null;
  const cog = data.compass?.cog ?? null;
  const depth = data.depth?.depth ?? null;
  const localTime = data.gpsTime?.localTime ?? null;

  return (
    <section className="instrument-band" data-testid={`${view}-band`} aria-label={`${viewLabel} · bandeau`}>
      <div className="instrument-band-header">
        <strong>{viewLabel} · BANDEAU</strong>
        <span data-testid={`${view}-band-mode`}>
          mode partagé : {WIND_STRIP_MODE_LABELS[mode]}{showFallback ? ' · repli' : ''}
        </span>
      </div>
      <div className="overview-panel instrument-band-grid" role="group" aria-label={viewLabel}>
        <div className="overview-tile" data-testid={`${view}-course`}>
          <span className="overview-tile-label">SOG · COG</span>
          <strong className="overview-tile-value">
            {sog === null && cog === null
              ? '--'
              : `${sog === null ? '--' : `${sog.toFixed(1)} kn`} · ${cog === null ? '--' : `${Math.round(cog)}°`}`}
          </strong>
        </div>

        <div className={`overview-tile wind-strip-tile${showFallback ? ' fallback' : ''}`} data-testid={`${view}-wind`}>
          <span className="overview-tile-label wind-strip-label">WIND · {WIND_STRIP_MODE_LABELS[mode]}</span>
          <div
            className="wind-strip-switch"
            role="group"
            aria-label={`Mode du vent ${WIND_STRIP_MODE_LABELS[mode]}`}
            data-testid={`${view}-wind-mode-switch`}
          >
            {WIND_STRIP_MODES.map((item) => (
              <button
                key={item}
                type="button"
                className={item === mode ? 'active' : ''}
                aria-pressed={item === mode}
                onClick={() => changeMode(item)}
              >
                {WIND_STRIP_MODE_LABELS[item]}
              </button>
            ))}
          </div>
          <strong className={`overview-tile-value wind-strip-value wind-strip-${mode}${reading.available ? '' : ' unavailable'}`}>
            {reading.value}
          </strong>
          <small className="wind-strip-detail" data-testid={`${view}-wind-detail`}>{reading.detail}</small>
        </div>

        <div className="overview-tile" data-testid={`${view}-depth`}>
          <span className="overview-tile-label">DEPTH</span>
          <strong className="overview-tile-value">{depth === null ? '--' : `${depth.toFixed(1)} m`}</strong>
        </div>
        <div className="overview-tile" data-testid={`${view}-time`}>
          <span className="overview-tile-label">TIME</span>
          <strong className="overview-tile-value">{localTime ?? '--'}</strong>
        </div>
        <div className="overview-tile overview-tile-position" data-testid={`${view}-position`}>
          <span className="overview-tile-label">POSITION</span>
          <strong className="overview-tile-value overview-tile-coords">
            {position === null
              ? '--'
              : `${formatCoordinate(position.latitude, true)} · ${formatCoordinate(position.longitude, false)}`}
          </strong>
        </div>
      </div>
    </section>
  );
};

export default InstrumentBand;
