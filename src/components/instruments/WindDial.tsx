import React from 'react';
import { formatRelativeAngle, normalizeDeg, normalizeRelativeDeg, polarToXY } from '../../utils/instrumentPrimitives';

/** Cadran de vent RELATIF AU BATEAU, façon Raymarine (#188).
 *
 * Rose proue-en-haut, wedges rouge bâbord / vert tribord.
 * #230 : les DEUX flèches sont visibles simultanément, sans switch —
 * vent RÉEL en ambre (TWA), vent APPARENT en bleu (AWA).
 * TWS et TWA du vent vrai restent affichés directement sur le cadran (#218).
 *
 * Classes PROPRES (.wind-*) — leçon collision CSS #180. */

interface WindDialProps {
  /** Direction absolue du vent vrai, conservée pour compatibilité API.
   * Non affichée sur la rosace depuis #218 pour éviter la confusion avec TWA. */
  twdDeg: number | null;
  /** Force du vent vrai (nœuds). */
  twsKts: number | null;
  /** Angle du vent APPARENT par rapport à la proue. */
  awaDeg?: number | null;
  /** Angle du vent VRAI par rapport à la proue. */
  twaDeg?: number | null;
  size?: number;
  /** #180 retour n°9 : le cadran occupe tout l'espace disponible. */
  fill?: boolean;
}

const R = 88;
const CX = 100;
const CY = 100;
const WEDGE_IN = 66;
const WEDGE_OUT = 84;
const WEDGE_HALF = 50;

function wedgePath(angleStart: number, angleEnd: number): string {
  const p1 = polarToXY(CX, CY, WEDGE_OUT, angleStart);
  const p2 = polarToXY(CX, CY, WEDGE_OUT, angleEnd);
  const p3 = polarToXY(CX, CY, WEDGE_IN, angleEnd);
  const p4 = polarToXY(CX, CY, WEDGE_IN, angleStart);
  return (
    'M ' + p1.x + ' ' + p1.y + ' A ' + WEDGE_OUT + ' ' + WEDGE_OUT + ' 0 0 1 ' + p2.x + ' ' + p2.y + ' ' +
    'L ' + p3.x + ' ' + p3.y + ' A ' + WEDGE_IN + ' ' + WEDGE_IN + ' 0 0 0 ' + p4.x + ' ' + p4.y + ' Z'
  );
}

