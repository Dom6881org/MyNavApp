/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Position } from '../../types';
import { formatCoordinate } from '../../utils/formatCoordinate';
import type { AnchorRecord } from '../../hooks/useAnchor';
import { formatAnchorTime } from '../../hooks/useAnchor';
import { SEAMAP_STYLE_URL, createSeamapTransformRequest, emptyFeatureCollection } from '../../utils/mapLibre';
import InstrumentCard from './InstrumentCard';

/** Carte du reset COASTAL (#186, maquettes c1/c4 validées) :
 * « Fond + bateau + ⚓ uniquement, épuré au max » (Dom).
 *
 * Composant carte MINIMAL dédié — PAS MapViewSimple (64 Ko : barbes de
 * vent, tracks, AIS, outils de routage…). Fond Seamap + bateau
 * + marqueur ⚓ du mouillage, rien d'autre.
 *
 * Pied de carte : bouton « ⚓ MOUILLAGE FAIT » pleine largeur (accent) ;
 * une fois mouillé, barre « ⚓ date heure · position » + QUITTER LE
 * MOUILLAGE / NOUVEAU MOUILLAGE (retour #186 — accent, pas de rouge). */

interface CoastalMapProps {
  position: Position | null;
  /** Cap du bateau (icône orientée), sinon COG, sinon triangle fixe. */
  heading: number | null;
  /** Mouillage enregistré (localStorage) — null tant que pas mouillé. */
  anchor: AnchorRecord | null;
  /** Enregistre un nouveau mouillage (REMPLACE l'ancien). */
  onDropAnchor: (latitude: number, longitude: number) => void;
  /** Quitte le mouillage : EFFACE le mouillage enregistré (#186). */
  onClearAnchor: () => void;
}

const makeBoatElement = (heading: number): HTMLElement => {
  const element = document.createElement('div');
  element.style.width = '26px';
  element.style.height = '26px';
  element.innerHTML = `<svg class="coastal-map-boat-icon" width="26" height="26" viewBox="0 0 26 26" style="transform:rotate(${heading}deg)">
    <path d="M 13 3 L 7.5 22 L 13 18.5 L 18.5 22 Z" fill="#ffffff" stroke="#1a2530" stroke-width="1"/>
  </svg>`;
  return element;
};

const makeAnchorElement = (): HTMLElement => {
  const element = document.createElement('div');
  element.className = 'coastal-map-anchor-icon';
  element.style.width = '30px';
  element.style.height = '30px';
  element.innerHTML = '<span class="coastal-map-anchor-pin">⚓</span>';
  return element;
};

