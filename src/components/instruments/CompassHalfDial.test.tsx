import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import CompassHalfDial from './CompassHalfDial';

describe('CompassHalfDial (#205)', () => {
  it('rose -COG, aiguille cyan fixe et marque HDG relative', () => {
    const { container } = render(<CompassHalfDial cog={155} heading={153} />);
    expect(container.querySelector('.compass-half-rose')!.getAttribute('transform')).toContain('rotate(-155');
    expect(container.querySelectorAll('.compass-half-needle').length).toBe(1);
    const mark = screen.getByTestId('compass-half-hdg-mark');
    expect(mark.getAttribute('transform')).toContain('rotate(358 90 90)');
    expect(mark.getAttribute('opacity')).toBe('0.65');
    expect(mark.querySelector('line')!.getAttribute('y2')).toBe('4');
  });

  it('#205 : passage par 0 — COG 2, HDG 358 -> marque 356', () => {
    render(<CompassHalfDial cog={2} heading={358} />);
    expect(screen.getByTestId('compass-half-hdg-mark').getAttribute('transform')).toContain('rotate(356');
  });

  it('#205 : pas de marque si HDG absent ou COG absent', () => {
    const { container, rerender } = render(<CompassHalfDial cog={155} heading={null} />);
    expect(container.querySelector('[data-testid="compass-half-hdg-mark"]')).toBeNull();
    expect(screen.getByText('--')).toBeTruthy();
    rerender(<CompassHalfDial cog={null} heading={153} />);
    expect(container.querySelector('[data-testid="compass-half-hdg-mark"]')).toBeNull();
    expect(screen.getByTestId('compass-half-value').textContent).toBe('153°');
    expect(screen.getByText('--')).toBeTruthy();
  });
});
