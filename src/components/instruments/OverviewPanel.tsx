import React from 'react';
import type { NavigationData } from '../../types';
import InstrumentBand from './InstrumentBand';

/** Compatibilité OVERVIEW : le bandeau partagé vit dans InstrumentBand (#220). */
interface OverviewPanelProps {
  data: NavigationData;
}

const OverviewPanel: React.FC<OverviewPanelProps> = ({ data }) => (
  <InstrumentBand data={data} view="overview" />
);

export default OverviewPanel;
