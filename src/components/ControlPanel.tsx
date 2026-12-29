import React from 'react';
import { DashboardLayout, RoutingPolarSummary, UnitChangeHandler } from '../types';
import {
  FLOATING_INSTRUMENT_LABELS,
  FLOATING_INSTRUMENT_TYPES,
  parseFloatingInstrumentType,
  type FloatingInstrumentType
} from '../utils/floatingInstrument';

interface ControlPanelProps {
  layout: DashboardLayout;
  isGPSEnabled: boolean;
  gpsStatus: {
    isConnected: boolean;
    error: string | null;
    accuracy: number | null;
    lastUpdate: number | null;
  };
  hasGPS: boolean;
  onToggleGPSConnection: () => void;
  onThemeChange: (theme: 'light' | 'dark' | 'night') => void;
  onUnitChange: UnitChangeHandler;
  mapBaseStyle?: MapBaseStyle;
  onMapBaseStyleChange?: (style: MapBaseStyle) => void;
  routingPolars?: RoutingPolarSummary[];
  routingPolarId?: string | null;
  onRoutingPolarChange?: (id: string) => void;
  floatingInstrument?: FloatingInstrumentType | null;
  onFloatingInstrumentChange?: (type: FloatingInstrumentType | null) => void;
}

export type MapBaseStyle = 'standard' | 'muted' | 'faded';
const MAP_BASE_STYLE_LABELS: Record<MapBaseStyle, string> = {
  standard: 'Standard',
  muted: 'Muted land',
  faded: 'Faded land'
};

const ControlPanel: React.FC<ControlPanelProps> = ({
  layout,
  isGPSEnabled,
  gpsStatus,
  hasGPS,
  onToggleGPSConnection,
  onThemeChange,
  onUnitChange,
  mapBaseStyle,
  onMapBaseStyleChange,
  routingPolars,
  routingPolarId,
  onRoutingPolarChange,
  floatingInstrument = null,
  onFloatingInstrumentChange
}) => {

  return (
    <div className="control-panel">
      {/* Connection section */}
      <div className="control-section control-section-connection">
        <h3>Connection</h3>
        
        <div className="control-connection-actions">
          <button
            onClick={onToggleGPSConnection}
            className={`connection-button gps-button ${isGPSEnabled ? 'connected' : 'disconnected'}`}
            disabled={!hasGPS}
          >
            {isGPSEnabled
              ? gpsStatus.isConnected ? 'GPS connected' : gpsStatus.error ? 'Retry GPS' : 'Searching for GPS…'
              : 'Start GPS'}
          </button>
          <div className={`control-gps-status ${gpsStatus.isConnected ? 'connected' : 'disconnected'}`} role="status">
            {gpsStatus.isConnected
              ? `Position received · accuracy ±${gpsStatus.accuracy?.toFixed(0) ?? '?'} m`
              : gpsStatus.error
                ? gpsStatus.error
                : 'Allow location access and wait for a GPS fix.'}
          </div>
        </div>
      </div>

      <div className="control-section">
        <h3>Theme</h3>
        <div className="theme-selector">
          {['light', 'dark', 'night'].map(theme => (
            <button
              key={theme}
              onClick={() => onThemeChange(theme as 'light' | 'dark' | 'night')}
              className={`theme-button ${layout.theme === theme ? 'active' : ''}`}
            >
              {theme.charAt(0).toUpperCase() + theme.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {mapBaseStyle && onMapBaseStyleChange && (
        <div className="control-section">
          <h3>Chart background</h3>
          <div className="theme-selector">
            {(Object.keys(MAP_BASE_STYLE_LABELS) as MapBaseStyle[]).map(style => (
              <button
                key={style}
                onClick={() => onMapBaseStyleChange(style)}
                className={`theme-button ${mapBaseStyle === style ? 'active' : ''}`}
                aria-pressed={mapBaseStyle === style}
              >
                {MAP_BASE_STYLE_LABELS[style]}
              </button>
            ))}
          </div>
        </div>
      )}

      {onFloatingInstrumentChange && (
        <div className="control-section control-section-floating">
          <h3>OVERVIEW · instrument flottant</h3>
          <div className="unit-group">
            <select
              aria-label="Instrument flottant en configuration"
              data-testid="config-floating-select"
              value={floatingInstrument ?? ''}
              onChange={event => onFloatingInstrumentChange(parseFloatingInstrumentType(event.target.value))}
            >
              <option value="">Aucun</option>
              {FLOATING_INSTRUMENT_TYPES.map(type => (
                <option key={type} value={type}>{FLOATING_INSTRUMENT_LABELS[type]}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      {routingPolars && routingPolars.length > 0 && onRoutingPolarChange && (
        <div className="control-section">
          <h3>Boat polar</h3>
          <div className="unit-group">
            <select
              value={routingPolarId ?? ''}
              aria-label="Boat polar"
              onChange={event => onRoutingPolarChange(event.target.value)}
            >
              {routingPolars.map(polar => (
                <option key={polar.id} value={polar.id}>{polar.name}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="control-section">
        <h3>Units</h3>
        <div className="unit-selector">
          <div className="unit-group">
            <label>Speed:</label>
            <select 
              value={layout.units.speed}
              onChange={(e) => onUnitChange('speed', e.target.value as 'knots' | 'kmh' | 'mph')}
            >
              <option value="knots">Knots</option>
              <option value="kmh">km/h</option>
              <option value="mph">mph</option>
            </select>
          </div>
          <div className="unit-group">
            <label>Depth:</label>
            <select 
              value={layout.units.depth}
              onChange={(e) => onUnitChange('depth', e.target.value as 'meters' | 'feet' | 'fathoms')}
            >
              <option value="meters">Meters</option>
              <option value="feet">Feet</option>
              <option value="fathoms">Fathoms</option>
            </select>
          </div>
          <div className="unit-group">
            <label>Temperature:</label>
            <select 
              value={layout.units.temperature}
              onChange={(e) => onUnitChange('temperature', e.target.value as 'celsius' | 'fahrenheit')}
            >
              <option value="celsius">Celsius</option>
              <option value="fahrenheit">Fahrenheit</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ControlPanel;
