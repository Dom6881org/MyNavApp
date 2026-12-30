import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OverviewPanel from './OverviewPanel';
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

const modeButton = (view: 'overview' | 'coastal' | 'routing', label: string) =>
  within(screen.getByTestId(`${view}-wind-mode-switch`)).getByRole('button', { name: label });

describe('OverviewPanel / InstrumentBand #220', () => {
  beforeEach(() => window.localStorage.clear());

  it('affiche les tuiles et RÉEL par défaut avec TWS/TWA', () => {
    render(<OverviewPanel data={data()} />);
    expect(screen.getByTestId('overview-position').textContent).toContain("42°30.000'N");
    expect(screen.getByTestId('overview-position').textContent).toContain("3°6.000'E");
    expect(screen.getByTestId('overview-course').textContent).toContain('5.0 kn');
    expect(screen.getByTestId('overview-course').textContent).toContain('137°');
    expect(screen.getByTestId('overview-wind').textContent).toContain('WIND · RÉEL');
    expect(screen.getByTestId('overview-wind').textContent).toContain('12 kt · 60°');
    expect(screen.getByTestId('overview-wind').textContent).toContain('TWD 261°');
    expect(screen.getByTestId('overview-depth').textContent).toContain('24.6 m');
    expect(screen.getByTestId('overview-time').textContent).toContain('11:00');
    // #231 : le label « mode partagé » est retiré, le switch et le repli restent explicites.
    expect(screen.queryByText(/mode partagé/)).toBeNull();
    expect(screen.getByTestId('overview-wind-mode-switch')).toBeTruthy();
  });

  it('bascule MÉTÉO et APPARENT avec les grandeurs et la source', () => {
    render(<OverviewPanel data={data()} />);
    fireEvent.click(modeButton('overview', 'MÉTÉO'));
    expect(screen.getByTestId('overview-wind').textContent).toContain('WIND · MÉTÉO');
    expect(screen.getByTestId('overview-wind').textContent).toContain('12 kt · 320°');
    expect(screen.getByTestId('overview-wind-detail').textContent).toContain('GRIB');
    expect(window.localStorage.getItem('mynav:wind-strip-mode')).toBe('meteo');

    fireEvent.click(modeButton('overview', 'APPARENT'));
    expect(screen.getByTestId('overview-wind').textContent).toContain('WIND · APPARENT');
    expect(screen.getByTestId('overview-wind').textContent).toContain('15 kt · 45°');
    expect(screen.getByTestId('overview-wind-detail').textContent).toContain('AWS · AWA');
  });

  it('signale les données nulles sans repli silencieux', () => {
    render(<OverviewPanel data={data({
      position: null,
      speed: null,
      compass: null,
      wind: null,
      apparentWind: null,
      trueWind: null,
      depth: null,
      gpsTime: null
    })} />);
    expect(screen.getAllByText('--').length).toBe(5);
    expect(screen.getByTestId('overview-wind-detail').textContent).toContain('vent réel indisponible');
  });

  it('replie RÉEL vers MÉTÉO explicitement puis revient au RÉEL', async () => {
    const { rerender } = render(<OverviewPanel data={data()} />);
    rerender(<OverviewPanel data={data({ trueWind: null })} />);
    await waitFor(() => expect(screen.getByTestId('overview-wind').textContent).toContain('WIND · MÉTÉO'));
    expect(screen.getByTestId('overview-wind-detail').textContent).toContain('RÉEL indisponible · repli MÉTÉO · GRIB');

    rerender(<OverviewPanel data={data()} />);
    await waitFor(() => expect(screen.getByTestId('overview-wind').textContent).toContain('WIND · RÉEL'));
    expect(screen.getByTestId('overview-wind-detail').textContent).not.toContain('repli MÉTÉO');
  });

  it('laisse un RÉEL explicitement choisi sans donnée en indisponibilité', async () => {
    const { rerender } = render(<OverviewPanel data={data()} />);
    fireEvent.click(modeButton('overview', 'MÉTÉO'));
    rerender(<OverviewPanel data={data({ trueWind: null })} />);
    fireEvent.click(modeButton('overview', 'RÉEL'));
    await waitFor(() => expect(screen.getByTestId('overview-wind').textContent).toContain('WIND · RÉEL'));
    expect(screen.getByTestId('overview-wind').textContent).toContain('--');
    expect(screen.getByTestId('overview-wind-detail').textContent).toContain('vent réel indisponible');
  });

  it('partage le choix entre les instances COASTAL et OVERVIEW', () => {
    render(
      <>
        <InstrumentBand data={data()} view="coastal" />
        <InstrumentBand data={data()} view="overview" />
      </>
    );
    fireEvent.click(modeButton('coastal', 'APPARENT'));
    expect(modeButton('overview', 'APPARENT').getAttribute('aria-pressed')).toBe('true');
    expect(modeButton('coastal', 'APPARENT').getAttribute('aria-pressed')).toBe('true');
    expect(window.localStorage.getItem('mynav:wind-strip-mode')).toBe('apparent');
  });

  it('tourne plusieurs instruments flottants depuis les icônes OVERVIEW et ROUTING (#251)', () => {
    const onFloatingInstrumentToggle = vi.fn();
    const { rerender } = render(
      <InstrumentBand
        data={data()}
        view="overview"
        floatingInstruments={['wind', 'speed']}
        onFloatingInstrumentToggle={onFloatingInstrumentToggle}
      />
    );
    expect(screen.queryByTestId('overview-floating-select')).toBeNull();
    expect(screen.getByTestId('overview-float-wind').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('overview-float-speed').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('overview-float-compass').getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(screen.getByTestId('overview-float-speed'));
    expect(onFloatingInstrumentToggle).toHaveBeenLastCalledWith('speed');
    fireEvent.click(screen.getByTestId('overview-float-wind'));
    expect(onFloatingInstrumentToggle).toHaveBeenLastCalledWith('wind');
    fireEvent.click(screen.getByTestId('overview-float-compass'));
    expect(onFloatingInstrumentToggle).toHaveBeenLastCalledWith('compass');
    fireEvent.click(screen.getByTestId('overview-float-depth'));
    expect(onFloatingInstrumentToggle).toHaveBeenLastCalledWith('depth');
    expect(screen.queryByTestId('overview-float-time')).toBeNull();
    expect(screen.queryByTestId('overview-float-position')).toBeNull();

    rerender(
      <InstrumentBand
        data={data()}
        view="routing"
        floatingInstruments={[]}
        onFloatingInstrumentToggle={onFloatingInstrumentToggle}
      />
    );
    expect(screen.queryByTestId('routing-floating-select')).toBeNull();
    fireEvent.click(screen.getByTestId('routing-float-wind'));
    expect(onFloatingInstrumentToggle).toHaveBeenLastCalledWith('wind');
  });

  it('ne propose pas les icônes flottantes en COASTAL', () => {
    render(
      <InstrumentBand
        data={data()}
        view="coastal"
        floatingInstruments={['wind']}
        onFloatingInstrumentToggle={vi.fn()}
      />
    );
    expect(screen.queryByTestId('coastal-floating-select')).toBeNull();
    expect(screen.queryByTestId('coastal-float-speed')).toBeNull();
    expect(screen.queryByTestId('coastal-float-wind')).toBeNull();
    expect(screen.queryByTestId('coastal-float-compass')).toBeNull();
    expect(screen.queryByTestId('coastal-float-depth')).toBeNull();
  });
});
