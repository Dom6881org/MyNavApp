import React from 'react';

/** Colonne de profondeur partagée par COASTAL et le central HELM (#219).
 *
 * 0 m est en bas, l'eau remplit la colonne jusqu'au marqueur. Les zones
 * rouge 0–2 m / orange 2–3 m / vert au-dessus et l'échelle adaptative
 * sont identiques aux deux vues. #229 : l'échelle monte jusqu'à 1000 m. */

/** Seuil d'alerte profondeur (m) — spec reset COASTAL : 2 m. */
export const DEPTH_ALERT_THRESHOLD = 2;
/** Fin de zone orange (m). */
const CAUTION_DEPTH = 3;
/** Étendue nominale de l'échelle (m). */
const BASE_MAX = 15;
/** Échelles adaptatives et pas de graduations lisibles (#229).
 * En dessous de 30 m, comportement inchangé (15 puis 30 m) ; au-delà,
 * l'échelle monte jusqu'à 1000 m avec des graduations adaptées. */
const DEPTH_SCALES = [
  { max: 15, tickStep: 5 },
  { max: 30, tickStep: 5 },
  { max: 60, tickStep: 10 },
  { max: 120, tickStep: 20 },
  { max: 250, tickStep: 50 },
  { max: 500, tickStep: 100 },
  { max: 1000, tickStep: 200 }
] as const;

// Géométrie SVG (viewBox 240×560) : colonne x 30→140, 0 m à y=560.
const COL_X0 = 30;
const COL_X1 = 140;
const COL_W = COL_X1 - COL_X0;
const BASE_Y = 560;
const VB_W = 240;

interface DepthScale {
  scaleMax: number;
  tickStep: number;
  extended: boolean;
}

/** Échelle adaptative commune : 15 m par défaut, 30 m au-delà de 15 m,
 * puis paliers lisibles jusqu'à 1000 m (#229). */
function getDepthScale(depth: number | null): DepthScale {
  if (depth === null) {
    return { scaleMax: BASE_MAX, tickStep: 5, extended: false };
  }
  const scale = DEPTH_SCALES.find((s) => depth <= s.max)
    ?? DEPTH_SCALES[DEPTH_SCALES.length - 1];
  return {
    scaleMax: scale.max,
    tickStep: scale.tickStep,
    extended: scale.max > BASE_MAX
  };
}

interface DepthScaleBadgeProps {
  depth: number | null;
  testId?: string;
}

/** Badge d'échelle dans le header, utilisé par les deux cartes. */
export const DepthScaleBadge: React.FC<DepthScaleBadgeProps> = ({
  depth,
  testId = 'coastal-depth-scale-badge'
}) => {
  const { scaleMax, extended } = getDepthScale(depth);
  return extended ? (
    <span className="coastal-depth-scale-badge" data-testid={testId}>
      {scaleMax === 30 ? 'échelle ×2' : `échelle 0–${scaleMax} m`}
    </span>
  ) : null;
};

interface DepthInstrumentProps {
  depth: number | null;
  temperature: number | null;
  /** Seuil d'alarme configuré (pied « ALARME X m ») — 2.0 par défaut. */
  alarmDepth?: number | null;
  /** Alarme remontée par la sonde (fraise l'alerte visuelle). */
  sensorAlarm?: boolean;
  /** Préfixe des testids : coastal-depth par défaut, helm-depth en HELM. */
  testIdPrefix?: string;
}

