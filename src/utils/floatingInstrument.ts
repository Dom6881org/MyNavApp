/** Instruments proposés dans la fenêtre flottante OVERVIEW/ROUTING (#249). */
export const FLOATING_INSTRUMENT_TYPES = ['speed', 'wind', 'compass', 'depth'] as const;
export type FloatingInstrumentType = (typeof FLOATING_INSTRUMENT_TYPES)[number];

export const FLOATING_INSTRUMENT_LABELS: Record<FloatingInstrumentType, string> = {
  speed: 'Vitesse',
  wind: 'Vent',
  compass: 'Compas',
  depth: 'Profondeur'
};

/** Une valeur vide ou corrompue signifie « pas de fenêtre flottante ». */
export function parseFloatingInstrumentType(value: string | null): FloatingInstrumentType | null {
  return FLOATING_INSTRUMENT_TYPES.find(type => type === value) ?? null;
}

export interface FloatingPosition {
  x: number;
  y: number;
}

export interface FloatingSize {
  width: number;
  height: number;
}

/** Borne la fenêtre dans la carte, avec une marge constante sur les quatre bords. */
export function clampFloatingPosition(
  position: FloatingPosition,
  container: FloatingSize,
  element: FloatingSize,
  margin = 8
): FloatingPosition {
  const maxX = Math.max(margin, container.width - element.width - margin);
  const maxY = Math.max(margin, container.height - element.height - margin);
  const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
  return {
    x: clamp(position.x, margin, maxX),
    y: clamp(position.y, margin, maxY)
  };
}
