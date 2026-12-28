import React from 'react';
import InstrumentCard from './InstrumentCard';
import DepthInstrument, { DepthScaleBadge } from './DepthInstrument';

/** Carte PROFONDEUR COASTAL (#186), adossée au composant partagé #219.
 * La logique de colonne, d'échelle et d'alerte vit dans DepthInstrument
 * pour être reprise à l'identique par le central HELM. */

interface CoastalDepthCardProps {
  depth: number | null;
  temperature: number | null;
  alarmDepth?: number | null;
  sensorAlarm?: boolean;
}

export { DEPTH_ALERT_THRESHOLD } from './DepthInstrument';

const CoastalDepthCard: React.FC<CoastalDepthCardProps> = ({
  depth,
  temperature,
  alarmDepth = null,
  sensorAlarm = false
}) => (
  <InstrumentCard
    title="PROFONDEUR"
    hideToggle
    headerPrefix={<DepthScaleBadge depth={depth} />}
  >
    <DepthInstrument
      depth={depth}
      temperature={temperature}
      alarmDepth={alarmDepth}
      sensorAlarm={sensorAlarm}
    />
  </InstrumentCard>
);

export default CoastalDepthCard;
