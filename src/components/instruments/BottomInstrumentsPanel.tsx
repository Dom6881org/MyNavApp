import React, { useState } from 'react';
import type { NavigationData } from '../../types';
import { formatRelativeAngle } from '../../utils/instrumentPrimitives';
import InstrumentCard from './InstrumentCard';
import WindDial from './WindDial';
import WindNeedleSwitch from './WindNeedleSwitch';
import {
  readWindNeedleMode,
  writeWindNeedleMode,
  type WindNeedleMode
} from '../../utils/instrumentMode';

/** Rangée basse façon InstrumentCard (refonte instruments, finalisation —
 * #166) : remplace les WindIndicator/DepthSounder legacy par les cartes
 * de la refonte — WIND avec WindDial (bascule 123/◉ conservée), DEPTH en
 * numérique (pas de cadran possible → sans bascule), alarme profondeur
 * mise en avant comme dans COASTAL. */

interface BottomInstrumentsPanelProps {
  data: NavigationData;
}

const BottomInstrumentsPanel: React.FC<BottomInstrumentsPanelProps> = ({ data }) => {
  const depth = data.depth?.depth ?? null;
  const depthAlarm = data.depth?.alarm ?? false;
  const alarmDepth = data.depth?.alarmDepth ?? null;
  const twd = data.wind?.direction ?? null;
  // #218 : le cadran affiche le TWS du vent vrai, pas le vent du point.
  const tws = data.trueWind?.speedKnots ?? null;
  const awa = data.apparentWind?.angleDegrees ?? null;
  // #188 v5 : AWS pour les readouts apparents sous le cadran.
  const aws = data.apparentWind?.speedKnots ?? null;
  // #188 : TWA pour l'aiguille « vrai » du cadran relatif.
  const twa = data.trueWind?.angleDegrees ?? null;
  // #188 : même mode partagé que HELM et COASTAL (mynav:wind-needle).
  const [needleMode, setNeedleMode] = useState<WindNeedleMode>(readWindNeedleMode);

  return (
    <div
      className={depthAlarm ? 'bottom-instruments alarm' : 'bottom-instruments'}
      role="group"
      aria-label="Bottom instruments"
    >
      <InstrumentCard title="WIND">
        <div className="helm-central-value">
          <WindDial
            twdDeg={twd}
            twsKts={tws}
            awaDeg={awa}
            twaDeg={twa}
            mode={needleMode}
          />
          {/* #188 v5 (retour n°1) : switch SOUS la rosace — et readouts
              apparents colorés (bleu = apparent). */}
          <WindNeedleSwitch
            mode={needleMode}
            onChange={(m) => {
              setNeedleMode(m);
              writeWindNeedleMode(m);
            }}
            testId="bottom-wind-needle-switch"
          />
          <div className="helm-wind-readouts" data-testid="bottom-wind-readouts">
            <span className="helm-readout">
              <span className="helm-readout-lbl">AWS</span>
              <strong className="wind-apparent">{aws === null ? '--' : `${aws.toFixed(0)} kt`}</strong>
            </span>
            <span className="helm-readout">
              <span className="helm-readout-lbl">AWA</span>
              <strong className="wind-apparent">{formatRelativeAngle(awa)}</strong>
            </span>
          </div>
        </div>
      </InstrumentCard>
      <InstrumentCard
        title="DEPTH"
        hideToggle
        info={
          depthAlarm ? (
            <span className="instrument-wrapper-alarm" role="status">ALARM</span>
          ) : null
        }
      >
        <div className="helm-central-value" data-testid="bottom-depth">
          <span className="helm-big-value">{depth === null ? '--' : depth.toFixed(1)}</span>
          <span className="helm-unit">
            {depthAlarm
              ? `m · alarm at ${alarmDepth === null ? '--' : alarmDepth.toFixed(1)}`
              : 'm'}
          </span>
        </div>
      </InstrumentCard>
    </div>
  );
};

export default BottomInstrumentsPanel;
