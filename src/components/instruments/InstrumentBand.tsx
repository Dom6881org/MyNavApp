import React from 'react';
import type { NavigationData } from '../../types';
import { formatCoordinate } from '../../utils/formatCoordinate';
import { useWindStrip } from '../../hooks/useWindStrip';
import { WIND_STRIP_MODE_LABELS, WIND_STRIP_MODES } from '../../utils/windStrip';
import {
  FLOATING_INSTRUMENT_LABELS,
  type FloatingInstrumentType
} from '../../utils/floatingInstrument';

type InstrumentBandView = 'coastal' | 'overview' | 'routing';
type FloatingBandView = Exclude<InstrumentBandView, 'coastal'>;

interface InstrumentBandProps {
  data: NavigationData;
  view?: InstrumentBandView;
  floatingInstrument?: FloatingInstrumentType | null;
  onFloatingInstrumentChange?: (type: FloatingInstrumentType | null) => void;
}

/** Icône de la tuile : le clic ouvre la fenêtre, le clic sur l'icône active
 * la minimise (#249). Le libellé accessible distingue les instruments d'une
 * même tuile SOG · COG. */
const FloatingButton: React.FC<{
  view: FloatingBandView;
  type: FloatingInstrumentType;
  active: boolean;
  onChange: (type: FloatingInstrumentType | null) => void;
}> = ({ view, type, active, onChange }) => {
  const label = FLOATING_INSTRUMENT_LABELS[type];
  return (
    <button
      type="button"
      className={`instrument-band-floating-button${active ? ' active' : ''}`}
      data-testid={`${view}-float-${type}`}
      aria-label={`${active ? 'Minimiser' : 'Afficher'} l’instrument flottant ${label.toLowerCase()}`}
      aria-pressed={active}
      title={`${label} · fenêtre flottante`}
      onClick={() => onChange(active ? null : type)}
    >
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
        <path
          d="M7 15 L15 7 M10 7 H15 V12 M7 12 V15 H10 M17 9 L9 17"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
};

/** Bandeau d'instruments partagé par COASTAL, OVERVIEW et ROUTING (#220).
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
  const viewLabel = view === 'coastal' ? 'COASTAL' : view === 'routing' ? 'ROUTING' : 'OVERVIEW';
  const floatingView: FloatingBandView | null = view === 'coastal' ? null : view;
  const position = data.position;
  const sog = data.speed?.sog ?? null;
  const cog = data.compass?.cog ?? null;
  const depth = data.depth?.depth ?? null;
  const localTime = data.gpsTime?.localTime ?? null;

  const floatingButton = (type: FloatingInstrumentType) =>
    floatingView && onFloatingInstrumentChange ? (
      <FloatingButton
        key={type}
        view={floatingView}
        type={type}
        active={floatingInstrument === type}
        onChange={onFloatingInstrumentChange}
      />
    ) : null;

  const floatingActions = (types: FloatingInstrumentType[]) =>
    floatingView && onFloatingInstrumentChange ? (
      <div className="instrument-band-floating-actions">
        {types.map(type => floatingButton(type))}
      </div>
    ) : null;

  return (
    <section className="instrument-band" data-testid={`${view}-band`} aria-label={`${viewLabel} · bandeau`}>
      <div className="instrument-band-header">
        <strong>{viewLabel} · BANDEAU</strong>
      </div>
      <div className="overview-panel instrument-band-grid" role="group" aria-label={viewLabel}>
        <div className="overview-tile" data-testid={`${view}-course`}>
          <span className="overview-tile-label">SOG · COG</span>
          <strong className="overview-tile-value">
            {sog === null && cog === null
              ? '--'
              : `${sog === null ? '--' : `${sog.toFixed(1)} kn`} · ${cog === null ? '--' : `${Math.round(cog)}°`}`}
          </strong>
          {floatingActions(['speed', 'compass'])}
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
          {floatingActions(['wind'])}
        </div>

        <div className="overview-tile" data-testid={`${view}-depth`}>
          <span className="overview-tile-label">DEPTH</span>
          <strong className="overview-tile-value">{depth === null ? '--' : `${depth.toFixed(1)} m`}</strong>
          {floatingActions(['depth'])}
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