const DepthInstrument: React.FC<DepthInstrumentProps> = ({
  depth,
  temperature,
  alarmDepth = null,
  sensorAlarm = false,
  testIdPrefix = 'coastal-depth'
}) => {
  const { scaleMax, tickStep } = getDepthScale(depth);
  const pxPerM = BASE_Y / scaleMax;
  const yOf = (m: number) => BASE_Y - m * pxPerM;
  // Garde les glyphes des graduations 0 m et max dans le viewBox.
  const tickLabelY = (m: number) => Math.max(12, Math.min(BASE_Y - 4, yOf(m) + 4));

  // Alerte ≤ 2 m (spec Dom) OU alarme de la sonde.
  const alarm =
    depth !== null && (depth <= DEPTH_ALERT_THRESHOLD || sensorAlarm);

  const markerY = depth === null ? null : Math.max(0, Math.min(BASE_Y, yOf(depth)));
  const ticks: number[] = [];
  for (let m = 0; m <= scaleMax; m += tickStep) ticks.push(m);
  const testId = (suffix: string) => `${testIdPrefix}-${suffix}`;

  return (
    <div className="depth-instrument" data-testid={testId('instrument')}>
      {alarm && depth !== null && (
        <div
          className="coastal-depth-alert"
          role="alert"
          data-testid={testId('alert')}
        >
          ⚠ PROFONDEUR {depth.toFixed(1)} M — TROP PEU PROFOND
        </div>
      )}
      <div className="coastal-depth-value" data-testid={testId('value')}>
        <strong className={alarm ? 'alarm' : undefined}>
          {depth === null ? '--' : depth.toFixed(1)}
        </strong>
        <span>m</span>
      </div>
      <div className="coastal-depth-stage">
        <svg
          className={`coastal-depth-column${alarm ? ' alarm' : ''}`}
          data-testid={testId('column')}
          viewBox={`0 0 ${VB_W} ${BASE_Y}`}
          role="img"
          aria-label={`Colonne de profondeur, 0 mètre en bas, échelle 0 à ${scaleMax} mètres`}
        >
          {/* Zones de couleur — 0 m EN BAS : rouge 0–2, orange 2–3, vert ensuite. */}
          {alarm ? (
            <rect
              className="coastal-depth-zone-danger"
              data-testid={testId('zone-red')}
              x={COL_X0}
              y={yOf(scaleMax)}
              width={COL_W}
              height={BASE_Y}
            />
          ) : (
            <>
              <rect
                className="coastal-depth-zone-safe"
                x={COL_X0}
                y={yOf(scaleMax)}
                width={COL_W}
                height={yOf(CAUTION_DEPTH) - yOf(scaleMax)}
              />
              <rect
                className="coastal-depth-zone-caution"
                x={COL_X0}
                y={yOf(CAUTION_DEPTH)}
                width={COL_W}
                height={yOf(DEPTH_ALERT_THRESHOLD) - yOf(CAUTION_DEPTH)}
              />
              <rect
                className="coastal-depth-zone-danger"
                data-testid={testId('zone-red')}
                x={COL_X0}
                y={yOf(DEPTH_ALERT_THRESHOLD)}
                width={COL_W}
                height={BASE_Y - yOf(DEPTH_ALERT_THRESHOLD)}
              />
            </>
          )}
          {/* Eau : voile translucide du bas (0 m) jusqu'au marqueur. */}
          {markerY !== null && (
            <rect
              className={alarm ? 'coastal-depth-water alarm' : 'coastal-depth-water'}
              x={COL_X0}
              y={markerY}
              width={COL_W}
              height={BASE_Y - markerY}
            />
          )}
          {/* Graduations : 0 m en bas, pas adapté à l'échelle. */}
          {ticks.map((m) => (
            <g key={m} className="coastal-depth-tick">
              <line x1={COL_X0 - 10} y1={yOf(m)} x2={COL_X0} y2={yOf(m)} />
              <text x={COL_X0 - 16} y={tickLabelY(m)}>
                {m}
              </text>
            </g>
          ))}
          {/* Marqueur de profondeur actuelle. */}
          {markerY !== null && (
            <g
              className="coastal-depth-marker"
              data-testid={testId('marker')}
              data-depth={depth?.toFixed(1)}
            >
              <line x1={COL_X0} y1={markerY} x2={COL_X1} y2={markerY} />
              <circle cx={COL_X1} cy={markerY} r={6} />
              <text x={COL_X1 + 16} y={markerY + 6}>
                {depth?.toFixed(1)} m
              </text>
            </g>
          )}
          {depth === null && (
            <g className="coastal-depth-unavailable" data-testid={testId('unavailable')}>
              <text x={85} y={270} textAnchor="middle">
                profondeur
              </text>
              <text x={85} y={290} textAnchor="middle">
                indisponible
              </text>
            </g>
          )}
        </svg>
      </div>
      <div className="coastal-depth-foot" data-testid={testId('foot')}>
        <span className="helm-readout">
          <span className="helm-readout-lbl">TEMP</span>
          <strong>{temperature === null ? '--' : `${temperature.toFixed(1)}°`}</strong>
        </span>
        <span className="helm-readout">
          <span className="helm-readout-lbl">ALARME</span>
          <strong>
            {(alarmDepth ?? DEPTH_ALERT_THRESHOLD).toFixed(1)} m
          </strong>
        </span>
      </div>
    </div>
  );
};

export default DepthInstrument;
