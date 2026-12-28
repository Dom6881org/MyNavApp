import React from 'react';

/** Cadran vitesse façon moto (#217, maquette validée par Dom).
 * Arc 240°, graduations 0–15 kt, SOG en aiguille principale cyan avec
 * lecture digitale centrale, STW en aiguille secondaire ambre, MAX en
 * repère rouge et RESET. STW absent = `--` + « non renseigné », jamais
 * de repli silencieux STW = SOG ; STW = 0 reste une donnée réelle. */

interface SpeedGaugeProps {
  /** Vitesse sur le fond (SOG). */
  sog: number | null;
  /** Vitesse sur l'eau (STW), sans repli sur SOG. */
  stw: number | null;
  /** Max de vitesse de session (marque + lecture MAX). */
  maxSpeed: number | null;
  /** Bouton RESET de la ligne MAX (masqué si absent). */
  onResetMaxSpeed?: () => void;
}

const CENTER_X = 260;
const CENTER_Y = 260;
const MAX_SPEED = 15;
const START_ANGLE = -120;
const END_ANGLE = 120;
const ARC_RADIUS = 180;
const SOG_NEEDLE_LENGTH = 158;
const STW_NEEDLE_LENGTH = 148;

const SpeedGauge: React.FC<SpeedGaugeProps> = ({ sog, stw, maxSpeed, onResetMaxSpeed }) => {
  const needleAngle = (speed: number) =>
    START_ANGLE + Math.min(Math.max(speed, 0), MAX_SPEED) / MAX_SPEED * (END_ANGLE - START_ANGLE);

  const pointAt = (angleDeg: number, radius: number) => {
    const angle = angleDeg * Math.PI / 180;
    return {
      x: CENTER_X + Math.sin(angle) * radius,
      y: CENTER_Y - Math.cos(angle) * radius
    };
  };

  const arcStart = pointAt(START_ANGLE, ARC_RADIUS);
  const arcEnd = pointAt(END_ANGLE, ARC_RADIUS);
  const arcPath = `M ${arcStart.x} ${arcStart.y} A ${ARC_RADIUS} ${ARC_RADIUS} 0 1 1 ${arcEnd.x} ${arcEnd.y}`;

  const ticks = Array.from({ length: MAX_SPEED + 1 }, (_, value) => {
    const angle = START_ANGLE + value / MAX_SPEED * (END_ANGLE - START_ANGLE);
    const major = value % 3 === 0;
    return {
      value,
      major,
      start: pointAt(angle, major ? 156 : 164),
      end: pointAt(angle, ARC_RADIUS),
      label: pointAt(angle, 136)
    };
  });

  const ariaSpeed = (value: number | null) =>
    value === null ? 'not available' : `${value.toFixed(1)} knots`;

  return (
    <div className="speed-gauge-moto" data-testid="speed-gauge">
      <svg
        className="speed-gauge-moto-svg"
        viewBox="0 0 520 600"
        preserveAspectRatio="xMidYMid meet"
        role="group"
        aria-label={`Speed over ground ${ariaSpeed(sog)}; speed through water ${ariaSpeed(stw)}`}
      >
        <path className="speed-moto-track" d={arcPath} />
        {ticks.map((tick) => (
          <g key={tick.value}>
            <line
              className={`speed-moto-tick${tick.major ? ' speed-moto-tick-major' : ''}`}
              x1={tick.start.x}
              y1={tick.start.y}
              x2={tick.end.x}
              y2={tick.end.y}
            />
            {tick.major && (
              <text
                className="speed-moto-tick-label"
                x={tick.label.x}
                y={tick.label.y + 6}
                textAnchor="middle"
              >
                {tick.value}
              </text>
            )}
          </g>
        ))}

        {maxSpeed !== null && (
          <g
            className="speed-moto-max-marker"
            data-testid="speed-gauge-max-marker"
            transform={`rotate(${needleAngle(maxSpeed)} ${CENTER_X} ${CENTER_Y})`}
          >
            <line x1={CENTER_X} y1={CENTER_Y - 184} x2={CENTER_X} y2={CENTER_Y - 204} />
          </g>
        )}

        {sog !== null && (
          <line
            className="speed-moto-needle speed-moto-needle-sog"
            data-testid="speed-gauge-sog-needle"
            x1={CENTER_X}
            y1={CENTER_Y}
            x2={CENTER_X}
            y2={CENTER_Y - SOG_NEEDLE_LENGTH}
            transform={`rotate(${needleAngle(sog)} ${CENTER_X} ${CENTER_Y})`}
          />
        )}
        {stw !== null && (
          <line
            className="speed-moto-needle speed-moto-needle-stw"
            data-testid="speed-gauge-stw-needle"
            x1={CENTER_X}
            y1={CENTER_Y}
            x2={CENTER_X}
            y2={CENTER_Y - STW_NEEDLE_LENGTH}
            transform={`rotate(${needleAngle(stw)} ${CENTER_X} ${CENTER_Y})`}
          />
        )}
        <circle className="speed-moto-hub" cx={CENTER_X} cy={CENTER_Y} r="15" />

        <text
          className="speed-moto-sog-value"
          data-testid="speed-gauge-sog-value"
          x={CENTER_X}
          y="362"
          textAnchor="middle"
        >
          {sog === null ? '--' : sog.toFixed(1)}
          {sog !== null && <tspan className="speed-moto-unit" dx="6">kn</tspan>}
        </text>
        <text className="speed-moto-sog-label" x={CENTER_X} y="390" textAnchor="middle">SOG</text>

        <g data-testid="speed-gauge-stw-readout">
          <text className="speed-moto-readout-label" x="110" y="515" textAnchor="middle">STW</text>
          <text
            className="speed-moto-readout-value speed-moto-stw-text"
            data-testid="speed-gauge-stw-value"
            x="110"
            y="543"
            textAnchor="middle"
          >
            {stw === null ? '--' : stw.toFixed(1)}
            {stw !== null && <tspan className="speed-moto-readout-unit" dx="4">kn</tspan>}
          </text>
          {stw === null && (
            <text className="speed-moto-missing" x="110" y="563" textAnchor="middle">non renseigné</text>
          )}
        </g>

        <g data-testid="speed-gauge-max-readout">
          <text className="speed-moto-readout-label" x="260" y="515" textAnchor="middle">MAX</text>
          <text
            className="speed-moto-readout-value speed-moto-max-text"
            data-testid="speed-gauge-max-value"
            x="260"
            y="543"
            textAnchor="middle"
          >
            {maxSpeed === null ? '--.-' : maxSpeed.toFixed(1)}
            {maxSpeed !== null && <tspan className="speed-moto-readout-unit" dx="4">kn</tspan>}
          </text>
        </g>

        {onResetMaxSpeed && (
          <g
            className="speed-moto-reset"
            data-testid="speed-gauge-reset"
            role="button"
            tabIndex={0}
            aria-label="Reset session max speed"
            onClick={onResetMaxSpeed}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onResetMaxSpeed?.();
              }
            }}
          >
            <title>Reset session max speed</title>
            <rect className="speed-moto-reset-box" x="352" y="497" width="116" height="40" rx="20" />
            <text className="speed-moto-reset-label" x="410" y="523" textAnchor="middle">RESET</text>
          </g>
        )}
      </svg>
    </div>
  );
};

export default SpeedGauge;
