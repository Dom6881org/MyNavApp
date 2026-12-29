import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FloatingInstrument from './FloatingInstrument';
import InstrumentBand from './InstrumentBand';
import type { NavigationData } from '../../types';

const data = (overrides: Partial<NavigationData> = {}): NavigationData => ({
  position: { latitude: 42.5, longitude: 3.1 },
  speed: { speed: 5.0, sog: 5.0, stw: null, maxSpeed: 6.1, averageSpeed: 4.2 },
  wind: { direction: 320, speed: 12, gust: 15, source: 'GRIB' },
  apparentWind: { angleDegrees: 45, speedKnots: 15 },
  trueWind: { angleDegrees: 60, speedKnots: 12, directionDegrees: 261 },
  windGrid: [],
  windForecastStatus: { isLoading: false, error: null, updatedAt: null, gridError: null },
  compass: { heading: 132, cog: 137, magneticHeading: null, deviation: 0 },
  depth: { depth: 24.6, temperature: 17, alarm: false, alarmDepth: 2 },
  gpsTime: { utcTime: '10:00', localTime: '11:00', date: '2026-11-04' },
  gpsAccuracy: null,
  ...overrides
});

describe('FloatingInstrument #233', () => {
  beforeEach(() => window.localStorage.clear());

  it('reprend SOG, COG, HDG et la profondeur du bandeau', () => {
    const { rerender } = render(<FloatingInstrument data={data()} type="speed" onMinimize={vi.fn()} />);
    expect(screen.getByTestId('floating-instrument').textContent).toContain('5.0 kn');
    expect(screen.getByTestId('floating-instrument').textContent).toContain('COG 137°');

    rerender(<FloatingInstrument data={data()} type="compass" onMinimize={vi.fn()} />);
    expect(screen.getByTestId('floating-instrument').textContent).toContain('COG 137°');
    expect(screen.getByTestId('floating-instrument').textContent).toContain('HDG 132°');

    rerender(<FloatingInstrument data={data()} type="depth" onMinimize={vi.fn()} />);
    expect(screen.getByTestId('floating-instrument').textContent).toContain('24.6 m');
    expect(screen.getByTestId('floating-instrument').textContent).toContain('TEMP 17 °C');
  });

  it('minimise vers le bandeau sans supprimer les données', () => {
    const onMinimize = vi.fn();
    render(<FloatingInstrument data={data()} type="depth" onMinimize={onMinimize} />);
    fireEvent.click(screen.getByTestId('floating-minimize'));
    expect(onMinimize).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('floating-instrument').textContent).toContain('24.6 m');
  });

  it('synchronise le vent avec le switch du bandeau', () => {
    render(
      <>
        <InstrumentBand data={data()} view="overview" />
        <FloatingInstrument data={data()} type="wind" onMinimize={vi.fn()} />
      </>
    );
    const floating = screen.getByTestId('floating-instrument');
    expect(floating.textContent).toContain('WIND · RÉEL');
    expect(floating.textContent).toContain('12 kt · 60°');
    expect(floating.textContent).toContain('TWD 261°');

    fireEvent.click(
      within(screen.getByTestId('overview-wind-mode-switch')).getByRole('button', { name: 'APPARENT' })
    );
    expect(floating.textContent).toContain('WIND · APPARENT');
    expect(floating.textContent).toContain('15 kt · 45°');
    expect(floating.textContent).toContain('AWS · AWA');
  });

  it('signale une donnée absente sans la remplacer silencieusement', () => {
    render(<FloatingInstrument data={data({ trueWind: null, wind: null, apparentWind: null })} type="wind" onMinimize={vi.fn()} />);
    expect(screen.getByTestId('floating-instrument').textContent).toContain('--');
    expect(screen.getByTestId('floating-instrument').textContent).toContain('vent réel indisponible');
  });
});
