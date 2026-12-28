import React from 'react';
import { normalizeDeg, polarToXY } from '../../utils/instrumentPrimitives';

/** Demi-cadran compas (#216, maquette validée par Dom le 28/12/2026) —
 * reprise du style du cadran COURSE-UP complet :
 * - viewBox 0 0 220 160, anneau cx=110 cy=140 r=104 / rose r=88 ;
 * - rose tournée de -COG autour de (110,140) ;
 * - cardinaux et degrés CONTRE-ROTÉS pour rester droits (E notamment) ;
 * - COG 22 px et HDG 14 px ambre DANS le cadran, comme le cadran complet ;
 * - proue/lubber rouges, marque HDG ambre sur le pourtour (#205).
 *
 * Classes .compass-half-* DÉDIÉES (pas .compass-dial ni .compass-cardinal)
 * pour éviter les règles legacy d'App.css qui cassent le rendu. */

interface CompassHalfDialProps {
  /** Cap sur le fond (COG) — pilote la rotation de la rose. */
  cog: number | null;
  /** Cap compas (HDG) — affiché en lecture secondaire. */
  heading?: number | null;
  /** Le demi-cadran occupe tout l'espace disponible de son conteneur. */
  fill?: boolean;
  /** Largeur en pixels quand fill = false (défaut legacy 210 px). */
  size?: number;
}

const CX = 110;
const CY = 140;
const R_OUTER = 104;
const R_ROSE = 88;

const CompassHalfDial: React.FC<CompassHalfDialProps> = ({
  cog,
  heading = null,
  fill = false,
  size = 210
}) => {
  const course = cog ?? heading ?? 0;
  const roseRotation = -course;
  const cogLabel = cog === null ? 'COG : --' : `COG : ${Math.round(normalizeDeg(cog))}`;
  const hdgLabel = heading === null ? 'HDG : --' : `HDG : ${Math.round(normalizeDeg(heading))}°`;
  const hdgMarkRotation =
    cog === null || heading === null ? null : normalizeDeg(heading - cog);

  const cardinal = (angle: number, label: string, highlight = false) => {
    const p = polarToXY(CX, CY, 97, angle);
    const y = p.y + 4;
    return (
      <text
        key={label}
        x={p.x}
        y={y}
        textAnchor="middle"
        transform={`rotate(${course} ${p.x} ${y})`}
        className={highlight ? 'compass-half-cardinal compass-half-cardinal-n' : 'compass-half-cardinal'}
        data-testid={`compass-half-cardinal-${label.toLowerCase()}`}
      >
        {label}
      </text>
    );
  };

  const degLabel = (angle: number) => {
    const p = polarToXY(CX, CY, R_ROSE - 12, angle);
    const y = p.y + 3;
    return (
      <text
        key={`deg-${angle}`}
        x={p.x}
        y={y}
        textAnchor="middle"
        transform={`rotate(${course} ${p.x} ${y})`}
        className="compass-half-deg"
      >
        {angle}
      </text>
    );
  };

  return (
    <div
      className="compass-half"
      style={fill ? undefined : { width: `${size}px` }}
      data-testid="compass-half"
    >
      <div className="compass-half-stage">
        <svg
          className="compass-half-svg"
          viewBox="0 0 220 160"
          role="img"
          aria-label={`Demi-cadran compas, ${cogLabel}, ${hdgLabel}`}
        >
          <circle className="compass-half-outer-ring" cx={CX} cy={CY} r={R_OUTER} />
          <g className="compass-half-rose" transform={`rotate(${roseRotation} ${CX} ${CY})`}>
            <circle className="compass-half-ring" cx={CX} cy={CY} r={R_ROSE} />
            {Array.from({ length: 36 }, (_, index) => {
              const angle = index * 10;
              const major = index % 3 === 0;
              const outer = polarToXY(CX, CY, R_ROSE, angle);
              const inner = polarToXY(CX, CY, R_ROSE - (major ? 8 : 4), angle);
              return (
                <line
                  key={angle}
                  className={major ? 'compass-half-tick compass-half-tick-major' : 'compass-half-tick'}
                  x1={outer.x}
                  y1={outer.y}
                  x2={inner.x}
                  y2={inner.y}
                />
              );
            })}
            {cardinal(0, 'N', true)}
            {cardinal(90, 'E')}
            {cardinal(180, 'S')}
            {cardinal(270, 'W')}
            {[30, 60, 120, 150, 210, 240, 300, 330].map(degLabel)}
          </g>
          {hdgMarkRotation === null ? null : (
            <g
              className="compass-half-hdg-mark"
              data-testid="compass-half-hdg-mark"
              transform={`rotate(${hdgMarkRotation} ${CX} ${CY})`}
              opacity={0.65}
            >
              <line x1={CX} y1={CY - 98} x2={CX} y2={CY - 108} />
            </g>
          )}
          <line className="compass-half-lubber" x1={CX} y1={CY - 96} x2={CX} y2={CY - 72} />
          <polygon
            className="compass-half-needle"
            points={`${CX},${CY - R_OUTER} ${CX - 7},${CY - R_ROSE} ${CX + 7},${CY - R_ROSE}`}
          />
          <g data-testid="compass-half-readings">
            <text
              className="compass-half-cog"
              data-testid="compass-half-value"
              x={CX}
              y="104"
              textAnchor="middle"
            >
              {cogLabel}
            </text>
            <text className="compass-half-hdg" x={CX} y="126" textAnchor="middle">
              {hdgLabel}
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
};

export default CompassHalfDial;
