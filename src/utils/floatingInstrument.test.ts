import { describe, expect, it } from 'vitest';
import { clampFloatingPosition, parseFloatingInstrumentType } from './floatingInstrument';

describe('floatingInstrument #233', () => {
  it('parse uniquement les instruments prévus', () => {
    expect(parseFloatingInstrumentType('wind')).toBe('wind');
    expect(parseFloatingInstrumentType('depth')).toBe('depth');
    expect(parseFloatingInstrumentType('')).toBeNull();
    expect(parseFloatingInstrumentType('position')).toBeNull();
    expect(parseFloatingInstrumentType(null)).toBeNull();
  });

  it('borne la fenêtre dans la carte avec une marge', () => {
    expect(clampFloatingPosition(
      { x: 500, y: -20 },
      { width: 1100, height: 600 },
      { width: 230, height: 120 }
    )).toEqual({ x: 500, y: 8 });
    expect(clampFloatingPosition(
      { x: 5000, y: 5000 },
      { width: 1100, height: 600 },
      { width: 230, height: 120 }
    )).toEqual({ x: 862, y: 472 });
  });

  it('ne permet pas une position négative sur un petit écran', () => {
    expect(clampFloatingPosition(
      { x: -100, y: -100 },
      { width: 320, height: 180 },
      { width: 230, height: 120 }
    )).toEqual({ x: 8, y: 8 });
  });
});
