/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { AISBackendState, AISSource, AISTarget, DashboardLayout, NavigationData, Position, TrackRecorderStatus, TrackSummary, UnitChangeHandler, WindData } from '../types';
import ControlPanel from './ControlPanel';
import RoutingPanel, { RoutingPickTarget } from './RoutingPanel';
import MapPositionReadout from './MapPositionReadout';
import AppLogo from './AppLogo';
import { RoutingInput } from '../hooks/useRoutingInput';
import { RoutingPolarApi } from '../hooks/useRoutingPolar';
import { RoutingRouteApi } from '../hooks/useRoutingRoute';
import { GribApi } from '../hooks/useGrib';
import { buildWindLattice, barbPositionKey } from '../utils/windLattice';
import { isMapProfilingEnabled, reportMapPerformance } from '../utils/mapPerformance';
import {
  SEAMAP_STYLE_URL,
  bearingErrorDegrees,
  createSeamapTransformRequest,
  emptyFeatureCollection,
  getRouteCoordinates,
  padMapBounds,
  positionsToGeoJSON,
  resolveMapBearing,
  routeLineToGeoJSON,
  speedVectorToGeoJSON
} from '../utils/mapLibre';
import './MapViewSimple.css';



export interface MapViewSimpleProps {
  data: NavigationData;
  onWindGridRequest?: (visible: Position[], prefetch?: Position[]) => void;
  onRoutingMapPick?: (position: Position) => void;
  routingPickTarget?: RoutingPickTarget | null;
  routing?: RoutingInput;
  onRoutingPickRequest?: (target: RoutingPickTarget) => void;
  routingRoute?: RoutingRouteApi;
  onRoutingCompute?: () => void;
  gribApi?: GribApi;
  routingPolar?: RoutingPolarApi;
  aisTargets?: AISTarget[];
  aisState?: AISBackendState | null;
  showAIS?: boolean;
  aisSource?: AISSource;
  onAISSourceChange?: (source: AISSource) => void;
  onAISVisibilityChange?: (visible: boolean) => void;
  layout?: DashboardLayout;
  onThemeChange?: (theme: 'light' | 'dark' | 'night') => void;
  onUnitChange?: UnitChangeHandler;
  onToggleGPSConnection?: () => void;
  gpsStatus?: GPSStatus;
  navigationSource?: 'nmea' | 'browser' | 'none';
  hasGPS?: boolean;
  isGPSEnabled?: boolean;
  backendStatus?: { isConnected: boolean; error?: string | null };
  trackRecorder?: TrackRecorderControls;
  size?: { width: number | string; height: number | string };
  /** #172 : masque l'outil routing de la carte (bouton + panneau) quand
   *  tout le routing vit dans le cartouche (vues OVERVIEW/ROUTING). */
  hideRoutingTool?: boolean;
  /** #245 : OVERVIEW/ROUTING affichent POSITION/TIME dans le bandeau. */
  hidePositionTimeLabels?: boolean;
}

type TrackRecorderControls = {
  status: TrackRecorderStatus | null;
  tracks: TrackSummary[];
  error: string | null;
  isBusy: boolean;
  refresh: () => Promise<void>;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  remove: (trackId: string) => Promise<void>;
};

type MapOrientation = 'north' | 'heading' | 'course';
const ORIENTATION_ORDER: MapOrientation[] = ['north', 'heading', 'course'];
const ORIENTATION_LABELS: Record<MapOrientation, string> = {
  north: 'North up',
  heading: 'Heading up',
  course: 'Course up'
};
const ORIENTATION_BADGES: Record<MapOrientation, string> = { north: 'N', heading: 'H', course: 'C' };
const nextOrientation = (current: MapOrientation): MapOrientation =>
  ORIENTATION_ORDER[(ORIENTATION_ORDER.indexOf(current) + 1) % ORIENTATION_ORDER.length];
type MapToolPanel = 'ais' | 'weather' | 'gps' | 'track' | 'routing' | 'settings' | 'about' | null;
const NAVIGATION_SOURCE_LABELS: Record<NonNullable<MapViewSimpleProps['navigationSource']>, string> = {
  nmea: 'NMEA (backend)',
  browser: 'Browser GPS',
  none: 'No position source'
};
type GPSStatus = {
  isConnected: boolean;
  error: string | null;
  accuracy: number | null;
  lastUpdate: number | null;
};

