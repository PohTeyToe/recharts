import { createSelector } from 'reselect';
import { RechartsRootState } from '../store';
import { CartesianGraphicalItemSettings, GraphicalItemId, PolarGraphicalItemSettings } from '../graphicalItemsSlice';
import { AxisId, defaultAxisId } from '../cartesianAxisSlice';
import { ChartData } from '../chartDataSlice';
import { selectChartDataState } from './dataSelectors';

export function selectXAxisIdFromGraphicalItemId(state: RechartsRootState, id: GraphicalItemId): AxisId {
  return state.graphicalItems.cartesianItems.find(item => item.id === id)?.xAxisId ?? defaultAxisId;
}

export function selectYAxisIdFromGraphicalItemId(state: RechartsRootState, id: GraphicalItemId): AxisId {
  return state.graphicalItems.cartesianItems.find(item => item.id === id)?.yAxisId ?? defaultAxisId;
}

export const selectAllUnfilteredGraphicalItems: (
  state: RechartsRootState,
) => ReadonlyArray<CartesianGraphicalItemSettings | PolarGraphicalItemSettings> = createSelector(
  [
    (state: RechartsRootState) => state.graphicalItems.cartesianItems,
    (state: RechartsRootState) => state.graphicalItems.polarItems,
  ],
  (cartesianItems, polarItems) => [...cartesianItems, ...polarItems],
);

/**
 * The data that a graphical item draws: its own, or else the data of the chart.
 */
export const selectDataOfGraphicalItem = (state: RechartsRootState, id: GraphicalItemId): ChartData | undefined => {
  const ownData = selectAllUnfilteredGraphicalItems(state).find(item => item.id === id)?.data;
  return ownData != null && ownData.length > 0 ? ownData : selectChartDataState(state).chartData;
};
