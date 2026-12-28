import React from 'react';
import { formatRelativeAngle, normalizeDeg, normalizeRelativeDeg, polarToXY } from '../../utils/instrumentPrimitives';
import type { WindNeedleMode } from '../../utils/instrumentMode';

/** Cadran de vent RELATIF AU BATEAU, façon Raymarine (#188).
 *
 * Rose proue-en-haut, wedges rouge bâbord / vert tribord et aiguille
 * exprimée par rapport à la proue. Le mode APPARENT (AWA) ou VRAI (TWA)
 * est partagé via mynav:wind-needle.
 *
 * #218 : TWS et TWA du vent vrai sont affichés directement sur le cadran,
 * quels que soient le mode de l'aiguille et la direction absolue TWD.
 * TWD n'est plus dessiné sur la rosace pour éviter toute confusion avec
 * le TWA relatif. Si la source de l'aiguille manque, elle est masquée et
 * l'indisponibilité est explicitée au lieu d'un repli silencieux.
 *
 * Classes PROPRES (.wind-*) — leçon collision CSS #180. */

interface WindDialProps {
  /** Direction absolue du vent vrai, conservée pour compatibilité API.
   * Non affichée sur la rosace depuis #218 pour éviter la confusion avec TWA. */
  twdDeg: number | null;
  /** Force du vent vrai (nœuds). */
  twsKts: number | null;
  /** Angle du vent APPARENT par rapport à la proue (signé -180..180
   * ou normalisé 0..360 ; négatif ou >180 = bâbord). */
  awaDeg?: number | null;
  /** Angle du vent VRAI par rapport à la proue (signé -180..180
   * ou normalisé 0..360 ; affiché en angle relatif absolu). */
  twaDeg?: number | null;
  /** Aiguille sur l'apparent (défaut) ou le vrai — mode partagé/persisté. */
  mode?: WindNeedleMode;
  size?: number;
  /** #180 retour n°9 : le cadran occupe tout l'espace disponible de son
   * conteneur (width/height 100%) au lieu d'une taille fixe. */
  fill?: boolean;
}

const R = 88;
const CX = 100;
const CY = 100;
/** Bande des secteurs rouge/vert : rayon interne/externe (près de la
 * jante) — maquette v4 validée par Dom. */
const WEDGE_IN = 66;
const WEDGE_OUT = 84;
/** Secteurs 0-50° de chaque bord de la proue (retour Dom : étendue). */
const WEDGE_HALF = 50;

/** Secteur annulaire rempli (wedge) — helper local non exporté (règle
 * react-refresh : un fichier composant n'exporte que des composants). */
function wedgePath(angleStart: number, angleEnd: number): string {
  const p1 = polarToXY(CX, CY, WEDGE_OUT, angleStart);
  const p2 = polarToXY(CX, CY, WEDGE_OUT, angleEnd);
  const p3 = polarToXY(CX, CY, WEDGE_IN, angleEnd);
  const p4 = polarToXY(CX, CY, WEDGE_IN, angleStart);
  return (
    `M ${p1.x} ${p1.y} A ${WEDGE_OUT} ${WEDGE_OUT} 0 0 1 ${p2.x} ${p2.y} ` +
    `L ${p3.x} ${p3.y} A ${WEDGE_IN} ${WEDGE_IN} 0 0 0 ${p4.x} ${p4.y} Z`
  );
}

