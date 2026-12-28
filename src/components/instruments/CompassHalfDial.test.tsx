import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import CompassHalfDial from './CompassHalfDial';

describe('CompassHalfDial (#216)', () => {
  it('#216 : rose -COG, cardinaux contre-rotés, E/S présentes et valeurs agrandies', () => {
    const { container } = render(<CompassHalfDial cog={133} heading={136} />);
    expect(container.querySelector('.compass-half-rose')!.getAttribute('transform')).toContain('rotate(-133 110 140');
    expect(container.querySelector('.compass-half-svg')!.getAttribute('viewBox')).toBe('0 0 220 160');
    expect(container.querySelector('.compass-half-svg')!.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
    const cardinals = container.querySelectorAll('.compass-half-cardinal');
    expect(cardinals.length).toBe(4);
    cardinals.forEach((cardinal) => {
      expect(cardinal.getAttribute('transform')).toContain('rotate(133');
    });
    expect(screen.getByTestId('compass-half-cardinal-e')).toBeTruthy();
    expect(screen.getByTestId('compass-half-cardinal-s')).toBeTruthy();
    expect(screen.getByTestId('compass-half-value').textContent).toBe('COG : 133');
    expect(screen.getByTestId('compass-half-readings').textContent).toContain('HDG : 136°');
    expect(container.querySelectorAll('.compass-half-needle').length).toBe(1);
  });

  it('#205 : marque HDG relative conservée', () => {
    render(<CompassHalfDial cog={155} heading={153} />);
    const mark = screen.getByTestId('compass-half-hdg-mark');
    expect(mark.getAttribute('transform')).toContain('rotate(358 110 140)');
    expect(mark.getAttribute('opacity')).toBe('0.65');
    expect(mark.querySelector('line')!.getAttribute('y2')).toBe('32');
  });

  it('#205 : passage par 0 — COG 2, HDG 358 -> marque 356', () => {
    render(<CompassHalfDial cog={2} heading={358} />);
    expect(screen.getByTestId('compass-half-hdg-mark').getAttribute('transform')).toContain('rotate(356');
  });

  it('#205 : pas de marque si HDG absent ou COG absent', () => {
    const { container, rerender } = render(<CompassHalfDial cog={155} heading={null} />);
    expect(container.querySelector('[data-testid="compass-half-hdg-mark"]')).toBeNull();
    expect(screen.getByTestId('compass-half-readings').textContent).toContain('HDG : --');
    rerender(<CompassHalfDial cog={null} heading={153} />);
    expect(container.querySelector('[data-testid="compass-half-hdg-mark"]')).toBeNull();
    expect(screen.getByTestId('compass-half-value').textContent).toBe('COG : --');
    expect(screen.getByTestId('compass-half-readings').textContent).toContain('HDG : 153°');
  });
});
