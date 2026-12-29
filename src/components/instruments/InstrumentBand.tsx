import React from 'react';
import type { NavigationData } from '../../types';
import { formatCoordinate } from '../../utils/formatCoordinate';
import { useWindStrip } from '../../hooks/useWindStrip';
import { WIND_STRIP_MODE_LABELS, WIND_STRIP_MODES } from '../../utils/windStrip';
import {
  FLOATING_INSTRUMENT_LABELS,
  FLOATING_INSTRUMENT_TYPES,
  parseFloatingInstrumentType,
  type FloatingInstrumentType
} from '../../utils/floatingInstrument';

interface InstrumentBandProps {
  data: NavigationData;
  view?: 'coastal' | 'overview';
  floatingInstrument?: FloatingInstrumentType | null;
  onFloatingInstrumentChange?: (type: FloatingInstrumentType | null) => void;
}

/** Bandeau d'instruments partagé par COASTAL et OVERVIEW (#220).
 *
 * Le mode utilisateur est persisté et synchronisé entre les instances. RÉEL
 * est le choix par défaut ; si ses données disparaissent, MÉTÉO est utilisé
 * avec un avertissement visible. Un choix RÉEL explicite sans donnée reste
 * en indisponibilité, sans repli silencieux. */
const InstrumentBand: React.FC<InstrumentBandProps> = ({
  data,
  view = 'overview',
  floatingInstrument = null,
  onFloatingInstrumentChange
}) => {
  const { mode, showFallback, reading, changeMode } = useWindStrip(data);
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
        {view === 'overview' && onFloatingInstrumentChange && (
          <label className="instrument-band-floating-select">
            <span>FLOTTANT</span>
            <select
              aria-label="Instrument flottant du bandeau"
              data-testid={`${view}-floating-select`}
              value={floatingInstrument ?? ''}
              onChange={event => onFloatingInstrumentChange(parseFloatingInstrumentType(event.target.value))}
            >
              <option value="">Aucun</option>
              {FLOATING_INSTRUMENT_TYPES.map(type => (
                <option key={type} value={type}>{FLOATING_INSTRUMENT_LABELS[type]}</option>
              ))}
            </select>
          </label>
        )}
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
