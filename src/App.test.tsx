import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

const mockData = {
  position: null,
  speed: { speed: 5, sog: 5, stw: null, maxSpeed: null, averageSpeed: null },
  wind: null,
  apparentWind: null,
  trueWind: null,
  windGrid: [],
  windForecastStatus: { isLoading: false, error: null, updatedAt: null, gridError: null },
  compass: { heading: null, cog: null, magneticHeading: null, deviation: 0 },
  depth: null,
  gpsTime: null,
  gpsAccuracy: null
};

vi.mock('./hooks', () => ({
  useAISSettings: () => ({ isVisible: false, source: 'local', setSource: vi.fn(), setIsVisible: vi.fn() }),
  useNavigationData: () => ({
    navigationData: mockData,
    resetMaxSpeed: vi.fn(),
    requestWindGrid: vi.fn(),
    isGPSEnabled: true,
    gpsStatus: { isConnected: true, error: null, accuracy: null, lastUpdate: null },
    navigationSource: 'nmea',
    backendStatus: { isConnected: true, error: null },
    aisState: null,
    hasGPS: true,
    toggleGPSConnection: vi.fn()
  }),
  useDashboardLayout: () => ({
    layout: { instruments: [], theme: 'dark', units: 'metric' },
    setTheme: vi.fn(),
    setUnit: vi.fn()
  }),
  useTrackRecorder: () => ({
    status: { recording: false },
    tracks: [],
    error: null,
    isBusy: false,
    refresh: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    remove: vi.fn()
  }),
  useRoutingInput: () => ({ plan: null, setStartFromPosition: vi.fn(), setFinishFromPosition: vi.fn() }),
  useRoutingPolar: () => ({ polarId: 'polaire-sugar', polars: [] }),
  useRoutingRoute: () => ({ route: null, compute: vi.fn() }),
  useGrib: () => ({ status: { fresh: true }, isDownloading: false, download: vi.fn() })
}));

vi.mock('./components/MapView', () => ({
  default: ({ hidePositionTimeLabels = false }: { hidePositionTimeLabels?: boolean }) => (
    <div data-testid="map-view" data-hide-position-time-labels={String(hidePositionTimeLabels)} />
  )
}));
vi.mock('./components', () => ({
  InstrumentPanel: () => <div />,
  MotionPanel: () => <div />,
  RoutingPanel: () => <div />,
  InstrumentModesPanel: ({ onModeChange }: { onModeChange?: (mode: string) => void }) => (
    <div>
      <button onClick={() => onModeChange?.('overview')}>OVERVIEW</button>
      <button onClick={() => onModeChange?.('helm')}>HELM</button>
      <button onClick={() => onModeChange?.('prep')}>ROUTING</button>
    </div>
  )
}));
vi.mock('./components/instruments/BottomInstrumentsPanel', () => ({ default: () => <div /> }));
vi.mock('./components/instruments/InstrumentBand', () => ({
  default: ({ view, onFloatingInstrumentToggle }: {
    view?: string;
    onFloatingInstrumentToggle?: (type: 'wind' | 'speed') => void;
  }) => (
    <div data-testid={`${view ?? 'overview'}-band-mock`}>
      <button onClick={() => onFloatingInstrumentToggle?.('wind')}>float wind</button>
      <button onClick={() => onFloatingInstrumentToggle?.('speed')}>float speed</button>
    </div>
  )
}));
vi.mock('./components/instruments/HelmPanel', () => ({ default: () => <div /> }));
vi.mock('./components/instruments/CoastalPanel', () => ({ default: () => <div /> }));

describe('App #227', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('mynav:ui-mode', 'overview');
  });

  it('la carte reste montée quand on change de vue', () => {
    render(<App />);
    expect(screen.getByTestId('map-view')).toBeInTheDocument();
    expect(screen.getByTestId('map-view')).toHaveAttribute('data-hide-position-time-labels', 'true');
    fireEvent.click(screen.getByText('HELM'));
    expect(screen.getByTestId('map-view')).toBeInTheDocument();
    expect(document.querySelector('.ui-stage-map')).toHaveStyle({ display: 'none' });
    expect(screen.getByTestId('map-view')).toHaveAttribute('data-hide-position-time-labels', 'false');
    fireEvent.click(screen.getByText('OVERVIEW'));
    expect(screen.getByTestId('map-view')).toBeInTheDocument();
    expect(document.querySelector('.ui-stage-map')).not.toHaveStyle({ display: 'none' });
    expect(screen.getByTestId('map-view')).toHaveAttribute('data-hide-position-time-labels', 'true');
    fireEvent.click(screen.getByText('ROUTING'));
    expect(screen.getByTestId('map-view')).toHaveAttribute('data-hide-position-time-labels', 'true');
  });

  it('partage plusieurs sélections flottantes entre OVERVIEW et ROUTING (#251)', () => {
    render(<App />);
    fireEvent.click(screen.getByText('float wind'));
    fireEvent.click(screen.getByText('float speed'));
    expect(screen.getAllByTestId('floating-instrument')).toHaveLength(2);
    expect(screen.getAllByRole('region', { name: /OVERVIEW/ })).toHaveLength(2);

    fireEvent.click(screen.getByText('ROUTING'));
    expect(screen.getAllByRole('region', { name: /ROUTING/ })).toHaveLength(2);
    expect(screen.getAllByTestId('floating-instrument')).toHaveLength(2);

    fireEvent.click(screen.getAllByTestId('floating-minimize')[0]);
    expect(screen.getAllByTestId('floating-instrument')).toHaveLength(1);
  });

  it('rouvre une fenêtre flottante à sa dernière position (#251)', () => {
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const containerRect = {
        x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 600,
        width: 800, height: 600, toJSON: () => ({})
      };
      if (this.classList.contains('floating-instrument')) {
        return {
          ...containerRect, x: 100, y: 120, top: 120, left: 100,
          right: 290, bottom: 300, width: 190, height: 180
        };
      }
      return containerRect;
    });
    try {
      render(<App />);
      fireEvent.click(screen.getByText('float wind'));
      fireEvent.pointerDown(screen.getByTestId('floating-drag-handle'), {
        pointerId: 1, button: 0, clientX: 110, clientY: 130
      });
      fireEvent.pointerMove(window, { pointerId: 1, clientX: 210, clientY: 230 });
      fireEvent.pointerUp(window, { pointerId: 1 });

      fireEvent.click(screen.getByTestId('floating-minimize'));
      expect(screen.queryByTestId('floating-instrument')).not.toBeInTheDocument();

      fireEvent.click(screen.getByText('float wind'));
      expect(screen.getByTestId('floating-instrument')).toHaveStyle({ left: '200px', top: '220px' });
    } finally {
      rectSpy.mockRestore();
    }
  });
});