const WindDial: React.FC<WindDialProps> = ({
  twsKts,
  awaDeg = null,
  twaDeg = null,
  mode = 'apparent',
  size = 170,
  fill = false
}) => {
  const awa = awaDeg ?? null;
  const twa = twaDeg ?? null;

  // Aiguille : uniquement la source demandée. Pas de repli silencieux
  // vers l'autre bord de vent : l'indisponibilité est explicitée (#218).
  const needleRaw = mode === 'apparent' ? awa : twa;
  const fromApparent = mode === 'apparent';
  const needle = needleRaw === null ? null : normalizeDeg(needleRaw);
  const needleRelative = needleRaw === null ? null : normalizeRelativeDeg(needleRaw);
  const twaDisplay = formatRelativeAngle(twa);

  // Rose relative : graduations tous les 30° de 60° à la poupe, chaque
  // bord (le secteur 0-50° est marqué par les wedges) ; 90/180 majeurs.
  const ticks: { angle: number; major: boolean }[] = [];
  for (let a = 60; a <= 180; a += 30) {
    const angles = a === 180 ? [180] : [a, 360 - a];
    for (const angle of angles) {
      ticks.push({ angle, major: a === 90 || a === 180 });
    }
  }

  // Aiguille fine façon Raymarine (#180 retour n°7) : tête étroite à la
  // pointe, tige courte qui s'arrête au bord du bateau.
  const tip = needle === null ? null : polarToXY(CX, CY, R - 14, needle);
  const headBaseA = needle === null ? null : polarToXY(CX, CY, R - 30, needle + 4);
  const headBaseB = needle === null ? null : polarToXY(CX, CY, R - 30, needle - 4);
  const shaftStart = needle === null ? null : polarToXY(CX, CY, 34, needle);
  const shaftEnd = needle === null ? null : polarToXY(CX, CY, R - 28, needle);

  const noWindData = twsKts === null && twa === null && awa === null;
  const unavailableLabel = noWindData
    ? 'no wind data'
    : needle === null
      ? mode === 'apparent'
        ? 'apparent wind unavailable'
        : 'true wind unavailable'
      : 'true wind data incomplete';
  const ariaLabel =
    needleRelative === null
      ? noWindData
        ? 'Wind dial, no wind data'
        : 'Wind dial, ' + (mode === 'apparent' ? 'apparent' : 'true') + ' wind angle unavailable'
      : (fromApparent ? 'Apparent' : 'True') +
        ' wind ' +
        Math.round(needleRelative) +
        ' degrees relative to the bow, TWS ' +
        (twsKts === null ? 'unavailable' : twsKts.toFixed(0) + ' knots') +
        ', TWA ' +
        (twa === null ? 'unavailable' : Math.round(Math.abs(normalizeRelativeDeg(twa))) + ' degrees relative to the bow');

  return (
    <svg
      className="wind-dial"
      viewBox="0 0 200 200"
      width={fill ? '100%' : size}
      height={fill ? '100%' : size}
      role="img"
      aria-label={ariaLabel}
    >
      {/* Virole pleine : fond marin, contour — comme le compas HELM */}
      <circle cx={CX} cy={CY} r={R} className="wind-dial-virole" />

      {/* Wedges 0-50° : rouge bâbord / vert tribord (maquette v4) */}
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

      {/* Chiffres relatifs façon Raymarine : 30/60/90/120 chaque bord */}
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
      {/* 180 à la poupe */}
      <text
        x={polarToXY(CX, CY, R - 26, 180).x}
        y={polarToXY(CX, CY, R - 26, 180).y + 4}
        textAnchor="middle"
        className="wind-cardinal"
      >
        180
      </text>

      {/* Aiguille : angle du vent par rapport à la proue */}
      {needle !== null &&
        tip !== null &&
        headBaseA !== null &&
        headBaseB !== null &&
        shaftStart !== null &&
        shaftEnd !== null && (
          <g className="wind-needle" data-testid="wind-arrow">
            <line x1={shaftStart.x} y1={shaftStart.y} x2={shaftEnd.x} y2={shaftEnd.y} />
            <polygon
              points={`${tip.x},${tip.y} ${headBaseA.x},${headBaseA.y} ${headBaseB.x},${headBaseB.y}`}
            />
          </g>
        )}

      {/* Silhouette du bateau, proue vers le haut — la rose EST le bateau */}
      <polygon
        points={`${CX},${CY - 30} ${CX - 9},${CY + 20} ${CX},${CY + 12} ${CX + 9},${CY + 20}`}
        className="wind-boat"
      />

      {/* #218 : TWS et TWA du vent vrai directement sur le cadran.
          TWD reste dans l'API pour compatibilité mais n'est plus affiché
          sur la rosace, pour ne pas le confondre avec le TWA relatif. */}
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
      <text x={CX} y={CY + 45} textAnchor="middle" className="wind-dial-mode-label">
        {mode === 'true' ? 'AIGUILLE · VRAI (TWA)' : 'AIGUILLE · APPARENT (AWA)'}
      </text>

      {/* #218 : une indisponibilité explicite, jamais de valeur incohérente. */}
      {(needle === null || twsKts === null || twa === null) && (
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
