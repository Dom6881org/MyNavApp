import React, { useEffect, useRef, useState } from 'react';
import type { NavigationData } from '../../types';
import { useWindStrip } from '../../hooks/useWindStrip';
import { WIND_STRIP_MODE_LABELS } from '../../utils/windStrip';
import {
  clampFloatingPosition,
  type FloatingInstrumentType,
  type FloatingPosition
} from '../../utils/floatingInstrument';
import './FloatingInstrument.css';

interface FloatingInstrumentProps {
  data: NavigationData;
  type: FloatingInstrumentType;
  onMinimize: () => void;
}

interface FloatingContent {
  label: string;
  value: string;
  detail: string;
  tone?: 'real' | 'apparent' | 'unavailable' | 'fallback' | 'danger';
}

interface DragState {
  pointerId: number;
  offsetX: number;
  offsetY: number;
}

/** Fenêtre compacte et déplaçable au-dessus de la carte OVERVIEW (#233).
 *
 * Les valeurs sont lues dans les mêmes sources que le bandeau. En particulier
 * le vent utilise le hook partagé : changer RÉEL/MÉTÉO/APPARENT dans le
 * bandeau met immédiatement la fenêtre à jour. La minimisation remonte au
 * parent, qui retire la sélection et laisse l'instrument dans le bandeau. */
const FloatingInstrument: React.FC<FloatingInstrumentProps> = ({ data, type, onMinimize }) => {
  const cardRef = useRef<HTMLElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [position, setPosition] = useState<FloatingPosition | null>(null);
  const wind = useWindStrip(data);

  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      const card = cardRef.current;
      const container = card?.parentElement;
      if (!drag || event.pointerId !== drag.pointerId || !card || !container) return;
      const containerRect = container.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      setPosition(clampFloatingPosition(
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
  }, []);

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
    setPosition({
      x: cardRect.left - containerRect.left,
      y: cardRect.top - containerRect.top
    });
  };

  const content = (): FloatingContent => {
    if (type === 'wind') {
      const tone = !wind.reading.available
        ? 'unavailable'
        : wind.showFallback
          ? 'fallback'
          : wind.mode === 'real'
            ? 'real'
            : wind.mode === 'apparent'
              ? 'apparent'
              : undefined;
      return {
        label: `WIND · ${WIND_STRIP_MODE_LABELS[wind.mode]}`,
        value: wind.reading.value,
        detail: wind.reading.detail,
        tone
      };
    }
    if (type === 'speed') {
      const sog = data.speed?.sog ?? null;
      const cog = data.compass?.cog ?? null;
      return {
        label: 'SPEED · SOG',
        value: sog === null ? '--' : `${sog.toFixed(1)} kn`,
        detail: cog === null ? 'SOG · bandeau' : `SOG · COG ${Math.round(cog)}°`
      };
    }
    if (type === 'compass') {
      const cog = data.compass?.cog ?? null;
      const heading = data.compass?.heading ?? null;
      return {
        label: 'COMPASS',
        value: cog === null ? '--' : `COG ${Math.round(cog)}°`,
        detail: heading === null ? 'HDG --' : `HDG ${Math.round(heading)}°`
      };
    }
    const depth = data.depth;
    return {
      label: 'DEPTH',
      value: depth ? `${depth.depth.toFixed(1)} m` : '--',
      detail: depth
        ? `${depth.alarm ? 'ALARME · ' : ''}TEMP ${depth.temperature.toFixed(0)} °C`
        : 'profondeur indisponible',
      tone: depth?.alarm ? 'danger' : undefined
    };
  };

  const current = content();
  const style: React.CSSProperties = position
    ? { left: position.x, top: position.y, right: 'auto' }
    : { right: 16, top: 16 };

  return (
    <section
      ref={cardRef}
      className="floating-instrument"
      style={style}
      data-testid="floating-instrument"
      data-instrument={type}
      role="region"
      aria-label="Instrument flottant OVERVIEW"
      onPointerDown={event => event.stopPropagation()}
    >
      <div
        className="floating-instrument-header"
        data-testid="floating-drag-handle"
        onPointerDown={startDrag}
      >
        <span className="floating-instrument-drag-label" aria-hidden="true">⠿ glisser</span>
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
        <span className="floating-instrument-label">{current.label}</span>
        <strong className={`floating-instrument-value${current.tone ? ` floating-instrument-value-${current.tone}` : ''}`}>
          {current.value}
        </strong>
        <small className="floating-instrument-detail">{current.detail}</small>
      </div>
    </section>
  );
};

export default FloatingInstrument;
