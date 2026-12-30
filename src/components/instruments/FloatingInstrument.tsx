import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { NavigationData } from '../../types';
import { formatRelativeAngle } from '../../utils/instrumentPrimitives';
import {
  clampFloatingPosition,
  type FloatingInstrumentType,
  type FloatingPosition
} from '../../utils/floatingInstrument';
import SpeedGauge from './SpeedGauge';
import WindDial from './WindDial';
import CompassDial from './CompassDial';
import DepthInstrument from './DepthInstrument';
import './FloatingInstrument.css';

interface FloatingInstrumentProps {
  data: NavigationData;
  type: FloatingInstrumentType;
  view?: 'overview' | 'routing';
  onMinimize: () => void;
  onResetMaxSpeed?: () => void;
  initialPosition?: FloatingPosition | null;
  onPositionChange?: (position: FloatingPosition) => void;
}

interface DragState {
  pointerId: number;
  offsetX: number;
  offsetY: number;
}

const TITLES: Record<FloatingInstrumentType, string> = {
  speed: 'SPEED',
  wind: 'WIND',
  compass: 'COMPASS',
  depth: 'DEPTH'
};

// #251 : positions initiales stables pour quatre fenêtres maximum, en grille 2×2.
const SLOTS: Record<FloatingInstrumentType, number> = {
  speed: 0,
  wind: 1,
  compass: 2,
  depth: 3
};

/** Fenêtre compacte et déplaçable au-dessus de la carte OVERVIEW/ROUTING.
 * #251 : plusieurs fenêtres peuvent être affichées simultanément, chacune avec
 * une position initiale stable. Les instruments reprennent les composants HELM,
 * sans dupliquer leur géométrie. La minimisation retire seulement cette fenêtre. */