const WindDial: React.FC<WindDialProps> = ({
  twsKts,
  awaDeg = null,
  twaDeg = null,
  size = 170,
  fill = false
}) => {
  const awa = awaDeg ?? null;
  const twa = twaDeg ?? null;

  // #230 : deux angles indépendants, aucune bascule.
  const trueNeedle = twa === null ? null : normalizeDeg(twa);
  const apparentNeedle = awa === null ? null : normalizeDeg(awa);
  const trueRelative = twa === null ? null : normalizeRelativeDeg(twa);
  const apparentRelative = awa === null ? null : normalizeRelativeDeg(awa);
  const twaDisplay = formatRelativeAngle(twa);

  const ticks: { angle: number; major: boolean }[] = [];
  for (let a = 60; a <= 180; a += 30) {
    const angles = a === 180 ? [180] : [a, 360 - a];
    for (const angle of angles) {
      ticks.push({ angle, major: a === 90 || a === 180 });
    }
  }

  const arrowPoints = (angle: number | null) => {
    if (angle === null) return null;
    return {
      tip: polarToXY(CX, CY, R - 14, angle),
      headBaseA: polarToXY(CX, CY, R - 30, angle + 4),
      headBaseB: polarToXY(CX, CY, R - 30, angle - 4),
      shaftStart: polarToXY(CX, CY, 34, angle),
      shaftEnd: polarToXY(CX, CY, R - 28, angle)
    };
  };
  const trueArrow = arrowPoints(trueNeedle);
  const apparentArrow = arrowPoints(apparentNeedle);

  const noWindData = twsKts === null && twa === null && awa === null;
  const unavailable: string[] = [];
  if (twa === null) unavailable.push('true wind unavailable');
  if (awa === null) unavailable.push('apparent wind unavailable');
  if (twsKts === null && twa !== null) unavailable.push('true wind data incomplete');
  const unavailableLabel = noWindData ? 'no wind data' : unavailable.join(' · ');

  const ariaParts: string[] = [];
  if (trueRelative !== null) {
    ariaParts.push('True wind ' + Math.round(trueRelative) + ' degrees relative to the bow');
  }
  if (apparentRelative !== null) {
    ariaParts.push('Apparent wind ' + Math.round(apparentRelative) + ' degrees relative to the bow');
  }
  if (ariaParts.length === 0) {
    ariaParts.push(noWindData ? 'no wind data' : 'wind angle unavailable');
  }
  const ariaLabel =
    'Wind dial, ' + ariaParts.join(', ') +
    ', TWS ' + (twsKts === null ? 'unavailable' : twsKts.toFixed(0) + ' knots') +
    ', TWA ' + (twa === null ? 'unavailable' : Math.round(Math.abs(normalizeRelativeDeg(twa))) + ' degrees relative to the bow');

  return (
    <svg
      className="wind-dial"
      viewBox="0 0 200 200"
      width={fill ? '100%' : size}
      height={fill ? '100%' : size}
      role="img"
      aria-label={ariaLabel}
    >
      <circle cx={CX} cy={CY} r={R} className="wind-dial-virole" />

      <path d={wedgePath(-WEDGE_HALF, 0)} className="wind-wedge-port" data-testid="wind-wedge-port" />
      <path d={wedgePath(0, WEDGE_HALF)} className="wind-wedge-starboard" data-testid="wind-wedge-starboard" />

      {ticks.map((t) => {
        const outer = polarToXY(CX, CY, R - 8, t.angle);
        const inner = polarToXY(CX, CY, R - 8 - (t.major ? 8 : 5), t.angle);
        return (
          <line
            key={t.angle}
            x1={outer.x}
            y1={outer.y}
            x2={inner.x}
            y2={inner.y}
            className={t.major ? 'wind-tick wind-tick-major' : 'wind-tick'}
          />
        );
      })}

      {([30, 60, 90, 120] as const).flatMap((a) =>
        ([a, 360 - a] as const).map((angle) => {
          const p = polarToXY(CX, CY, R - 26, angle);
          return (
            <text
              key={angle}
              x={p.x}
              y={p.y + 4}
              textAnchor="middle"
              className="wind-cardinal"
            >
              {a}
            </text>
          );
        })
      )}
      <text
        x={polarToXY(CX, CY, R - 26, 180).x}
        y={polarToXY(CX, CY, R - 26, 180).y + 4}
        textAnchor="middle"
        className="wind-cardinal"
      >
        180
      </text>

      {/* #230 : flèche APPARENT en bleu */}
      {apparentArrow && (
        <g className="wind-needle-apparent" data-testid="wind-arrow-apparent">
          <line
            x1={apparentArrow.shaftStart.x}
            y1={apparentArrow.shaftStart.y}
            x2={apparentArrow.shaftEnd.x}
            y2={apparentArrow.shaftEnd.y}
          />
          <polygon
            points={apparentArrow.tip.x + ',' + apparentArrow.tip.y + ' ' + apparentArrow.headBaseA.x + ',' + apparentArrow.headBaseA.y + ' ' + apparentArrow.headBaseB.x + ',' + apparentArrow.headBaseB.y}
          />
        </g>
      )}
      {/* #230 : flèche RÉEL en ambre */}
      {trueArrow && (
        <g className="wind-needle-true" data-testid="wind-arrow-true">
          <line
            x1={trueArrow.shaftStart.x}
            y1={trueArrow.shaftStart.y}
            x2={trueArrow.shaftEnd.x}
            y2={trueArrow.shaftEnd.y}
          />
          <polygon
            points={trueArrow.tip.x + ',' + trueArrow.tip.y + ' ' + trueArrow.headBaseA.x + ',' + trueArrow.headBaseA.y + ' ' + trueArrow.headBaseB.x + ',' + trueArrow.headBaseB.y}
          />
        </g>
      )}

      <polygon
        points={CX + ',' + (CY - 30) + ' ' + (CX - 9) + ',' + (CY + 20) + ' ' + CX + ',' + (CY + 12) + ' ' + (CX + 9) + ',' + (CY + 20)}
        className="wind-boat"
      />

      <text x={CX} y={CY - 69} textAnchor="middle" className="wind-dial-true-label">
        VENT VRAI
      </text>
      <text x={CX} y={CY - 53} textAnchor="middle" className="wind-dial-true-readout">
        <tspan className="wind-dial-true-readout-label">TWS </tspan>
        <tspan className="wind-dial-true-value" data-testid="wind-dial-tws">
          {twsKts === null ? '--' : twsKts.toFixed(0) + ' kt'}
        </tspan>
      </text>
      <text x={CX} y={CY - 38} textAnchor="middle" className="wind-dial-true-readout">
        <tspan className="wind-dial-true-readout-label">TWA </tspan>
        <tspan className="wind-dial-true-value" data-testid="wind-dial-twa">
          {twaDisplay}
        </tspan>
      </text>
      {/* #230 : légende des deux flèches, couleurs cohérentes avec les readouts. */}
      <text x={CX} y={CY + 45} textAnchor="middle" className="wind-dial-mode-label">
        <tspan className="wind-dial-legend-true">VRAI (ambre)</tspan>
        <tspan> · </tspan>
        <tspan className="wind-dial-legend-apparent">APPARENT (bleu)</tspan>
      </text>

      {unavailableLabel && (
        <text
          x={CX}
          y={CY + 76}
          textAnchor="middle"
          className="wind-no-data"
          data-testid="wind-no-data"
        >
          {unavailableLabel}
        </text>
      )}
    </svg>
  );
};

export default WindDial;
