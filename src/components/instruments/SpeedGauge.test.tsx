import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import SpeedGauge from './SpeedGauge';

describe('SpeedGauge #217', () => {
  it('STW absent : `--` et non renseigné, jamais de repli STW = SOG', () => {
    render(<SpeedGauge sog={5} stw={null} maxSpeed={6.1} />);

    const gauge = screen.getByTestId('speed-gauge');
    expect(gauge.textContent).toContain('STW');
    expect(gauge.textContent).toContain('non renseigné');
    expect(screen.getByTestId('speed-gauge-stw-value').textContent).toBe('--');
    expect(screen.queryByTestId('speed-gauge-stw-needle')).toBeNull();
    expect(screen.getByTestId('speed-gauge-sog-value').textContent).toContain('5.0');
    expect(screen.getByTestId('speed-gauge-sog-needle')).toBeTruthy();
  });

  it('SOG et STW disponibles : deux aiguilles distinctes sur l’arc 240°', () => {
    render(<SpeedGauge sog={5} stw={3} maxSpeed={9} />);

    expect(screen.getByTestId('speed-gauge-sog-needle').getAttribute('transform')).toBe('rotate(-40 260 260)');
    expect(screen.getByTestId('speed-gauge-stw-needle').getAttribute('transform')).toBe('rotate(-72 260 260)');
    expect(screen.getByTestId('speed-gauge-stw-value').textContent).toContain('3.0');
    expect(screen.getByTestId('speed-gauge-max-marker')).toBeTruthy();
  });

  it('STW = SOG : l’aiguille ambre est dessinée au-dessus de la cyan', () => {
    const { container } = render(<SpeedGauge sog={5} stw={5} maxSpeed={9} />);
    const sog = screen.getByTestId('speed-gauge-sog-needle');
    const stw = screen.getByTestId('speed-gauge-stw-needle');
    expect(sog.getAttribute('transform')).toBe(stw.getAttribute('transform'));
    const needles = Array.from(container.querySelectorAll('.speed-moto-needle'));
    expect(needles).toHaveLength(2);
    expect(needles[0]).toBe(sog);
    expect(needles[1]).toBe(stw);
  });

  it('STW = 0 et SOG = 0 : valeurs réelles affichées 0.0, aiguilles présentes', () => {
    render(<SpeedGauge sog={0} stw={0} maxSpeed={0} />);

    expect(screen.getByTestId('speed-gauge-stw-value').textContent).toContain('0.0');
    expect(screen.getByTestId('speed-gauge-sog-value').textContent).toContain('0.0');
    expect(screen.getByTestId('speed-gauge-stw-needle').getAttribute('transform')).toBe('rotate(-120 260 260)');
    expect(screen.getByTestId('speed-gauge-sog-needle')).toBeTruthy();
    expect(screen.getByTestId('speed-gauge-max-marker')).toBeTruthy();
  });

  it('MAX absent : pas de repère, lecture explicite', () => {
    render(<SpeedGauge sog={null} stw={null} maxSpeed={null} />);

    expect(screen.queryByTestId('speed-gauge-max-marker')).toBeNull();
    expect(screen.getByTestId('speed-gauge-max-value').textContent).toBe('--.-');
    expect(screen.queryByTestId('speed-gauge-sog-needle')).toBeNull();
    expect(screen.getByTestId('speed-gauge-sog-value').textContent).toBe('--');
  });

  it('RESET : clic et clavier', () => {
    const onReset = vi.fn();
    render(<SpeedGauge sog={5} stw={3} maxSpeed={9} onResetMaxSpeed={onReset} />);

    const reset = screen.getByTestId('speed-gauge-reset');
    expect(reset.getAttribute('role')).toBe('button');
    fireEvent.click(reset);
    fireEvent.keyDown(reset, { key: 'Enter' });
    expect(onReset).toHaveBeenCalledTimes(2);
  });
});
