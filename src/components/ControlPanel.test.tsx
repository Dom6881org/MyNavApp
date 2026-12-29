import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ControlPanel from './ControlPanel';
import type { DashboardLayout } from '../types';

const layout: DashboardLayout = {
  instruments: [],
  theme: 'dark',
  units: { speed: 'knots', depth: 'meters', temperature: 'celsius' }
};

const renderPanel = (onFloatingInstrumentChange = vi.fn()) => {
  render(
    <ControlPanel
      layout={layout}
      isGPSEnabled={false}
      gpsStatus={{ isConnected: false, error: null, accuracy: null, lastUpdate: null }}
      hasGPS={true}
      onToggleGPSConnection={vi.fn()}
      onThemeChange={vi.fn()}
      onUnitChange={vi.fn()}
      floatingInstrument={null}
      onFloatingInstrumentChange={onFloatingInstrumentChange}
    />
  );
  return onFloatingInstrumentChange;
};

describe('ControlPanel #233', () => {
  it('choisit l’instrument flottant depuis la configuration', () => {
    const onFloatingInstrumentChange = renderPanel();
    fireEvent.change(screen.getByTestId('config-floating-select'), { target: { value: 'compass' } });
    expect(onFloatingInstrumentChange).toHaveBeenCalledWith('compass');
  });

  it('retire la fenêtre flottante avec Aucun', () => {
    const onFloatingInstrumentChange = renderPanel();
    fireEvent.change(screen.getByTestId('config-floating-select'), { target: { value: '' } });
    expect(onFloatingInstrumentChange).toHaveBeenCalledWith(null);
  });
});
