import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import MapPositionReadout from './MapPositionReadout';

const position = { latitude: 41.739883, longitude: 3.0078 };
const gpsTime = { date: '29/12/2026', localTime: '16:02:38', utcTime: '15:02:38' };

describe('MapPositionReadout #245', () => {
  it('conserve LOCAL et UTC par défaut', () => {
    render(<MapPositionReadout position={position} gpsTime={gpsTime} part="time" />);
    expect(screen.getByText('LOCAL')).toBeInTheDocument();
    expect(screen.getByText('UTC')).toBeInTheDocument();
  });

  it('masque les labels heure sans enregistrer', () => {
    const { container } = render(
      <MapPositionReadout position={position} gpsTime={gpsTime} part="time" hideGpsTime />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('conserve REC quand les labels heure sont masqués', () => {
    render(
      <MapPositionReadout
        position={position}
        gpsTime={gpsTime}
        part="time"
        recording="00:01:23"
        hideGpsTime
      />
    );
    expect(screen.queryByText('LOCAL')).not.toBeInTheDocument();
    expect(screen.queryByText('UTC')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('REC 00:01:23');
  });

  it('conserve LAT et LON dans la vue legacy', () => {
    render(<MapPositionReadout position={position} gpsTime={gpsTime} part="position" />);
    expect(screen.getByText('LAT')).toBeInTheDocument();
    expect(screen.getByText('LON')).toBeInTheDocument();
  });
});