const MapViewSimple: React.FC<MapViewSimpleProps> = ({
  data,
  hideRoutingTool = false,
  hidePositionTimeLabels = false,
  onWindGridRequest,
  onRoutingMapPick,
  routingPickTarget = null,
  routing,
  onRoutingPickRequest,
  routingRoute,
  onRoutingCompute,
  gribApi,
  routingPolar,
  aisTargets = [],
  aisState = null,
  showAIS = false,
  aisSource = 'local',
  onAISSourceChange,
  onAISVisibilityChange,
  layout,
  onThemeChange,
  onUnitChange,
  onToggleGPSConnection,
  gpsStatus,
  navigationSource = 'none',
  hasGPS = true,
  isGPSEnabled = true,
  backendStatus,
  trackRecorder,
  size
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const initialPositionRef = useRef<Position | null>(data.position ?? null);
  const vesselDataRef = useRef<NavigationData>(data);
  vesselDataRef.current = data;
  const vesselMarkerRef = useRef<any>(null);
  const vesselIconRef = useRef<HTMLElement | null>(null);
  const vesselPopupRef = useRef<any>(null);
  const vesselCleanupRef = useRef<() => void>(() => undefined);
  const aisMarkersRef = useRef<Map<string, {
    marker: any;
    icon: HTMLElement;
    target: AISTarget;
    source: AISSource;
    popup: any;
    cleanup: () => void;
  }>>(new Map());
  const windMarkersRef = useRef<Map<string, {
    marker: any;
    element: HTMLElement;
    barb: HTMLElement;
    wind: WindData;
    speed: number;
    direction: number;
    cleanup: () => void;
  }>>(new Map());
  const routeMarkersRef = useRef<Array<{ marker: any; cleanup: () => void }>>([]);
  const trackPositionsRef = useRef<Position[]>([]);
  const lastBearingRef = useRef<number | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [mapBearing, setMapBearing] = useState(0);
  const [mapOrientation, setMapOrientation] = useState<MapOrientation>('north');
  const [activeMapTool, setActiveMapTool] = useState<MapToolPanel>(null);
  const [showWindLayer, setShowWindLayer] = useState(true);
  const [followVessel, setFollowVessel] = useState(true);
  const followVesselRef = useRef(true);
  const [visibleTrackId, setVisibleTrackId] = useState<string | null>(null);
  const [savedTrackError, setSavedTrackError] = useState<string | null>(null);

  const setFollowVesselEnabled = useCallback((enabled: boolean) => {
    followVesselRef.current = enabled;
    setFollowVessel(enabled);
  }, []);

  // Live elapsed time for the REC badge while the backend records the track.
  const isTrackRecording = Boolean(trackRecorder?.status?.recording);
  const [recordingNow, setRecordingNow] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!isTrackRecording) return;
    setRecordingNow(Date.now());
    const timerId = window.setInterval(() => setRecordingNow(Date.now()), 1000);
    return () => window.clearInterval(timerId);
  }, [isTrackRecording]);

  const canOpenSettings = Boolean(
    layout && gpsStatus && onThemeChange && onUnitChange && onToggleGPSConnection
  );
  const visibleAISTargets = useMemo(() => aisTargets.filter(target =>
    Number.isFinite(target.latitude) && Number.isFinite(target.longitude) &&
    target.latitude >= -90 && target.latitude <= 90 &&
    target.longitude >= -180 && target.longitude <= 180
  ), [aisTargets]);
  const aisCredits = useMemo(() => Array.from(new Set(
    visibleAISTargets
      .map(target => target.attribution)
      .filter((credit): credit is string => Boolean(credit))
  )), [visibleAISTargets]);

  const hideTooltip = useCallback(() => {
    const tooltip = tooltipRef.current;
    if (!tooltip) return;
    tooltip.style.display = 'none';
    tooltip.innerHTML = '';
  }, []);

  const positionTooltip = useCallback((event: MouseEvent) => {
    const tooltip = tooltipRef.current;
    const overlay = overlayRef.current;
    if (!tooltip || !overlay) return;
    const rect = overlay.getBoundingClientRect();
    const x = Math.min(
      Math.max(8, event.clientX - rect.left + 12),
      Math.max(8, rect.width - tooltip.offsetWidth - 8)
    );
    const y = Math.min(
      Math.max(8, event.clientY - rect.top - tooltip.offsetHeight - 12),
      Math.max(8, rect.height - tooltip.offsetHeight - 8)
    );
    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y}px`;
  }, []);

  const showTooltip = useCallback((html: string, event: MouseEvent) => {
    const tooltip = tooltipRef.current;
    if (!tooltip) return;
    tooltip.innerHTML = html;
    tooltip.style.display = 'block';
    positionTooltip(event);
  }, [positionTooltip]);

  const bindMarkerInteractions = useCallback((
    marker: any,
    element: HTMLElement,
    getTooltip: () => string,
    getPopup?: () => string
  ) => {
    let popup: any = null;
    if (getPopup) {
      popup = new maplibregl.Popup({
        closeButton: false,
        className: 'nav-popup maplibre-nav-popup',
        maxWidth: '320px'
      }).setHTML(getPopup());
      marker.setPopup(popup);
    }
    const onEnter = (event: MouseEvent) => showTooltip(getTooltip(), event);
    const onMove = (event: MouseEvent) => positionTooltip(event);
    const onLeave = () => hideTooltip();
    element.addEventListener('mouseenter', onEnter);
    element.addEventListener('mousemove', onMove);
    element.addEventListener('mouseleave', onLeave);
    return {
      popup,
      cleanup: () => {
        element.removeEventListener('mouseenter', onEnter);
        element.removeEventListener('mousemove', onMove);
        element.removeEventListener('mouseleave', onLeave);
        hideTooltip();
      }
    };
  }, [hideTooltip, positionTooltip, showTooltip]);

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    let mapLoaded = false;
    const aisMarkers = aisMarkersRef.current;
    const windMarkers = windMarkersRef.current;

    const initialize = async () => {
      try {
        let style: any = SEAMAP_STYLE_URL;
        try {
          const response = await fetch(SEAMAP_STYLE_URL, { cache: 'no-store' });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          style = await response.json();
        } catch (styleError) {
          if (!cancelled) setWarning(`Style Seamap rechargé depuis l’URL directe : ${errorMessage(styleError)}`);
        }
        if (cancelled || !containerRef.current) return;

        const initialPosition = initialPositionRef.current;
        const map = new maplibregl.Map({
          container: containerRef.current,
          style,
          center: initialPosition ? [initialPosition.longitude, initialPosition.latitude] : [3.05, 42.65],
          zoom: initialPosition ? 15 : 11,
          attributionControl: { compact: true },
          transformRequest: createSeamapTransformRequest(true),
          fadeDuration: 0
        });
        mapRef.current = map;
        map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
        map.addControl(new maplibregl.ScaleControl({ maxWidth: 100, unit: 'metric' }), 'bottom-left');

        map.on('load', () => {
          if (cancelled) return;
          mapLoaded = true;
          map.addSource('nav-track', { type: 'geojson', data: positionsToGeoJSON([]) });
          map.addLayer({
            id: 'nav-track-line',
            type: 'line',
            source: 'nav-track',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#19d3c5', 'line-width': 4, 'line-opacity': 0.9 }
          });
          map.addSource('nav-route', { type: 'geojson', data: routeLineToGeoJSON(null) });
          map.addLayer({
            id: 'nav-route-sail-line',
            type: 'line',
            source: 'nav-route',
            filter: ['all', ['==', ['geometry-type'], 'LineString'], ['==', ['get', 'motor'], false], ['==', ['get', 'found'], true]],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#a78bfa', 'line-width': 3, 'line-opacity': 0.95 }
          });
          map.addLayer({
            id: 'nav-route-motor-line',
            type: 'line',
            source: 'nav-route',
            filter: ['all', ['==', ['geometry-type'], 'LineString'], ['==', ['get', 'motor'], true]],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#f5a623', 'line-width': 3, 'line-opacity': 0.95, 'line-dasharray': [4, 5] }
          });
          map.addLayer({
            id: 'nav-route-fallback-line',
            type: 'line',
            source: 'nav-route',
            filter: ['all', ['==', ['geometry-type'], 'LineString'], ['==', ['get', 'found'], false]],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#a78bfa', 'line-width': 3, 'line-opacity': 0.95, 'line-dasharray': [5, 6] }
          });
          map.addSource('nav-speed-vector', { type: 'geojson', data: speedVectorToGeoJSON(vesselDataRef.current) });
          map.addLayer({
            id: 'nav-speed-vector-line',
            type: 'line',
            source: 'nav-speed-vector',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#123b66', 'line-width': 4, 'line-opacity': 0.95 }
          });
          map.addSource('nav-saved-track', { type: 'geojson', data: emptyFeatureCollection() });
          map.addLayer({
            id: 'nav-saved-track-line',
            type: 'line',
            source: 'nav-saved-track',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#f4f8fb', 'line-width': 2, 'line-opacity': 0.85, 'line-dasharray': [2, 4] }
          });
          setMapReady(true);
          setFatalError(null);
        });
        map.on('rotate', () => setMapBearing(map.getBearing()));
        map.on('dragstart', () => setFollowVesselEnabled(false));
        map.on('error', (event: any) => {
          const message = event?.error?.message ?? 'Erreur MapLibre';
          if (message.includes('/assets/sprites/basics')) return;
          if (!cancelled) {
            if (mapLoaded) setWarning(message);
            else setFatalError(message);
          }
        });

        if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
          observer = new ResizeObserver(() => map.resize());
          observer.observe(containerRef.current);
        }
      } catch (initError) {
        if (!cancelled) setFatalError(errorMessage(initError));
      }
    };

    void initialize();
    return () => {
      cancelled = true;
      observer?.disconnect();
      vesselCleanupRef.current();
      vesselMarkerRef.current?.remove();
      vesselMarkerRef.current = null;
      vesselIconRef.current = null;
      vesselPopupRef.current = null;
      for (const entry of aisMarkers.values()) {
        entry.cleanup();
        entry.marker.remove();
      }
      aisMarkers.clear();
      for (const entry of windMarkers.values()) {
        entry.cleanup();
        entry.marker.remove();
      }
      windMarkers.clear();
      for (const entry of routeMarkersRef.current) {
        entry.cleanup();
        entry.marker.remove();
      }
      routeMarkersRef.current = [];
      hideTooltip();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [bindMarkerInteractions, hideTooltip, setFollowVesselEnabled]);

  useEffect(() => {
    if (!hideRoutingTool) return;
    setActiveMapTool(current => (current === 'routing' ? null : current));
  }, [hideRoutingTool]);

  useEffect(() => {
    if (!mapReady) return;
    const map = mapRef.current;
    if (!map) return;
    if (!data.position) {
      vesselCleanupRef.current();
      vesselMarkerRef.current?.remove();
      vesselMarkerRef.current = null;
      vesselIconRef.current = null;
      vesselPopupRef.current = null;
      return;
    }

    const lngLat: [number, number] = [data.position.longitude, data.position.latitude];
    const heading = data.compass?.heading ?? data.compass?.cog ?? 0;
    if (!vesselMarkerRef.current) {
      const element = makeBoatElement(heading);
      element.style.zIndex = '1000';
      vesselIconRef.current = element.querySelector<HTMLElement>('.boat-marker-icon');
      const marker = new maplibregl.Marker({ element, anchor: 'center' })
        .setLngLat(lngLat)
        .addTo(map);
      vesselMarkerRef.current = marker;
      const binding = bindMarkerInteractions(
        marker,
        element,
        () => getVesselTooltip(vesselDataRef.current),
        () => {
          const position = vesselDataRef.current.position;
          return position ? getVesselPopup(position) : '';
        }
      );
      vesselPopupRef.current = binding.popup;
      vesselCleanupRef.current = binding.cleanup;
    } else {
      vesselMarkerRef.current.setLngLat(lngLat);
    }
    if (vesselIconRef.current) {
      vesselIconRef.current.style.transform = `rotate(${heading - mapBearing}deg)`;
    }
    vesselMarkerRef.current.getElement().setAttribute(
      'aria-label',
      `Vessel · ${getHeadingSource(data.compass?.heading)} ${heading.toFixed(0)}°`
    );
    vesselPopupRef.current?.setHTML(getVesselPopup(data.position));
  }, [mapReady, data, mapBearing, bindMarkerInteractions]);

  useEffect(() => {
    if (!mapReady) return;
    const map = mapRef.current;
    if (!map) return;

    const visible = showAIS ? visibleAISTargets : [];
    const visibleKeys = new Set(visible.map(target => String(target.mmsi)));
    for (const [key, entry] of aisMarkersRef.current) {
      if (!visibleKeys.has(key)) {
        entry.cleanup();
        entry.marker.remove();
        aisMarkersRef.current.delete(key);
      }
    }

    for (const target of visible) {
      const key = String(target.mmsi);
      const lngLat: [number, number] = [target.longitude, target.latitude];
      const heading = target.heading ?? target.cog ?? 0;
      const targetSource = target.source ?? aisSource;
      const existing = aisMarkersRef.current.get(key);
      if (existing) {
        existing.target = target;
        existing.source = targetSource;
        existing.marker.setLngLat(lngLat);
        existing.icon.style.transform = `rotate(${heading - mapBearing}deg)`;
        existing.popup?.setHTML(getAISTargetPopup(target, targetSource));
        existing.marker.getElement().setAttribute('aria-label', `${target.name ?? 'AIS target'} · MMSI ${target.mmsi}`);
        continue;
      }
      const element = makeAisElement(target);
      const icon = element.querySelector<HTMLElement>('.ais-vessel-marker-icon');
      if (!icon) continue;
      const marker = new maplibregl.Marker({ element, anchor: 'center' })
        .setLngLat(lngLat)
        .addTo(map);
      const entry = {
        marker,
        icon,
        target,
        source: targetSource,
        popup: null as any,
        cleanup: (() => undefined) as () => void
      };
      const binding = bindMarkerInteractions(
        marker,
        element,
        () => getAISTargetTooltip(entry.target, entry.source),
        () => getAISTargetPopup(entry.target, entry.source)
      );
      entry.popup = binding.popup;
      entry.cleanup = binding.cleanup;
      aisMarkersRef.current.set(key, entry);
    }
  }, [mapReady, visibleAISTargets, showAIS, aisSource, mapBearing, bindMarkerInteractions]);

  useEffect(() => {
    if (!mapReady || !data.position) return;
    const positions = trackPositionsRef.current;
    const previous = positions[positions.length - 1];
    if (!previous || previous.latitude !== data.position.latitude || previous.longitude !== data.position.longitude) {
      positions.push(data.position);
    }
    const source = mapRef.current?.getSource('nav-track');
    source?.setData(positionsToGeoJSON(positions));
  }, [mapReady, data.position]);

  useEffect(() => {
    if (!mapReady) return;
    const map = mapRef.current;
    if (!map) return;
    const result = routingRoute?.route;
    map.getSource('nav-route')?.setData(routeLineToGeoJSON(result));
    for (const entry of routeMarkersRef.current) {
      entry.cleanup();
      entry.marker.remove();
    }
    routeMarkersRef.current = [];
    const coordinates = getRouteCoordinates(result);
    const addEndpoint = (role: 'departure' | 'destination', coordinate: [number, number]) => {
      const element = makeRouteEndpointElement(role);
      const marker = new maplibregl.Marker({ element, anchor: 'center' })
        .setLngLat(coordinate)
        .addTo(map);
      const binding = bindMarkerInteractions(
        marker,
        element,
        () => role === 'departure' ? 'Departure' : 'Destination'
      );
      routeMarkersRef.current.push({ marker, cleanup: binding.cleanup });
    };
    if (coordinates.length > 0) addEndpoint('departure', coordinates[0]);
    if (coordinates.length > 1) addEndpoint('destination', coordinates[coordinates.length - 1]);
  }, [mapReady, routingRoute?.route, bindMarkerInteractions]);

  useEffect(() => {
    if (!mapReady) return;
    mapRef.current?.getSource('nav-speed-vector')?.setData(speedVectorToGeoJSON(data));
  }, [mapReady, data]);

  useEffect(() => {
    if (!mapReady || !followVessel || !followVesselRef.current || !data.position) return;
    const map = mapRef.current;
    if (!map || map.isMoving()) return;
    const center = map.getCenter();
    if (Math.abs(center.lng - data.position.longitude) > 1e-7 || Math.abs(center.lat - data.position.latitude) > 1e-7) {
      map.jumpTo({ center: [data.position.longitude, data.position.latitude] });
    }
  }, [mapReady, followVessel, data.position]);

  useEffect(() => {
    if (!mapReady || !data.position) return;
    const map = mapRef.current;
    if (!map) return;
    const bearing = resolveMapBearing(
      mapOrientation,
      data.compass?.heading,
      data.compass?.cog,
      lastBearingRef.current ?? 0
    );
    lastBearingRef.current = bearing;
    if (map.isMoving()) return;
    if (bearingErrorDegrees(bearing, map.getBearing()) > 0.01) {
      map.jumpTo({ bearing });
    }
  }, [mapReady, mapOrientation, data.position, data.compass?.heading, data.compass?.cog]);

  useEffect(() => {
    if (!mapReady || !routingPickTarget || !onRoutingMapPick) return;
    const map = mapRef.current;
    if (!map) return;
    const handleClick = (event: any) => {
      onRoutingMapPick({ latitude: event.lngLat.lat, longitude: event.lngLat.lng });
      if (!hideRoutingTool) setActiveMapTool('routing');
    };
    const canvas = map.getCanvas() as HTMLCanvasElement;
    map.on('click', handleClick);
    canvas.style.cursor = 'crosshair';
    return () => {
      map.off('click', handleClick);
      canvas.style.cursor = '';
    };
  }, [mapReady, routingPickTarget, onRoutingMapPick, hideRoutingTool]);

  useEffect(() => {
    if (!mapReady || !onWindGridRequest) return;
    const map = mapRef.current;
    if (!map) return;
    let debounceId: number | undefined;
    const requestVisibleGrid = () => {
      if (debounceId !== undefined) window.clearTimeout(debounceId);
      debounceId = window.setTimeout(() => {
        const bounds = map.getBounds();
        const zoom = map.getZoom();
        const visible = buildWindLattice(padMapBounds(bounds, 0.1), zoom);
        const prefetch = [...buildWindLattice(padMapBounds(bounds, 0.2), zoom)];
        onWindGridRequest(visible, prefetch);
      }, 350);
    };
    requestVisibleGrid();
    map.on('moveend', requestVisibleGrid);
    map.on('zoomend', requestVisibleGrid);
    map.on('resize', requestVisibleGrid);
    return () => {
      if (debounceId !== undefined) window.clearTimeout(debounceId);
      map.off('moveend', requestVisibleGrid);
      map.off('zoomend', requestVisibleGrid);
      map.off('resize', requestVisibleGrid);
    };
  }, [mapReady, onWindGridRequest]);

  useEffect(() => {
    if (!mapReady) return;
    const map = mapRef.current;
    if (!map) return;
    const markers = windMarkersRef.current;
    if (!showWindLayer || data.windGrid.length === 0) {
      for (const entry of markers.values()) {
        entry.cleanup();
        entry.marker.remove();
      }
      markers.clear();
      if (containerRef.current) containerRef.current.dataset.windBarbsCount = '0';
      return;
    }

    const syncStartedAt = isMapProfilingEnabled() ? performance.now() : 0;
    const seen = new Set<string>();
    let added = 0;
    let updated = 0;
    let removed = 0;
    for (const point of data.windGrid) {
      const key = barbPositionKey(point);
      seen.add(key);
      const existing = markers.get(key);
      if (existing) {
        if (existing.speed !== point.wind.speed || existing.direction !== point.wind.direction) {
          const fresh = makeWindElement(point.wind);
          existing.element.innerHTML = fresh.innerHTML;
          existing.barb = existing.element.querySelector<HTMLElement>('.wind-map-barb') as HTMLElement;
          existing.wind = point.wind;
          existing.speed = point.wind.speed;
          existing.direction = point.wind.direction;
          updated += 1;
        }
        continue;
      }
      const element = makeWindElement(point.wind);
      const barb = element.querySelector<HTMLElement>('.wind-map-barb');
      if (!barb) continue;
      const marker = new maplibregl.Marker({ element, anchor: 'center' })
        .setLngLat([point.position.longitude, point.position.latitude])
        .addTo(map);
      const entry = {
        marker,
        element,
        barb,
        wind: point.wind,
        speed: point.wind.speed,
        direction: point.wind.direction,
        cleanup: (() => undefined) as () => void
      };
      const binding = bindMarkerInteractions(marker, element, () => getWindTooltip(entry.wind));
      entry.cleanup = binding.cleanup;
      markers.set(key, entry);
      added += 1;
    }

    for (const [key, entry] of markers) {
      if (!seen.has(key)) {
        entry.cleanup();
        entry.marker.remove();
        markers.delete(key);
        removed += 1;
      }
    }
    for (const entry of markers.values()) {
      entry.barb.style.transform = `rotate(${entry.wind.direction - mapBearing}deg)`;
    }
    if (containerRef.current) containerRef.current.dataset.windBarbsCount = String(markers.size);
    if (isMapProfilingEnabled()) {
      reportMapPerformance('wind-barb-sync', performance.now() - syncStartedAt, {
        count: markers.size,
        added,
        updated,
        removed,
        zoom: map.getZoom()
      });
    }
  }, [mapReady, data.windGrid, showWindLayer, mapBearing, bindMarkerInteractions]);

  useEffect(() => {
    if (!visibleTrackId || trackRecorder?.tracks.some(track => track.id === visibleTrackId)) return;
    mapRef.current?.getSource('nav-saved-track')?.setData(emptyFeatureCollection());
    setVisibleTrackId(null);
  }, [trackRecorder?.tracks, visibleTrackId]);

  const recordingElapsed = trackRecorder?.status?.recording
    ? formatRecordingElapsed(trackRecorder.status.startedAt ?? 0, recordingNow)
    : null;

  const recenter = () => {
    setFollowVesselEnabled(true);
    if (data.position && mapRef.current) {
      mapRef.current.jumpTo({ center: [data.position.longitude, data.position.latitude] });
    }
  };

  const toggleSavedTrack = async (trackId: string) => {
    const source = mapRef.current?.getSource('nav-saved-track');
    if (!source) return;
    if (visibleTrackId === trackId) {
      source.setData(emptyFeatureCollection());
      setVisibleTrackId(null);
      return;
    }
    try {
      const response = await fetch(`/api/tracks/${trackId}/export?format=geojson`);
      if (!response.ok) throw new Error(`Track export returned status ${response.status}.`);
      const geojson = await response.json();
      if (typeof geojson !== 'object' || geojson === null) throw new Error('Invalid track GeoJSON.');
      source.setData(geojson);
      setVisibleTrackId(trackId);
      setSavedTrackError(null);
    } catch (error) {
      setSavedTrackError(errorMessage(error));
    }
  };

  return (
    <div 
      className="instrument map-view" data-map-engine="maplibre" data-testid="map-view"
      style={{
        width: size?.width || '100%',
        height: size?.height || '100%',
        minHeight: '0',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-color)',
        borderRadius: '8px',
        overflow: 'hidden',
        flex: 1
      }}
    >
      {/* Header */}
      <div 
        className="instrument-header"
        style={{
          width: '100%',
          textAlign: 'center',
          padding: '0.5rem',
          background: 'rgba(0, 0, 0, 0.2)',
          borderRadius: '4px',
          marginBottom: '0.5rem',
          zIndex: 1000,
          position: 'relative'
        }}
      >
        <span className="instrument-title" style={{ fontSize: '0.9rem', fontWeight: 'bold' }}>
          Marine Chart · Open Waters Seamap
        </span>
      </div>
      
      <div className="map-nav-warning" role="note">
        <strong>Not for navigational use.</strong> Open Waters Seamap n’est pas une carte marine officielle.
      </div>
      {warning && <div className="map-warning-banner" role="status">{warning}</div>}

      {/* Map container */}
      <div 
        className="marine-chart-canvas"
        ref={overlayRef}
        style={{
          width: '100%',
          flex: 1,
          height: '100%',
          minHeight: '0',
          position: 'relative',
          overflow: 'hidden',
          border: '2px solid var(--accent-color)',
          borderRadius: '4px',
          background: fatalError ? 'var(--bg-secondary)' : '#0b1720'
        }}
      >
        <div className="maplibre-canvas" ref={containerRef} aria-label="Carte MapLibre Seamap" />
        {!fatalError && mapReady && data.position && (
          <>
            <MapPositionReadout
              position={data.position}
              gpsTime={data.gpsTime}
              part="time"
              recording={recordingElapsed}
              hideGpsTime={hidePositionTimeLabels}
            />
            {!hidePositionTimeLabels && (
              <MapPositionReadout position={data.position} gpsTime={data.gpsTime} part="position" />
            )}
          </>
        )}
        {showWindLayer && data.windForecastStatus.gridError && (
          <div className="map-status-badge" role="status" title={data.windForecastStatus.gridError}>
            Météo limitée
          </div>
        )}
        <div className="map-tools map-tools--left" onMouseDown={event => event.stopPropagation()}>
          <div className="map-tools-toolbar" role="group" aria-label="Map display">
            <div className="map-tool-item">
              <button
                className={`map-tool-button map-logo-button ${activeMapTool === 'about' ? 'active' : ''}`}
                type="button"
                aria-label="About MyNavApp"
                title="About MyNavApp"
                aria-expanded={activeMapTool === 'about'}
                aria-controls="map-about-panel"
                onClick={() => setActiveMapTool(activeMapTool === 'about' ? null : 'about')}
              >
                <AppLogo />
              </button>
              {activeMapTool === 'about' && (
                <section id="map-about-panel" className="map-tool-panel map-about-panel" aria-label="About MyNavApp">
                  <strong>MyNavApp <small>v{__APP_VERSION__}</small></strong>
                  <span>Personal marine navigation dashboard</span>
                  <span className={backendStatus?.isConnected ? 'about-ok' : 'about-warning'} title={backendStatus?.error ?? undefined}>
                    Backend: {backendStatus?.isConnected ? 'connected' : 'offline'}
                  </span>
                  <span>Position source: {NAVIGATION_SOURCE_LABELS[navigationSource]}</span>
                  <span>Charts: Open Waters Seamap · OpenStreetMap</span>
                  <span>Weather: Open-Meteo forecast</span>
                </section>
              )}
            </div>
            <div className="map-tool-divider" aria-hidden="true" />
            {data.position && (
              <button
                className={`map-tool-button recenter-map-button ${followVessel ? 'layer-visible' : ''}`}
                aria-pressed={followVessel}
                type="button"
                aria-label="Center map on vessel"
                title="Center map on vessel"
                disabled={!mapReady || Boolean(fatalError)}
                onClick={event => {
                  event.stopPropagation();
                  recenter();
                }}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="7" />
                  <circle cx="12" cy="12" r="2" />
                  <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                </svg>
              </button>
            )}
            {data.position && mapReady && (
              <button
                className={`map-tool-button orientation-map-button ${mapOrientation !== 'north' ? 'layer-visible' : ''}`}
                type="button"
                aria-label={`Map orientation: ${ORIENTATION_LABELS[mapOrientation]}`}
                title={`${ORIENTATION_LABELS[mapOrientation]} · click for ${ORIENTATION_LABELS[nextOrientation(mapOrientation)]}`}
                onClick={event => {
                  event.stopPropagation();
                  setMapOrientation(nextOrientation(mapOrientation));
                }}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="m12 5 3 7h-6l3-7Z" />
                  <path d="M12 12v7" />
                </svg>
                <span className="map-tool-mode" aria-hidden="true">{ORIENTATION_BADGES[mapOrientation]}</span>
              </button>
            )}
            <div className="map-tool-divider" aria-hidden="true" />
            {canOpenSettings && (
              <div className="map-tool-item">
                <button
                  className={`map-tool-button ${activeMapTool === 'settings' ? 'layer-visible' : ''}`}
                  type="button"
                  aria-label="Settings"
                  title="Settings"
                  aria-expanded={activeMapTool === 'settings'}
                  aria-controls="map-settings-panel"
                  onClick={() => setActiveMapTool(activeMapTool === 'settings' ? null : 'settings')}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" />
                    <path d="m19.4 13.5 1.1.9-1.4 2.4-1.4-.5a7.8 7.8 0 0 1-1.5.9l-.2 1.5h-2.8l-.3-1.5a7.8 7.8 0 0 1-1.5-.9l-1.4.5-1.4-2.4 1.1-.9a6.8 6.8 0 0 1 0-1.8l-1.1-.9 1.4-2.4 1.4.5a7.8 7.8 0 0 1 1.5-.9l.3-1.5H16l.2 1.5a7.8 7.8 0 0 1 1.5.9l1.4-.5 1.4 2.4-1.1.9a6.8 6.8 0 0 1 0 1.8Z" transform="translate(-1 -1)" />
                  </svg>
                </button>
                {activeMapTool === 'settings' && layout && gpsStatus &&
                  onThemeChange && onUnitChange && onToggleGPSConnection && (
                  <section id="map-settings-panel" className="map-tool-panel map-settings-panel" aria-label="Settings">
                    <div className="map-settings-heading">
                      <strong>SETTINGS</strong>
                      <button
                        type="button"
                        aria-label="Close settings panel"
                        title="Close settings panel"
                        onClick={() => setActiveMapTool(null)}
                      >
                        ×
                      </button>
                    </div>
                    <ControlPanel
                      layout={layout}
                      isGPSEnabled={isGPSEnabled}
                      gpsStatus={gpsStatus}
                      hasGPS={hasGPS}
                      onToggleGPSConnection={onToggleGPSConnection}
                      onThemeChange={onThemeChange}
                      onUnitChange={onUnitChange}
                      routingPolars={routingPolar?.polars}
                      routingPolarId={routingPolar?.polarId ?? null}
                      onRoutingPolarChange={routingPolar?.setPolarId}
                    />
                  </section>
                )}
              </div>
            )}
            <div className="map-tool-item">
              <button
                className={`map-tool-button ${showAIS ? 'layer-visible' : ''}`}
                type="button"
                aria-label={`${showAIS ? 'Hide' : 'Show'} AIS targets on map`}
                aria-pressed={showAIS}
                title={`${showAIS ? 'Hide' : 'Show'} AIS targets on map`}
                onClick={() => onAISVisibilityChange?.(!showAIS)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 3 20 19H4L12 3Z" />
                  <path d="M8 16h8M12 9v4" />
                </svg>
                <span className="map-tool-count">{getAISDetectedTargetCount(aisState)}</span>
              </button>
              <button
                className={`map-tool-details ${activeMapTool === 'ais' ? 'active' : ''}`}
                type="button"
                aria-label="AIS settings and status"
                aria-expanded={activeMapTool === 'ais'}
                aria-controls="map-ais-panel"
                title="AIS settings and status"
                onClick={() => setActiveMapTool(activeMapTool === 'ais' ? null : 'ais')}
              >
                ⚙
              </button>
              {activeMapTool === 'ais' && (
                <section id="map-ais-panel" className="map-tool-panel ais-map-controls" aria-label="AIS controls">
                  <label className="ais-map-source">
                    <span>AIS source</span>
                    <select
                      value={aisSource}
                      onChange={event => onAISSourceChange?.(event.target.value as AISSource)}
                    >
                      <option value="local">Local VHF · NMEA/UDP</option>
                      <option value="internet">Internet · Open Waters AIS</option>
                    </select>
                  </label>
                  <label className="ais-map-visibility">
                    <input
                      type="checkbox"
                      checked={showAIS}
                      onChange={event => onAISVisibilityChange?.(event.target.checked)}
                    />
                    <span>Show AIS targets</span>
                  </label>
                  <div className="ais-map-target-count" aria-live="polite">
                    <span>AIS targets detected</span>
                    <strong>{getAISDetectedTargetCount(aisState)}</strong>
                  </div>
                  <div className="ais-map-status" role="status">
                    {getAISStatusMessage(aisSource, aisState)}
                  </div>
                  {(aisSource === 'internet' || aisState?.source === 'internet') && (
                    <div className="ais-map-coverage">
                      <div>Open Waters AIS area: about 15 NM around the latest GPS position</div>
                      <div>
                        AIS data: <a href="https://openwaters.io/ais/" target="_blank" rel="noreferrer">Open Waters AIS</a>
                        {' · '}<a href="https://openwaters.io/ais/faq/license/" target="_blank" rel="noreferrer">Sources & licenses</a>
                      </div>
                      {aisCredits.map(credit => <div key={credit}>{credit}</div>)}
                    </div>
                  )}
                  {visibleAISTargets.length > 0 && (
                    <button
                      className="ais-map-zoom"
                      type="button"
                      disabled={!showAIS || !mapReady}
                      onClick={event => {
                        event.stopPropagation();
                        if (!mapReady || !mapRef.current || !showAIS) return;
                        const bounds = new maplibregl.LngLatBounds();
                        visibleAISTargets.forEach(target => bounds.extend([target.longitude, target.latitude]));
                        if (data.position) bounds.extend([data.position.longitude, data.position.latitude]);
                        mapRef.current.fitBounds(bounds, { padding: 48, maxZoom: 13 });
                      }}
                    >
                      Zoom to {visibleAISTargets.length === 1 ? 'target' : 'targets'} ({visibleAISTargets.length})
                    </button>
                  )}
                </section>
              )}
            </div>
            <div className="map-tool-item">
              <button
                className={`map-tool-button ${showWindLayer ? 'layer-visible' : ''}`}
                type="button"
                aria-label={`${showWindLayer ? 'Hide' : 'Show'} weather layer on map`}
                aria-pressed={showWindLayer}
                title={`${showWindLayer ? 'Hide' : 'Show'} weather layer on map`}
                onClick={() => setShowWindLayer(visible => !visible)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6.5 15.5h11a3.5 3.5 0 0 0 .2-7 5.7 5.7 0 0 0-10.8 1.2 3 3 0 0 0-.4 5.8Z" />
                  <path d="m8 19-1 2m6-2-1 2m6-2-1 2" />
                </svg>
              </button>
              <button
                className={`map-tool-details ${activeMapTool === 'weather' ? 'active' : ''}`}
                type="button"
                aria-label="Weather forecast information"
                aria-expanded={activeMapTool === 'weather'}
                aria-controls="map-weather-panel"
                title="Weather forecast information"
                onClick={() => setActiveMapTool(activeMapTool === 'weather' ? null : 'weather')}
              >
                i
              </button>
              {activeMapTool === 'weather' && (
                <section id="map-weather-panel" className="map-tool-panel wind-map-readout" aria-label="Weather forecast">
                  <strong>LOCAL WIND FORECAST</strong>
                  {data.wind ? (
                    <span>
                      {data.wind.speed.toFixed(1)} kn · FROM {getWindDirectionText(data.wind.direction)} {data.wind.direction.toFixed(0)}°
                    </span>
                  ) : (
                    <span>{data.windForecastStatus.error || (data.windForecastStatus.isLoading ? 'Loading…' : 'Waiting for GPS fix')}</span>
                  )}
                  {data.wind && <span>Hover over a wind barb for its forecast</span>}
                  {data.windForecastStatus.updatedAt && (
                    <span className="wind-map-updated">
                      Updated {new Date(data.windForecastStatus.updatedAt).toLocaleTimeString('en-GB')}
                    </span>
                  )}
                  {data.windForecastStatus.error && <span role="alert">{data.windForecastStatus.error}</span>}
                  {data.windForecastStatus.gridError && <span role="alert">{data.windForecastStatus.gridError}</span>}
                </section>
              )}
            </div>
          </div>
        </div>
        <div className="map-tools map-tools--right" onMouseDown={event => event.stopPropagation()}>
          <div className="map-tools-toolbar" role="group" aria-label="Map actions">
            <div className="map-tool-item">
              <button
                className={`map-tool-button gps-map-button ${gpsStatus?.isConnected || navigationSource === 'nmea' ? 'gps-connected' : 'gps-disconnected'}`}
                type="button"
                aria-label="GPS signal and position status"
                aria-expanded={activeMapTool === 'gps'}
                aria-controls="map-gps-panel"
                title={getGPSStatusMessage(gpsStatus, navigationSource, hasGPS, isGPSEnabled)}
                onClick={() => setActiveMapTool(activeMapTool === 'gps' ? null : 'gps')}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z" />
                  <circle cx="12" cy="9" r="2.3" />
                </svg>
                <span className="gps-map-indicator" aria-hidden="true" />
              </button>
              {activeMapTool === 'gps' && (
                <section id="map-gps-panel" className="map-tool-panel gps-map-readout" aria-label="GPS status">
                  <strong>GPS STATUS</strong>
                  <span>{getGPSStatusMessage(gpsStatus, navigationSource, hasGPS, isGPSEnabled)}</span>
                  {gpsStatus?.error && <span role="alert">{gpsStatus.error}</span>}
                </section>
              )}
            </div>
            {routing && !hideRoutingTool && (
              <div className="map-tool-item">
                <button
                  className={`map-tool-button ${activeMapTool === 'routing' ? 'layer-visible' : ''}`}
                  type="button"
                  aria-label="Routing"
                  title="Routing"
                  aria-expanded={activeMapTool === 'routing'}
                  aria-controls="map-routing-panel"
                  onClick={() => setActiveMapTool(activeMapTool === 'routing' ? null : 'routing')}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M15.5 8.5 13.2 13.2 8.5 15.5 10.8 10.8Z" />
                  </svg>
                </button>
              </div>
            )}
            {trackRecorder && (
              <div className="map-tool-item">
                <button
                  className={`map-tool-button track-record-button ${trackRecorder.status?.recording ? 'recording-active' : ''}`}
                  type="button"
                  aria-label={trackRecorder.status?.recording ? 'Stop track recording' : 'Start track recording'}
                  aria-pressed={Boolean(trackRecorder.status?.recording)}
                  title={trackRecorder.status?.recording ? 'Stop track recording' : 'Record the vessel track'}
                  disabled={trackRecorder.isBusy}
                  onClick={event => {
                    event.stopPropagation();
                    void (trackRecorder.status?.recording ? trackRecorder.stop() : trackRecorder.start());
                  }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="6" />
                  </svg>
                </button>
                <button
                  className={`map-tool-details ${activeMapTool === 'track' ? 'active' : ''}`}
                  type="button"
                  aria-label="Track recording and export"
                  aria-expanded={activeMapTool === 'track'}
                  aria-controls="map-track-panel"
                  title="Track recording and export"
                  onClick={() => {
                    if (activeMapTool !== 'track') void trackRecorder.refresh();
                    setActiveMapTool(activeMapTool === 'track' ? null : 'track');
                  }}
                >
                  i
                </button>
                {activeMapTool === 'track' && trackRecorder && (
                  <section id="map-track-panel" className="map-tool-panel track-map-controls" aria-label="Track recording and export">
                    <strong>TRACK RECORDING</strong>
                    <span className="track-map-status" role="status">
                      {trackRecorder.status?.recording
                        ? `Recording · ${formatTrackStartedAt(trackRecorder.status.startedAt ?? 0)} · ${trackRecorder.status.pointCount ?? 0} points`
                        : 'Not recording'}
                    </span>
                    {(trackRecorder.status?.error || trackRecorder.error) && (
                      <span role="alert">{trackRecorder.status?.error ?? trackRecorder.error}</span>
                    )}
                    <button
                      className="ais-map-zoom track-map-toggle"
                      type="button"
                      disabled={trackRecorder.isBusy}
                      onClick={() => void (trackRecorder.status?.recording ? trackRecorder.stop() : trackRecorder.start())}
                    >
                      {trackRecorder.status?.recording ? 'Stop recording' : 'Start recording'}
                    </button>
                    <div className="track-map-list-heading">
                      <strong>SAVED TRACKS</strong>
                      <button type="button" onClick={() => void trackRecorder.refresh()}>Refresh</button>
                    </div>
                    {trackRecorder.tracks.length === 0 ? (
                      <span className="track-map-status">No saved tracks yet.</span>
                    ) : (
                      <div className="track-map-list">
                        {trackRecorder.tracks.map(track => (
                          <div key={track.id} className="track-map-item">
                            <div className="track-map-item-info">
                              <strong>{formatTrackStartedAt(track.startedAt)}</strong>
                              <span>
                                {track.pointCount} points · {formatTrackSize(track.sizeBytes)}
                                {track.endedAt === null ? ' · recording' : ''}
                              </span>
                            </div>
                            <div className="track-map-item-actions">
                              <button
                                type="button"
                                disabled={!mapReady || trackRecorder.isBusy}
                                onClick={() => void toggleSavedTrack(track.id)}
                              >
                                {visibleTrackId === track.id ? 'Masquer' : 'Afficher'}
                              </button>
                              <a href={`/api/tracks/${track.id}/export?format=geojson`} download={`${track.id}.geojson`}>GeoJSON</a>
                              <a href={`/api/tracks/${track.id}/export?format=gpx`} download={`${track.id}.gpx`}>GPX</a>
                              <a href={`/api/tracks/${track.id}/export?format=csv`} download={`${track.id}.csv`}>CSV</a>
                              <button
                                type="button"
                                disabled={trackRecorder.isBusy}
                                onClick={() => void trackRecorder.remove(track.id)}
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {savedTrackError && <span role="alert">{savedTrackError}</span>}
                  </section>
                )}
              </div>
            )}
          </div>
        </div>
        {activeMapTool === 'routing' && routing && !hideRoutingTool && (
          <RoutingPanel
            routing={routing}
            pickTarget={routingPickTarget}
            onRequestPick={target => {
              // Le panneau reste ouvert pendant la sélection : le bouton actif
              // passe en "Click chart…" et le curseur de la carte en croix.
              onRoutingPickRequest?.(target);
            }}
            onClose={() => setActiveMapTool(null)}
            routeCalc={routingRoute}
            onComputeRoute={onRoutingCompute}
            gribCalc={gribApi}
            polarName={routingPolar?.polarName}
          />
        )}
        {!fatalError && !mapReady && (
          <div style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeContent: 'center',
            background: 'rgba(0, 0, 0, 0.8)',
            padding: '1rem',
            borderRadius: '8px',
            color: '#fff',
            fontSize: '1rem',
            zIndex: 1000,
            textAlign: 'center'
          }}>
            <div>Loading marine chart…</div>
          </div>
        )}

        {!fatalError && mapReady && !data.position && (
          <>
            <div className="map-gps-pending">
              Allow location access to show the chart around your vessel.
            </div>
          </>
        )}
        
        {/* Show an explicit error instead of silently switching to a non-marine map provider. */}
        {fatalError && (
          <div style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeContent: 'center',
            gap: '0.5rem',
            padding: '1.5rem',
            background: 'var(--bg-secondary)',
            color: 'var(--text-primary)',
            textAlign: 'center',
            lineHeight: 1.5,
            zIndex: 1000
          }}>
            <strong>Marine chart unavailable</strong>
            <span>{fatalError}</span>
          </div>
        )}
        <div ref={tooltipRef} className="nav-tooltip maplibre-nav-tooltip" aria-hidden="true" />
      </div>

      <div className="map-attributions">
        <a href="https://openwaters.io/charts/seamap" target="_blank" rel="noreferrer">© Open Waters: Seamap</a>
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
      </div>
      <details className="map-global-legend">
        <summary>Map legend</summary>
        <div className="map-global-legend-content">
          <div className="map-global-legend-item">
            <span className="map-legend-speed-vector" aria-hidden="true" />
            <span>Speed vector · 15 min (SOG / COG)</span>
          </div>
          <div className="map-global-legend-item">
            <span className="map-legend-track" aria-hidden="true" />
            <span>Past positions · GPS</span>
          </div>
          <div className="map-global-legend-item">
            <svg width="14" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path d={getWindBarbSvg(15, false)} fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
            <span>Wind barbs · hover for forecast</span>
          </div>
          <div className="map-global-legend-item">
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path d="M24 3 C30 12 33 24 32 37 Q31.500 43 27 44 L21 44 Q16.500 43 16 37 C15 24 18 12 24 3 Z" fill="#f4f8fb" stroke="#10202a" strokeWidth="2.500" strokeLinejoin="round" />
              <path d="M24 9 C27 16 28.500 24 28 33 L20 33 C19.500 24 21 16 24 9 Z" fill="#19d3c5" fillOpacity="0.85" />
            </svg>
            <span>Vessel · HDG</span>
          </div>
          <p>Each barb uses the forecast at its location; nearby winds may match due to model resolution.</p>
          <p>Fond vectoriel Open Waters Seamap · OpenStreetMap.</p>
          <p>Indicative data only · not a substitute for an official nautical chart.</p>
        </div>
      </details>
    </div>
  );
};

const getWindDirectionText = (degrees: number): string => {
  const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return directions[Math.round(degrees / 22.5) % 16];
};

const formatTrackStartedAt = (startedAt: number): string => {
  const started = new Date(startedAt);
  return `Track ${started.toLocaleDateString('en-GB')} ${started.toLocaleTimeString('en-GB')}`;
};

const formatRecordingElapsed = (startedAt: number, now: number): string => {
  const totalSeconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
};

const formatTrackSize = (sizeBytes: number): string => sizeBytes >= 1_048_576
  ? `${(sizeBytes / 1_048_576).toFixed(1)} MB`
  : `${Math.max(1, Math.round(sizeBytes / 1024))} KB`;

const getGPSStatusMessage = (
  gpsStatus: GPSStatus | undefined,
  navigationSource: 'nmea' | 'browser' | 'none',
  hasGPS: boolean,
  isGPSEnabled: boolean
): string => {
  if (navigationSource === 'nmea') return 'Navigation data received from NMEA';
  if (gpsStatus?.error) return gpsStatus.error;
  if (gpsStatus?.isConnected) {
    return `GPS connected · accuracy ±${gpsStatus.accuracy?.toFixed(0) ?? '?'} m`;
  }
  if (!hasGPS) return 'GPS unavailable in this browser';
  if (!isGPSEnabled) return 'GPS stopped';
  return 'Waiting for GPS fix';
};

const getHeadingSource = (heading: number | null | undefined): 'HDG' | 'COG' => (
  heading === null || heading === undefined ? 'COG' : 'HDG'
);

const getVesselTooltip = (data: NavigationData): string => {
  const speed = data.speed?.sog ?? data.speed?.speed ?? 0;
  const heading = data.compass?.heading;
  const cog = data.compass?.cog;
  const course = heading ?? cog ?? 0;
  const courseLabel = heading !== null && heading !== undefined
    ? 'HDG'
    : cog !== null && cog !== undefined
      ? 'COG'
      : 'Course';

  return buildInfoCard('Vessel', [
    ['SOG', `${speed.toFixed(1)} kn`],
    [courseLabel, `${course.toFixed(0)}°`]
  ], undefined, 'nav-card-vessel');
};

const BOAT_SVG = '<svg class="boat-marker-icon" viewBox="0 0 48 48" aria-hidden="true" style="transform:rotate(__HEADING__deg)"><path d="M24 3 C30 12 33 24 32 37 Q31.500 43 27 44 L21 44 Q16.500 43 16 37 C15 24 18 12 24 3 Z" fill="#f4f8fb" stroke="#10202a" stroke-width="2.500" stroke-linejoin="round"/><path d="M24 9 C27 16 28.500 24 28 33 L20 33 C19.500 24 21 16 24 9 Z" fill="#19d3c5" fill-opacity="0.85"/><rect x="20.500" y="26" width="7" height="9" rx="1.800" fill="#10202a" fill-opacity="0.75"/></svg>';

const errorMessage = (error: unknown): string => error instanceof Error ? error.message : String(error);

const makeBoatElement = (heading: number): HTMLElement => {
  const element = document.createElement('div');
  element.className = 'boat-marker';
  element.style.width = '28px';
  element.style.height = '28px';
  element.innerHTML = BOAT_SVG.replace('__HEADING__', String(heading));
  return element;
};

const makeAisElement = (target: AISTarget): HTMLElement => {
  const heading = target.heading ?? target.cog ?? 0;
  const element = document.createElement('div');
  element.className = 'ais-vessel-marker';
  element.style.width = '22px';
  element.style.height = '22px';
  element.innerHTML = `<svg class="ais-vessel-marker-icon" viewBox="0 0 48 48" aria-hidden="true" style="transform:rotate(${heading}deg)"><path d="M24 4 C29 13 31 24 30 36 Q29.500 41 26 42 L22 42 Q18.500 41 18 36 C17 24 19 13 24 4 Z" fill="#ffd166" stroke="#10202a" stroke-width="2.500" stroke-linejoin="round"/><path d="M24 12 L24 34" stroke="#fff4cf" stroke-width="2" stroke-linecap="round"/></svg>`;
  return element;
};

const makeWindElement = (wind: WindData): HTMLElement => {
  const element = document.createElement('div');
  element.className = 'wind-map-barb-icon';
  element.style.width = '32px';
  element.style.height = '32px';
  element.innerHTML = `<svg class="wind-map-barb" viewBox="0 0 48 48" aria-hidden="true" style="transform:rotate(${wind.direction}deg)">${getWindBarbSvg(wind.speed)}</svg>`;
  return element;
};

const makeRouteEndpointElement = (role: 'departure' | 'destination'): HTMLElement => {
  const element = document.createElement('div');
  element.className = `route-endpoint-marker route-endpoint-${role}`;
  element.style.width = '10px';
  element.style.height = '10px';
  return element;
};

const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[character] ?? character);

// Callers pass pre-escaped text; values are plain strings built from numbers or escaped fields.
const buildInfoCard = (title: string, rows: Array<[string, string]>, note?: string, kind = ''): string => {
  const body = rows
    .map(([label, value]) => `<div class="nav-card-row"><span>${label}</span><strong>${value}</strong></div>`)
    .join('');
  return `<div class="nav-card ${kind}"><div class="nav-card-title">${title}</div>${body}${note ? `<div class="nav-card-note">${note}</div>` : ''}</div>`;
};

const getAISTargetTooltip = (target: AISTarget, source: AISSource): string => {
  const speed = target.sog === null ? '—' : `${target.sog.toFixed(1)} kn`;
  const note = source === 'local'
    ? 'Local VHF AIS'
    : `Internet AIS · Open Waters AIS${target.upstreamSource ? ` · ${escapeHtml(target.upstreamSource)}` : ''}`;
  return buildInfoCard(
    escapeHtml(target.name ?? 'Unknown vessel'),
    [['MMSI', escapeHtml(target.mmsi)], ['SOG', speed]],
    note,
    'nav-card-ais'
  );
};

const getAISTargetPopup = (target: AISTarget, source: AISSource): string => {
  const course = target.cog === null ? '—' : `${target.cog.toFixed(0)}°`;
  const heading = target.heading === null ? '—' : `${target.heading.toFixed(0)}°`;
  const updated = new Date(target.positionAt ?? target.updatedAt).toLocaleTimeString('en-GB');
  const rows: Array<[string, string]> = [
    ['MMSI', escapeHtml(target.mmsi)],
    ['SOG', target.sog === null ? '—' : `${target.sog.toFixed(1)} kn`],
    ['COG', course],
    ['HDG', heading],
    ['Source', source === 'local' ? 'Local VHF' : target.upstreamSource ? `Open Waters · ${escapeHtml(target.upstreamSource)}` : 'Open Waters AIS']
  ];
  if (target.license) rows.push(['License', escapeHtml(target.license)]);
  rows.push(['Last report', updated]);
  const credit = source === 'internet'
    ? `${target.attribution ? `${escapeHtml(target.attribution)}<br>` : ''}<a href="https://openwaters.io/ais/faq/license/" target="_blank" rel="noreferrer">Sources & licenses</a><br>`
    : '';
  return buildInfoCard(
    escapeHtml(target.name ?? 'Unknown vessel'),
    rows,
    `${credit}AIS positions may be delayed; not for collision avoidance.`,
    'nav-card-ais'
  );
};

const getVesselPopup = (position: Position): string => buildInfoCard('Vessel position', [
  ['LAT', `${position.latitude.toFixed(6)}°`],
  ['LON', `${position.longitude.toFixed(6)}°`]
], undefined, 'nav-card-vessel');

const getWindTooltip = (wind: WindData): string => buildInfoCard('Wind forecast', [
  ['Speed', `${wind.speed.toFixed(1)} kn`],
  ['From', `${getWindDirectionText(wind.direction)} ${wind.direction.toFixed(0)}°`],
  ['Gusts', `${wind.gust.toFixed(1)} kn`]
], 'Open-Meteo', 'nav-card-wind');

const getAISStatusMessage = (source: AISSource, state: AISBackendState | null): string => {
  if (!state) return 'Waiting for local navigation backend.';
  if (state.source === 'internet' && source === 'local') {
    // Local AIS is silent: the backend fell back to Open Waters AIS targets.
    if (state.internetError) return `No local AIS data · ${state.internetError}`;
    if (!state.internetConnected) return 'No local AIS data · connecting to Open Waters AIS…';
    return state.internetTargetCount > 0
      ? `No local AIS data · ${state.internetTargetCount} Internet target${state.internetTargetCount === 1 ? '' : 's'} received.`
      : 'No local AIS data · connected to Open Waters AIS, no targets in this area yet.';
  }
  if (state.source === 'local') {
    if (state.localTargetCount > 0) {
      return `${state.localTargetCount} local target${state.localTargetCount === 1 ? '' : 's'} received.`;
    }
    return state.localNmeaPort === null
      ? 'Local AIS listener is disabled (NMEA_UDP_PORT=0).'
      : `Waiting for VHF AIS data on UDP port ${state.localNmeaPort}.`;
  }
  if (state.internetError) return state.internetError;
  if (!state.internetConnected) return 'Connecting to Open Waters AIS…';
  return state.internetTargetCount > 0
    ? `${state.internetTargetCount} Internet target${state.internetTargetCount === 1 ? '' : 's'} received.`
    : 'Connected to Open Waters AIS; no targets reported in this area yet.';
};

const getAISDetectedTargetCount = (state: AISBackendState | null): number => {
  if (!state) return 0;
  return state.source === 'local' ? state.localTargetCount : state.internetTargetCount;
};

const getWindBarbSvg = (speedKnots: number, includeOutline = true): string => {
  const roundedSpeed = Math.round(speedKnots / 5) * 5;
  const paths: string[] = [];
  const flags = Math.floor(roundedSpeed / 50);
  const fullBarbs = Math.floor((roundedSpeed % 50) / 10);
  const halfBarb = (roundedSpeed % 10) >= 5;
  let y = 7;

  paths.push('M24 42 L24 7');

  for (let index = 0; index < flags; index += 1) {
    paths.push(`M24 ${y} L40 ${y + 7} L24 ${y + 14} Z`);
    y += 14;
  }

  for (let index = 0; index < fullBarbs; index += 1) {
    paths.push(`M24 ${y} L39 ${y + 7}`);
    y += 7;
  }

  if (halfBarb) {
    paths.push(`M24 ${y} L32 ${y + 4}`);
  }

  const path = paths.join(' ');
  if (!includeOutline) return path;

  // #86 : code couleur par force de vent restauré (rouge > 30 kt, orange > 20 kt,
  // blanc sinon). Le motif de suppression d'origine (clignotement à chaque
  // reconstruction d'icône) n'existe plus : le rendu incrémental (#50) ne recrée
  // une icône que si vitesse ou direction change, et le zoom par paliers (#62)
  // a supprimé le churn de reconstruction.
  const color = speedKnots > 30 ? '#ff4d4f' : speedKnots > 20 ? '#ff9f43' : '#fff';
  return `<path d="${path}" fill="none" stroke="#10202a" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
};


export default MapViewSimple;
