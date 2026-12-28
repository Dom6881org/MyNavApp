import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import WindDial from './WindDial';

/** #218 : TWS et TWA du vent vrai sur le cadran, TWD retiré de la rosace,
 * aiguille sans repli silencieux et indisponibilité explicite. */

describe('WindDial #218 : vent vrai lisible', () => {
  it('affiche TWS et TWA du vent vrai sur le cadran, sans vignette TWD', () => {
    const { container } = render(
      <WindDial twdDeg={261} twsKts={12} awaDeg={80} twaDeg={-45} />
    );
    expect(screen.getByTestId('wind-dial-tws').textContent).toBe('12 kt');
    expect(screen.getByTestId('wind-dial-twa').textContent).toBe('45°');
    expect(container.querySelector('[data-testid="wind-dial-twd"]')).toBeNull();
    expect(screen.queryByText('TWD')).toBeNull();
    const label = container.querySelector('svg.wind-dial')?.getAttribute('aria-label') ?? '';
    expect(label).toContain('Apparent wind 80');
    expect(label).toContain('TWS 12 knots');
    expect(label).toContain('TWA 45 degrees');
  });

  it('garde TWS et TWA vrais identiques quand l’aiguille passe de APPARENT à VRAI', () => {
    const { container, rerender } = render(
      <WindDial twdDeg={261} twsKts={12} awaDeg={80} twaDeg={-45} mode="apparent" />
    );
    expect(container.querySelector('svg.wind-dial')?.getAttribute('aria-label')).toContain(
      'Apparent wind 80'
    );
    rerender(
      <WindDial twdDeg={261} twsKts={12} awaDeg={80} twaDeg={-45} mode="true" />
    );
    expect(container.querySelector('svg.wind-dial')?.getAttribute('aria-label')).toContain(
      'True wind -45'
    );
    expect(screen.getByTestId('wind-dial-tws').textContent).toBe('12 kt');
    expect(screen.getByTestId('wind-dial-twa').textContent).toBe('45°');
  });

  it('masque l’aiguille VRAI si TWA manque au lieu de replier sur AWA', () => {
    const { container } = render(
      <WindDial twdDeg={261} twsKts={12} awaDeg={80} twaDeg={null} mode="true" />
    );
    expect(container.querySelector('[data-testid="wind-arrow"]')).toBeNull();
    expect(screen.getByTestId('wind-dial-twa').textContent).toBe('--');
    expect(screen.getByTestId('wind-no-data').textContent).toBe('true wind unavailable');
  });

  it('masque l’aiguille APPARENT si AWA manque au lieu de replier sur TWA', () => {
    const { container } = render(
      <WindDial twdDeg={261} twsKts={12} awaDeg={null} twaDeg={-45} mode="apparent" />
    );
    expect(container.querySelector('[data-testid="wind-arrow"]')).toBeNull();
    expect(screen.getByTestId('wind-dial-twa').textContent).toBe('45°');
    expect(screen.getByTestId('wind-no-data').textContent).toBe('apparent wind unavailable');
  });

  it('signale un vent vrai incomplet même si l’aiguille apparente est valide', () => {
    const { container } = render(
      <WindDial twdDeg={261} twsKts={null} awaDeg={80} twaDeg={-45} mode="apparent" />
    );
    expect(container.querySelector('[data-testid="wind-arrow"]')).toBeTruthy();
    expect(screen.getByTestId('wind-dial-tws').textContent).toBe('--');
    expect(screen.getByTestId('wind-no-data').textContent).toBe('true wind data incomplete');
  });

  it('sans vent affiche deux indisponibilités et aucun angle incohérent', () => {
    const { container } = render(
      <WindDial twdDeg={null} twsKts={null} awaDeg={null} twaDeg={null} />
    );
    expect(container.querySelector('[data-testid="wind-arrow"]')).toBeNull();
    expect(container.querySelector('[data-testid="wind-dial-twd"]')).toBeNull();
    expect(screen.getAllByText('--').length).toBe(2);
    expect(screen.getByTestId('wind-no-data').textContent).toBe('no wind data');
  });

  it('ne dépend pas de TWD pour afficher un cadran complet', () => {
    const { container } = render(
      <WindDial twdDeg={null} twsKts={12} awaDeg={60} twaDeg={45} />
    );
    expect(container.querySelector('[data-testid="wind-arrow"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="wind-no-data"]')).toBeNull();
    expect(screen.getByTestId('wind-dial-tws').textContent).toBe('12 kt');
    expect(screen.getByTestId('wind-dial-twa').textContent).toBe('45°');
  });

  it('ignore une direction TWD anomale pour éviter toute confusion avec TWA', () => {
    render(<WindDial twdDeg={370} twsKts={8} awaDeg={30} twaDeg={60} />);
    expect(screen.queryByTestId('wind-dial-twd')).toBeNull();
    expect(screen.queryByText('10°')).toBeNull();
    expect(screen.getByTestId('wind-dial-tws').textContent).toBe('8 kt');
    expect(screen.getByTestId('wind-dial-twa').textContent).toBe('60°');
  });

  it('normalise les angles relatifs 0..360 pour l’affichage', () => {
    const { container } = render(
      <WindDial twdDeg={null} twsKts={12} awaDeg={315} twaDeg={320} />
    );
    expect(screen.getByTestId('wind-dial-twa').textContent).toBe('40°');
    const label = container.querySelector('svg.wind-dial')?.getAttribute('aria-label') ?? '';
    expect(label).toContain('Apparent wind -45');
    expect(label).toContain('TWA 40 degrees');
  });

  it('conserve les wedges remplis 0-50° : bâbord rouge, tribord vert', () => {
    const { container } = render(<WindDial twdDeg={45} twsKts={10} awaDeg={30} twaDeg={60} />);
    expect(container.querySelector('[data-testid="wind-wedge-port"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="wind-wedge-starboard"]')).toBeTruthy();
  });

  it('conserve la rose relative 30/60/90/120 chaque bord + 180', () => {
    const { container } = render(<WindDial twdDeg={0} twsKts={5} awaDeg={60} twaDeg={60} />);
    expect(container.querySelectorAll('.wind-cardinal').length).toBe(9);
    expect(screen.getAllByText('180').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('N')).toBeNull();
    expect(screen.queryByText('E')).toBeNull();
    expect(screen.queryByText('S')).toBeNull();
    expect(screen.queryByText('W')).toBeNull();
  });

  it('conserve les graduations et la virole', () => {
    const { container } = render(<WindDial twdDeg={45} twsKts={10} awaDeg={30} twaDeg={60} />);
    expect(container.querySelectorAll('.wind-tick').length).toBe(9);
    expect(container.querySelectorAll('.wind-tick-major').length).toBe(3);
    expect(container.querySelectorAll('.wind-dial-virole').length).toBe(1);
  });

  it('fill : le SVG occupe 100% du conteneur', () => {
    const { container } = render(<WindDial twdDeg={45} twsKts={10} awaDeg={30} twaDeg={60} fill />);
    const svg = container.querySelector('svg.wind-dial');
    expect(svg?.getAttribute('width')).toBe('100%');
    expect(svg?.getAttribute('height')).toBe('100%');
  });
});