const FloatingInstrument: React.FC<FloatingInstrumentProps> = ({
  data,
  type,
  view = 'overview',
  onMinimize,
  onResetMaxSpeed,
  initialPosition = null,
  onPositionChange
}) => {
  const cardRef = useRef<HTMLElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [position, setPosition] = useState<FloatingPosition | null>(initialPosition);
  const positionRef = useRef<FloatingPosition | null>(initialPosition);
  const onPositionChangeRef = useRef(onPositionChange);

  useEffect(() => {
    onPositionChangeRef.current = onPositionChange;
  }, [onPositionChange]);

  const updatePosition = useCallback((next: FloatingPosition) => {
    positionRef.current = next;
    setPosition(next);
    onPositionChangeRef.current?.(next);
  }, []);

  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      const card = cardRef.current;
      const container = card?.parentElement;
      if (!drag || event.pointerId !== drag.pointerId || !card || !container) return;
      const containerRect = container.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      updatePosition(clampFloatingPosition(
        {
          x: event.clientX - containerRect.left - drag.offsetX,
          y: event.clientY - containerRect.top - drag.offsetY
        },
        { width: containerRect.width, height: containerRect.height },
        { width: cardRect.width, height: cardRect.height }
      ));
    };
    const onPointerUp = (event: PointerEvent) => {
      if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [updatePosition]);

  const startDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const card = cardRef.current;
    const container = card?.parentElement;
    if (!card || !container) return;
    event.preventDefault();
    event.stopPropagation();
    const cardRect = card.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      offsetX: event.clientX - cardRect.left,
      offsetY: event.clientY - cardRect.top
    };
    // Passe d'un ancrage right/top CSS à des coordonnées relatives à la carte.
    updatePosition({
      x: cardRect.left - containerRect.left,
      y: cardRect.top - containerRect.top
    });
  };

  // À la réouverture ou après un redimensionnement, conserve la dernière
  // position tout en la ramenant dans les limites réellement disponibles.
  useEffect(() => {
    const clampToContainer = () => {
      const card = cardRef.current;
      const container = card?.parentElement;
      if (!card || !container) return;
      const containerRect = container.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      // jsdom et les conteneurs masqués n'ont pas de géométrie exploitable.
      if (containerRect.width <= 0 || containerRect.height <= 0 || cardRect.width <= 0 || cardRect.height <= 0) return;
      const current = positionRef.current ?? {
        x: cardRect.left - containerRect.left,
        y: cardRect.top - containerRect.top
      };
      const clamped = clampFloatingPosition(
        current,
        { width: containerRect.width, height: containerRect.height },
        { width: cardRect.width, height: cardRect.height }
      );
      if (clamped.x !== current.x || clamped.y !== current.y) updatePosition(clamped);
    };
    clampToContainer();
    window.addEventListener('resize', clampToContainer);
    const container = cardRef.current?.parentElement;
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && container) {
      observer = new ResizeObserver(clampToContainer);
      observer.observe(container);
    }
    return () => {
      window.removeEventListener('resize', clampToContainer);
      observer?.disconnect();
    };
  }, [updatePosition]);

  const cog = data.compass?.cog ?? null;
  const hdg = data.compass?.heading ?? null;
  const sog = data.speed?.sog ?? null;
  const stw = data.speed?.stw ?? null;
  const maxSpeed = data.speed?.maxSpeed ?? null;
  const twd = data.wind?.direction ?? null;
  const tws = data.trueWind?.speedKnots ?? null;
  const twa = data.trueWind?.angleDegrees ?? null;
  const aws = data.apparentWind?.speedKnots ?? null;
  const awa = data.apparentWind?.angleDegrees ?? null;
  const depth = data.depth?.depth ?? null;
  const waterTemp = data.depth?.temperature ?? null;
  const alarmDepth = data.depth?.alarmDepth ?? null;
  const sensorAlarm = data.depth?.alarm ?? false;

  const fmt = (value: number | null, digits: number, unit: string) =>
    value === null ? '--' : `${value.toFixed(digits)} ${unit}`;

  const renderCompact = () => {
    if (type === 'speed') {
      return (
        <div className="floating-instrument-compact floating-instrument-speed-compact">
          <SpeedGauge
            sog={sog}
            stw={stw}
            maxSpeed={maxSpeed}
            onResetMaxSpeed={onResetMaxSpeed}
          />
        </div>
      );
    }
    if (type === 'wind') {
      return (
        <div className="floating-instrument-compact floating-instrument-wind-compact">
          <div className="floating-wind-dial">
            <WindDial
              twdDeg={twd}
              twsKts={tws}
              awaDeg={awa}
              twaDeg={twa}
              size={126}
            />
          </div>
          <div className="floating-wind-readouts" data-testid="floating-wind-readouts">
            <span className="helm-readout">
              <span className="helm-readout-lbl">TWS</span>
              <strong className="wind-true">{fmt(tws, 0, 'kt')}</strong>
            </span>
            <span className="helm-readout">
              <span className="helm-readout-lbl">AWS</span>
              <strong className="wind-apparent">{fmt(aws, 0, 'kt')}</strong>
            </span>
            <span className="helm-readout">
              <span className="helm-readout-lbl">TWA</span>
              <strong className="wind-true">{formatRelativeAngle(twa)}</strong>
            </span>
            <span className="helm-readout">
              <span className="helm-readout-lbl">AWA</span>
              <strong className="wind-apparent">{formatRelativeAngle(awa)}</strong>
            </span>
          </div>
        </div>
      );
    }
    if (type === 'compass') {
      return (
        <div className="floating-instrument-compact floating-instrument-compass-compact">
          <CompassDial cog={cog} heading={hdg} size={180} />
        </div>
      );
    }
    return (
      <div className="floating-instrument-compact floating-instrument-depth-compact">
        <DepthInstrument
          depth={depth}
          temperature={waterTemp}
          alarmDepth={alarmDepth}
          sensorAlarm={sensorAlarm}
          testIdPrefix="floating-depth"
        />
      </div>
    );
  };

  const style: React.CSSProperties | undefined = position
    ? { left: position.x, top: position.y, right: 'auto' }
    : undefined;

  return (
    <section
      ref={cardRef}
      className={`floating-instrument floating-instrument-${type} floating-instrument-slot-${SLOTS[type]}`}
      style={style}
      data-testid="floating-instrument"
      data-instrument={type}
      role="region"
      aria-label={`Instrument flottant ${view === 'routing' ? 'ROUTING' : 'OVERVIEW'} · ${TITLES[type]}`}
      onPointerDown={event => event.stopPropagation()}
    >
      <div
        className="floating-instrument-header"
        data-testid="floating-drag-handle"
        onPointerDown={startDrag}
      >
        <span className="floating-instrument-drag-label" aria-hidden="true">⠿ {TITLES[type]}</span>
        <button
          type="button"
          className="floating-instrument-minimize"
          data-testid="floating-minimize"
          aria-label="Minimiser la fenêtre flottante"
          title="Remettre dans le bandeau"
          onPointerDown={event => event.stopPropagation()}
          onClick={onMinimize}
        >
          −
        </button>
      </div>
      <div className="floating-instrument-body">
        {renderCompact()}
      </div>
    </section>
  );
};

export default FloatingInstrument;
