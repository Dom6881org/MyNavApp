import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FloatingInstrument from './FloatingInstrument';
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

describe('FloatingInstrument #251', () => {
  beforeEach(() => window.localStorage.clear());

  it('reprend les quatre instruments HELM en version compacte', () => {
    const onResetMaxSpeed = vi.fn();
    const { rerender } = render(
      <FloatingInstrument data={data()} type="speed" onMinimize={vi.fn()} onResetMaxSpeed={onResetMaxSpeed} />
    );
    expect(screen.getByTestId('speed-gauge')).toBeTruthy();
    expect(screen.getByTestId('speed-gauge-sog-value').textContent).toContain('5.0');
    expect(screen.getByTestId('speed-gauge-stw-value').textContent).toContain('--');
    fireEvent.click(screen.getByTestId('speed-gauge-reset'));
    expect(onResetMaxSpeed).toHaveBeenCalledTimes(1);

    rerender(<FloatingInstrument data={data()} type="compass" onMinimize={vi.fn()} />);
    expect(screen.getByText('COG : 137')).toBeTruthy();
    expect(screen.getByText('HDG : 132°')).toBeTruthy();

    rerender(<FloatingInstrument data={data()} type="depth" onMinimize={vi.fn()} />);
    expect(screen.getByTestId('floating-depth-value').textContent).toContain('24.6');
    expect(screen.getByTestId('floating-depth-foot').textContent).toContain('17.0°');

    rerender(<FloatingInstrument data={data()} type="wind" onMinimize={vi.fn()} />);
    expect(screen.getByTestId('wind-dial-tws').textContent).toContain('12 kt');
    expect(screen.getByTestId('wind-dial-twa').textContent).toContain('60°');
    const readouts = screen.getByTestId('floating-wind-readouts');
    expect(readouts.textContent).toContain('TWS');
    expect(readouts.textContent).toContain('AWS');
    expect(readouts.textContent).toContain('TWA');
    expect(readouts.textContent).toContain('AWA');
    expect(readouts.textContent).toContain('15 kt');
    expect(readouts.textContent).toContain('45°');
  });

  it('signale les données absentes sans les remplacer silencieusement', () => {
    const empty = data({
      speed: null,
      compass: null,
      wind: null,
      trueWind: null,
      apparentWind: null,
      depth: null
    });
    const { rerender } = render(<FloatingInstrument data={empty} type="wind" onMinimize={vi.fn()} />);
    expect(screen.getByTestId('wind-no-data').textContent).toContain('no wind data');
    expect(screen.getByTestId('floating-wind-readouts').textContent).toContain('--');

    rerender(<FloatingInstrument data={empty} type="speed" onMinimize={vi.fn()} />);
    expect(screen.getByTestId('speed-gauge-sog-value').textContent).toContain('--');

    rerender(<FloatingInstrument data={empty} type="compass" onMinimize={vi.fn()} />);
    expect(screen.getByText('COG : --')).toBeTruthy();
    expect(screen.getByText('HDG : --')).toBeTruthy();

    rerender(<FloatingInstrument data={empty} type="depth" onMinimize={vi.fn()} />);
    expect(screen.getByTestId('floating-depth-unavailable').textContent).toContain('profondeur');
    expect(screen.getByTestId('floating-depth-unavailable').textContent).toContain('indisponible');
  });

  it('minimise vers le bandeau sans supprimer les données', () => {
    const onMinimize = vi.fn();
    render(<FloatingInstrument data={data()} type="depth" onMinimize={onMinimize} />);
    fireEvent.click(screen.getByTestId('floating-minimize'));
    expect(onMinimize).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('floating-depth-value').textContent).toContain('24.6');
  });

  it('identifie la fenêtre comme appartenant à ROUTING', () => {
    render(<FloatingInstrument data={data()} type="compass" view="routing" onMinimize={vi.fn()} />);
    expect(screen.getByRole('region', { name: /ROUTING/ })).toBeTruthy();
  });

  it('attribue une position initiale stable à chaque instrument (#251)', () => {
    const { rerender } = render(<FloatingInstrument data={data()} type="speed" onMinimize={vi.fn()} />);
    expect(screen.getByTestId('floating-instrument')).toHaveClass('floating-instrument-slot-0');

    rerender(<FloatingInstrument data={data()} type="wind" onMinimize={vi.fn()} />);
    expect(screen.getByTestId('floating-instrument')).toHaveClass('floating-instrument-slot-1');

    rerender(<FloatingInstrument data={data()} type="compass" onMinimize={vi.fn()} />);
    expect(screen.getByTestId('floating-instrument')).toHaveClass('floating-instrument-slot-2');

    rerender(<FloatingInstrument data={data()} type="depth" onMinimize={vi.fn()} />);
    expect(screen.getByTestId('floating-instrument')).toHaveClass('floating-instrument-slot-3');
  });

  it('reprend la dernière position fournie à la réouverture (#251)', () => {
    const onPositionChange = vi.fn();
    const { unmount } = render(
      <FloatingInstrument
        data={data()}
        type="wind"
        onMinimize={vi.fn()}
        initialPosition={{ x: 120, y: 80 }}
        onPositionChange={onPositionChange}
      />
    );
    expect(screen.getByTestId('floating-instrument')).toHaveStyle({ left: '120px', top: '80px', right: 'auto' });

    unmount();
    render(
      <FloatingInstrument
        data={data()}
        type="wind"
        onMinimize={vi.fn()}
        initialPosition={{ x: 120, y: 80 }}
        onPositionChange={onPositionChange}
      />
    );
    expect(screen.getByTestId('floating-instrument')).toHaveStyle({ left: '120px', top: '80px', right: 'auto' });
  });
});