const CoastalMap: React.FC<CoastalMapProps> = ({
  position,
  heading,
  anchor,
  onDropAnchor,
  onClearAnchor
}) => {
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const boatRef = useRef<any>(null);
  const anchorMarkerRef = useRef<any>(null);
  const initialPositionRef = useRef<Position | null>(position);
  if (position && !initialPositionRef.current) initialPositionRef.current = position;
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const hasPosition = position !== null;

  // Init une seule fois, dès qu'une position GPS est disponible.
  useEffect(() => {
    if (!hasPosition || mapRef.current || !mapDivRef.current) return;
    let cancelled = false;
    let mapLoaded = false;
    const initialPosition = initialPositionRef.current;

    const initialize = async () => {
      try {
        let style: any = SEAMAP_STYLE_URL;
        try {
          const response = await fetch(SEAMAP_STYLE_URL, { cache: 'no-store' });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          style = await response.json();
        } catch {
          // L'URL directe reste utilisable si le rechargement no-store échoue.
        }
        if (cancelled || !mapDivRef.current || !initialPosition) return;
        const map = new maplibregl.Map({
          container: mapDivRef.current,
          style,
          center: [initialPosition.longitude, initialPosition.latitude],
          zoom: 15,
          attributionControl: { compact: true },
          transformRequest: createSeamapTransformRequest(true),
          fadeDuration: 0
        });
        mapRef.current = map;
        map.on('load', () => {
          if (cancelled) return;
          mapLoaded = true;
          map.addSource('coastal-anchor-line', { type: 'geojson', data: emptyFeatureCollection() });
          map.addLayer({
            id: 'coastal-anchor-line-layer',
            type: 'line',
            source: 'coastal-anchor-line',
            paint: { 'line-color': '#4488ff', 'line-width': 1.5, 'line-opacity': 0.9, 'line-dasharray': [4, 6] }
          });
          setMapError(false);
          setMapReady(true);
        });
        map.on('error', (event: any) => {
          const message = event?.error?.message ?? '';
          if (message.includes('/assets/sprites/basics')) return;
          if (!cancelled && !mapLoaded) setMapError(true);
        });
        if (typeof ResizeObserver !== 'undefined' && mapDivRef.current) {
          resizeObserverRef.current = new ResizeObserver(() => mapRef.current?.resize());
          resizeObserverRef.current.observe(mapDivRef.current);
        }
      } catch {
        if (!cancelled) setMapError(true);
      }
    };

    void initialize();
    return () => {
      cancelled = true;
    };
  }, [hasPosition]);

  // Démontage (changement de vue) : la carte est détruite proprement.
  useEffect(() => {
    return () => {
      resizeObserverRef.current?.disconnect();
      resizeObserverRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
      boatRef.current = null;
      anchorMarkerRef.current = null;
    };
  }, []);

  // Init + update : bateau récentré à chaque position, ⚓ si mouillage.
  useEffect(() => {
    if (!mapReady || !position) return;
    const map = mapRef.current;
    if (!map) return;
    const lngLat: [number, number] = [position.longitude, position.latitude];

    if (!boatRef.current) {
      const element = makeBoatElement(heading ?? 0);
      boatRef.current = new maplibregl.Marker({ element, anchor: 'center' })
        .setLngLat(lngLat)
        .addTo(map);
    } else {
      boatRef.current.setLngLat(lngLat);
    }
    const boatIcon = boatRef.current.getElement().querySelector('.coastal-map-boat-icon') as HTMLElement | null;
    if (boatIcon) boatIcon.style.transform = `rotate(${heading ?? 0}deg)`;
    map.jumpTo({ center: lngLat });

    const anchorSource = map.getSource('coastal-anchor-line');
    if (anchor) {
      const anchorLngLat: [number, number] = [anchor.longitude, anchor.latitude];
      if (!anchorMarkerRef.current) {
        anchorMarkerRef.current = new maplibregl.Marker({ element: makeAnchorElement(), anchor: 'center' })
          .setLngLat(anchorLngLat)
          .addTo(map);
      } else {
        anchorMarkerRef.current.setLngLat(anchorLngLat);
      }
      anchorSource?.setData({
        type: 'FeatureCollection',
        features: [{
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: [anchorLngLat, lngLat] }
        }]
      });
    } else {
      anchorMarkerRef.current?.remove();
      anchorMarkerRef.current = null;
      anchorSource?.setData(emptyFeatureCollection());
    }
  }, [mapReady, position, heading, anchor]);

  const canDropAnchor = position !== null;

  return (
    <InstrumentCard title="CARTE" hideToggle>
      <div className="coastal-map-stage" data-testid="coastal-map" data-map-engine="maplibre">
        <div
          className="coastal-map-canvas"
          ref={mapDivRef}
          role="img"
          aria-label="Carte du mouillage"
        />
        {(!position || mapError) && (
          <div className="coastal-map-fallback" data-testid="coastal-map-fallback">
            {mapError ? 'carte indisponible' : 'pas de position GPS'}
          </div>
        )}
      </div>
      {anchor === null ? (
        <button
          type="button"
          className="coastal-anchor-btn"
          data-testid="coastal-anchor-btn"
          disabled={!canDropAnchor}
          onClick={() => {
            if (position) onDropAnchor(position.latitude, position.longitude);
          }}
        >
          ⚓ MOUILLAGE FAIT
        </button>
      ) : (
        <div className="coastal-anchor-bar" data-testid="coastal-anchor-bar">
          <span className="coastal-anchor-info">
            ⚓ {formatAnchorTime(anchor.timestamp)} ·{' '}
            {formatCoordinate(anchor.latitude, true)}{' '}
            {formatCoordinate(anchor.longitude, false)}
          </span>
          <div className="coastal-anchor-actions">
            <button
              type="button"
              className="coastal-anchor-btn quit"
              data-testid="coastal-anchor-quit-btn"
              onClick={onClearAnchor}
            >
              QUITTER LE MOUILLAGE
            </button>
            <button
              type="button"
              className="coastal-anchor-btn new"
              data-testid="coastal-anchor-btn"
              disabled={!canDropAnchor}
              onClick={() => {
                if (position) onDropAnchor(position.latitude, position.longitude);
              }}
            >
              NOUVEAU MOUILLAGE
            </button>
          </div>
        </div>
      )}
    </InstrumentCard>
  );
};

export default CoastalMap;
