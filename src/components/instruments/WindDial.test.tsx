import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import WindDial from './WindDial';

/** #230 : deux flèches simultanées — réel ambre, apparent bleu — sans switch. */

describe('WindDial #230 : flèches réel + apparent simultanées', () => {
  it('affiche les deux flèches sans labels redondants', () => {
    const { container } = render(
      <WindDial twdDeg={261} twsKts={12} awaDeg={80} twaDeg={-45} />
    );
    expect(screen.getByTestId('wind-arrow-true')).toBeTruthy();
    expect(screen.getByTestId('wind-arrow-apparent')).toBeTruthy();
    expect(container.querySelector('.wind-needle-true')).toBeTruthy();
    expect(container.querySelector('.wind-needle-apparent')).toBeTruthy();
    expect(container.querySelector('.wind-dial-true-label')).toBeNull();
    expect(container.querySelector('.wind-dial-mode-label')).toBeNull();
    expect(container.querySelector('svg.wind-dial')?.textContent).not.toContain('VENT VRAI');
    expect(container.querySelector('svg.wind-dial')?.textContent).not.toContain('VRAI (ambre)');
    expect(container.querySelector('svg.wind-dial')?.textContent).not.toContain('APPARENT (bleu)');
    const label = container.querySelector('svg.wind-dial')?.getAttribute('aria-label') ?? '';
    expect(label).toContain('True wind -45');
    expect(label).toContain('Apparent wind 80');
    expect(screen.queryByTestId('wind-no-data')).toBeNull();
  });

  it('conserve TWS et TWA du vent vrai sur le cadran', () => {
    render(<WindDial twdDeg={261} twsKts={12} awaDeg={80} twaDeg={-45} />);
    expect(screen.getByTestId('wind-dial-tws').textContent).toBe('12 kt');
    expect(screen.getByTestId('wind-dial-twa').textContent).toBe('45°');
  });

  it('masque seulement la flèche RÉEL si TWA manque', () => {
    render(<WindDial twdDeg={261} twsKts={12} awaDeg={80} twaDeg={null} />);
    expect(screen.queryByTestId('wind-arrow-true')).toBeNull();
    expect(screen.getByTestId('wind-arrow-apparent')).toBeTruthy();
    expect(screen.getByTestId('wind-no-data').textContent).toContain('true wind unavailable');
  });

  it('masque seulement la flèche APPARENT si AWA manque', () => {
    render(<WindDial twdDeg={261} twsKts={12} awaDeg={null} twaDeg={-45} />);
    expect(screen.getByTestId('wind-arrow-true')).toBeTruthy();
    expect(screen.queryByTestId('wind-arrow-apparent')).toBeNull();
    expect(screen.getByTestId('wind-no-data').textContent).toContain('apparent wind unavailable');
  });

  it('signale un vent vrai incomplet sans masquer les flèches disponibles', () => {
    render(<WindDial twdDeg={261} twsKts={null} awaDeg={80} twaDeg={-45} />);
    expect(screen.getByTestId('wind-arrow-true')).toBeTruthy();
    expect(screen.getByTestId('wind-arrow-apparent')).toBeTruthy();
    expect(screen.getByTestId('wind-no-data').textContent).toBe('true wind data incomplete');
  });

  it('sans vent affiche aucune flèche et une indisponibilité explicite', () => {
    render(<WindDial twdDeg={null} twsKts={null} awaDeg={null} twaDeg={null} />);
    expect(screen.queryByTestId('wind-arrow-true')).toBeNull();
    expect(screen.queryByTestId('wind-arrow-apparent')).toBeNull();
    expect(screen.getByTestId('wind-no-data').textContent).toBe('no wind data');
  });

  it('conserve les wedges, la rose relative et les graduations', () => {
    const { container } = render(<WindDial twdDeg={45} twsKts={10} awaDeg={30} twaDeg={60} />);
    expect(container.querySelector('[data-testid="wind-wedge-port"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="wind-wedge-starboard"]')).toBeTruthy();
    expect(container.querySelectorAll('.wind-cardinal').length).toBe(9);
    expect(container.querySelectorAll('.wind-tick').length).toBe(9);
    expect(container.querySelectorAll('.wind-tick-major').length).toBe(3);
  });

  it('fill : le SVG occupe 100% du conteneur', () => {
    const { container } = render(<WindDial twdDeg={45} twsKts={10} awaDeg={30} twaDeg={60} fill />);
    const svg = container.querySelector('svg.wind-dial');
    expect(svg?.getAttribute('width')).toBe('100%');
    expect(svg?.getAttribute('height')).toBe('100%');
  });
});
