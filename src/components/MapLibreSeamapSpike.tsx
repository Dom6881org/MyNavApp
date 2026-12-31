/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AISTarget, Position } from '../types';
import {
  SEAMAP_STYLE_URL,
  bearingErrorDegrees,
  createSeamapTransformRequest,
  loadMapLibre,
  positionsToGeoJSON,
  resolveMapBearing,
  routeToGeoJSON,
  type SpikeMapOrientation
} from '../utils/mapLibreSeamapSpike';
import type { MapViewSimpleProps } from './MapViewSimple';
import './MapLibreSeamapSpike.css';

const ORIENTATIONS: SpikeMapOrientation[] = ['north', 'heading', 'course'];
const ORIENTATION_BADGES: Record<SpikeMapOrientation, string> = { north: 'N', heading: 'H', course: 'C' };
const ORIENTATION_LABELS: Record<SpikeMapOrientation, string> = {
  north: 'North up',
  heading: 'Heading up',
  course: 'Course up'
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function makeVesselElement(): HTMLElement {
  const element = document.createElement('div');
  element.className = 'spike-vessel-marker';
  element.title = 'Vessel';
  const icon = document.createElement('div');
  icon.className = 'spike-vessel-icon';
  icon.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 L26 28 L16 22 L6 28 Z" fill="#19d3c5" stroke="#102532" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  element.appendChild(icon);
  return element;
}

function makeAisElement(): HTMLElement {
  const element = document.createElement('div');
  element.className = 'spike-ais-marker';
  const icon = document.createElement('div');
  icon.className = 'spike-ais-icon';
  icon.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3 L27 27 L16 21 L5 27 Z" fill="#60a5fa" stroke="#102532" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  element.appendChild(icon);
  return element;
}

/**
 * Spike #257 : MapLibre + Seamap en ligne, activé par ?maplibre=1.
 * Leaflet reste le rendu par défaut. Les limites de ce spike sont documentées
 * dans docs/spike-maplibre-seamap-257.md.
 */
const MapLibreSeamapSpike: React.FC<MapViewSimpleProps> = (props) => {
  const {
    data,
    aisTargets = [],
    showAIS = false,
    routingPickTarget = null,
    onRoutingMapPick,
    routingRoute,
    mapBaseStyle = 'standard',
    hidePositionTimeLabels = false,
    size
  } = props;

  const containerRef = useRef<HTMLDivElement>(null);
  const initialPositionRef = useRef<Position | null>(data.position ?? null);
  const mapRef = useRef<any>(null);
  const mapLibreRef = useRef<any>(null);
  const vesselMarkerRef = useRef<any>(null);
  const vesselIconRef = useRef<HTMLElement | null>(null);
  const aisMarkersRef = useRef<Map<string, { marker: any; icon: HTMLElement; target: AISTarget }>>(new Map());
  const trackPositionsRef = useRef<Position[]>([]);
  const lastBearingRef = useRef(0);
  const [mapReady, setMapReady] = useState(false);
  const [mapBearing, setMapBearing] = useState(0);
  const [mapOrientation, setMapOrientation] = useState<SpikeMapOrientation>('north');
  const [followVessel, setFollowVessel] = useState(true);
  const followVesselRef = useRef(true);
  const [error, setError] = useState<string | null>(null);

  const setFollowVesselEnabled = useCallback((enabled: boolean) => {
    followVesselRef.current = enabled;
    setFollowVessel(enabled);
  }, []);

  const visibleAISTargets = useMemo(() => aisTargets.filter(target =>
    Number.isFinite(target.latitude) && Number.isFinite(target.longitude) &&
    target.latitude >= -90 && target.latitude <= 90 &&
    target.longitude >= -180 && target.longitude <= 180
  ), [aisTargets]);

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    const aisMarkers = aisMarkersRef.current;

    const initialize = async () => {
      try {
        const maplibregl = await loadMapLibre();
        if (cancelled || !containerRef.current) return;
        mapLibreRef.current = maplibregl;

        let style: any = SEAMAP_STYLE_URL;
        try {
          const response = await fetch(SEAMAP_STYLE_URL, { cache: 'no-store' });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          style = await response.json();
        } catch (styleError) {
          setError(`Impossible de recharger style.json sans cache, utilisation de l’URL directe : ${errorMessage(styleError)}`);
        }
        if (cancelled || !containerRef.current) return;

        const initialPosition = initialPositionRef.current;
        const map = new maplibregl.Map({
          container: containerRef.current,
          style,
          center: initialPosition ? [initialPosition.longitude, initialPosition.latitude] : [3.05, 42.65],
          zoom: initialPosition ? 13 : 11,
          attributionControl: true,
          transformRequest: createSeamapTransformRequest(true)
        });
        mapRef.current = map;
        map.addControl(new maplibregl.NavigationControl(), 'top-right');
        map.addControl(new maplibregl.ScaleControl({ maxWidth: 100, unit: 'metric' }), 'bottom-left');

        map.on('load', () => {
          if (cancelled) return;
          map.addSource('spike-track', { type: 'geojson', data: positionsToGeoJSON([]) });
          map.addLayer({
            id: 'spike-track-line',
            type: 'line',
            source: 'spike-track',
            paint: { 'line-color': '#19d3c5', 'line-width': 4, 'line-opacity': 0.9 }
          });
          map.addSource('spike-route', { type: 'geojson', data: routeToGeoJSON(null) });
          map.addLayer({
            id: 'spike-route-line',
            type: 'line',
            source: 'spike-route',
            filter: ['==', ['geometry-type'], 'LineString'],
            paint: { 'line-color': '#a78bfa', 'line-width': 3, 'line-opacity': 0.95 }
          });
          map.addLayer({
            id: 'spike-route-points',
            type: 'circle',
            source: 'spike-route',
            filter: ['==', ['geometry-type'], 'Point'],
            paint: {
              'circle-radius': 5,
              'circle-color': '#a78bfa',
              'circle-stroke-color': '#102532',
              'circle-stroke-width': 2
            }
          });
          setMapReady(true);
          setError(null);
        });
        map.on('rotate', () => setMapBearing(map.getBearing()));
        map.on('dragstart', () => setFollowVesselEnabled(false));
        map.on('error', (event: any) => {
          if (!cancelled) setError(event?.error?.message ?? 'Erreur MapLibre');
        });

        if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
          observer = new ResizeObserver(() => map.resize());
          observer.observe(containerRef.current);
        }
      } catch (initError) {
        if (!cancelled) setError(errorMessage(initError));
      }
    };

    void initialize();
    return () => {
      cancelled = true;
      observer?.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      aisMarkers.forEach(entry => entry.marker.remove());
      aisMarkers.clear();
      vesselMarkerRef.current?.remove();
      vesselMarkerRef.current = null;
      vesselIconRef.current = null;
      mapLibreRef.current = null;
    };
  }, [setFollowVesselEnabled]);

  useEffect(() => {
    if (!mapReady) return;
    const maplibregl = mapLibreRef.current;
    const map = mapRef.current;
    if (!maplibregl || !map) return;
    if (!data.position) {
      vesselMarkerRef.current?.remove();
      vesselMarkerRef.current = null;
      vesselIconRef.current = null;
      return;
    }

    const lngLat: [number, number] = [data.position.longitude, data.position.latitude];
    if (!vesselMarkerRef.current) {
      const element = makeVesselElement();
      vesselIconRef.current = element.querySelector<HTMLElement>('.spike-vessel-icon');
      vesselMarkerRef.current = new maplibregl.Marker({ element, anchor: 'center' })
        .setLngLat(lngLat)
        .setPopup(new maplibregl.Popup({ closeButton: false }).setText('Vessel'))
        .addTo(map);
    } else {
      vesselMarkerRef.current.setLngLat(lngLat);
    }
    const heading = data.compass?.heading ?? data.compass?.cog ?? 0;
    if (vesselIconRef.current) {
      vesselIconRef.current.style.transform = `rotate(${heading - mapBearing}deg)`;
    }
  }, [mapReady, data.position, data.compass?.heading, data.compass?.cog, mapBearing]);

  useEffect(() => {
    if (!mapReady) return;
    const maplibregl = mapLibreRef.current;
    const map = mapRef.current;
    if (!maplibregl || !map) return;

    const visible = showAIS ? visibleAISTargets : [];
    const visibleKeys = new Set(visible.map(target => String(target.mmsi)));
    for (const [key, entry] of aisMarkersRef.current) {
      if (!visibleKeys.has(key)) {
        entry.marker.remove();
        aisMarkersRef.current.delete(key);
      }
    }

    for (const target of visible) {
      const key = String(target.mmsi);
      const lngLat: [number, number] = [target.longitude, target.latitude];
      const heading = target.cog ?? target.heading ?? 0;
      const popupText = `${target.name ?? 'AIS target'} · MMSI ${target.mmsi}`;
      const existing = aisMarkersRef.current.get(key);
      if (existing) {
        existing.target = target;
        existing.marker.setLngLat(lngLat);
        existing.marker.setPopup(new maplibregl.Popup({ closeButton: false }).setText(popupText));
        existing.icon.style.transform = `rotate(${heading - mapBearing}deg)`;
        continue;
      }
      const element = makeAisElement();
      const icon = element.querySelector<HTMLElement>('.spike-ais-icon');
      if (!icon) continue;
      icon.style.transform = `rotate(${heading - mapBearing}deg)`;
      const marker = new maplibregl.Marker({ element, anchor: 'center' })
        .setLngLat(lngLat)
        .setPopup(new maplibregl.Popup({ closeButton: false }).setText(popupText))
        .addTo(map);
      aisMarkersRef.current.set(key, { marker, icon, target });
    }
  }, [mapReady, visibleAISTargets, showAIS, mapBearing]);

  useEffect(() => {
    if (!mapReady || !data.position) return;
    const positions = trackPositionsRef.current;
    const previous = positions[positions.length - 1];
    if (!previous || previous.latitude !== data.position.latitude || previous.longitude !== data.position.longitude) {
      positions.push(data.position);
    }
    const source = mapRef.current?.getSource('spike-track');
    source?.setData(positionsToGeoJSON(positions));
  }, [mapReady, data.position]);

  useEffect(() => {
    if (!mapReady) return;
    const source = mapRef.current?.getSource('spike-route');
    source?.setData(routeToGeoJSON(routingRoute?.route));
  }, [mapReady, routingRoute?.route]);

  useEffect(() => {
    if (!mapReady || !followVessel || !followVesselRef.current || !data.position) return;
    const map = mapRef.current;
    if (!map || map.isMoving()) return;
    map.jumpTo({ center: [data.position.longitude, data.position.latitude] });
  }, [mapReady, followVessel, data.position]);

  useEffect(() => {
    if (!mapReady || !data.position) return;
    const map = mapRef.current;
    if (!map) return;
    const bearing = resolveMapBearing(
      mapOrientation,
      data.compass?.heading,
      data.compass?.cog,
      lastBearingRef.current
    );
    lastBearingRef.current = bearing;
    const bearingError = bearingErrorDegrees(bearing, map.getBearing());
    if (bearingError > 0.01) {
      map.jumpTo({ bearing });
    }
  }, [mapReady, mapOrientation, data.position, data.compass?.heading, data.compass?.cog]);

  useEffect(() => {
    if (!mapReady || !routingPickTarget || !onRoutingMapPick) return;
    const map = mapRef.current;
    if (!map) return;
    const handleClick = (event: any) => {
      onRoutingMapPick({ latitude: event.lngLat.lat, longitude: event.lngLat.lng });
    };
    const canvas = map.getCanvas() as HTMLCanvasElement;
    map.on('click', handleClick);
    canvas.style.cursor = 'crosshair';
    return () => {
      map.off('click', handleClick);
      canvas.style.cursor = '';
    };
  }, [mapReady, routingPickTarget, onRoutingMapPick]);

  useEffect(() => {
    if (!mapReady) return;
    const canvas = mapRef.current?.getCanvas() as HTMLCanvasElement | undefined;
    if (!canvas) return;
    canvas.style.filter = mapBaseStyle === 'muted'
      ? 'saturate(0.65)'
      : mapBaseStyle === 'faded'
        ? 'opacity(0.72)'
        : 'none';
  }, [mapReady, mapBaseStyle]);

  const recenter = () => {
    setFollowVesselEnabled(true);
    if (data.position && mapRef.current) {
      mapRef.current.jumpTo({ center: [data.position.longitude, data.position.latitude] });
    }
  };

  const cycleOrientation = () => {
    setMapOrientation(current => ORIENTATIONS[(ORIENTATIONS.indexOf(current) + 1) % ORIENTATIONS.length]);
  };

  return (
    <div
      className="instrument map-view spike-map-view"
      data-testid="maplibre-seamap-spike"
      style={{ width: size?.width || '100%', height: size?.height || '100%', minHeight: '0' }}
    >
      <div className="spike-map-toolbar">
        <span className="spike-map-title">SPIKE #257 · MapLibre + Seamap en ligne</span>
        {data.position && !hidePositionTimeLabels && (
          <span>{data.position.latitude.toFixed(4)}, {data.position.longitude.toFixed(4)}</span>
        )}
        {data.position && (
          <button
            type="button"
            className={`map-tool-button recenter-map-button ${followVessel ? 'layer-visible' : ''}`}
            aria-pressed={followVessel}
            aria-label="Center map on vessel"
            onClick={recenter}
          >
            Recentrer
          </button>
        )}
        {data.position && (
          <button
            type="button"
            className={`map-tool-button orientation-map-button ${mapOrientation !== 'north' ? 'layer-visible' : ''}`}
            aria-label={`Map orientation: ${ORIENTATION_LABELS[mapOrientation]}`}
            title={`${ORIENTATION_LABELS[mapOrientation]} · clic pour changer`}
            onClick={cycleOrientation}
          >
            {ORIENTATION_BADGES[mapOrientation]}
          </button>
        )}
      </div>
      <div className="spike-map-warning" role="alert">
        <strong>Not for navigational use.</strong> Seamap n’est pas une carte marine officielle.
      </div>
      {error && <div className="spike-map-error" role="alert">{error}</div>}
      <div className="spike-map-canvas" ref={containerRef} aria-label="Carte MapLibre Seamap spike" />
      <div className="spike-map-footer">
        <span>Spike en ligne · ?maplibre=1 · Leaflet reste le défaut</span>
        <a href="https://openwaters.io/charts/seamap" target="_blank" rel="noreferrer">© Open Waters: Seamap</a>
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
      </div>
    </div>
  );
};

export default MapLibreSeamapSpike;
