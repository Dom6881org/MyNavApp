import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ControlPanel from './ControlPanel';
import type { DashboardLayout } from '../types';

const layout: DashboardLayout = {
  instruments: [],
  theme: 'dark',
  units: { speed: 'knots', depth: 'meters', temperature: 'celsius' }
};

const renderPanel = () => {
  render(
    <ControlPanel
      layout={layout}
      isGPSEnabled={false}
      gpsStatus={{ isConnected: false, error: null, accuracy: null, lastUpdate: null }}
      hasGPS={true}
      onToggleGPSConnection={vi.fn()}
      onThemeChange={vi.fn()}
      onUnitChange={vi.fn()}
    />
  );
};

describe('ControlPanel #249', () => {
  it('ne propose plus de sélection flottante dans la configuration', () => {
    renderPanel();
    expect(screen.queryByTestId('config-floating-select')).toBeNull();
    expect(screen.queryByText(/instrument flottant/)).toBeNull();
  });
});
