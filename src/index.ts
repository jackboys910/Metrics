export { useThermalMonitor } from '@/hooks/useThermalMonitor';
export { usePerformanceThrottling } from '@/hooks/usePerformanceThrottling';
export { useThermalAwareWorkQueue } from '@/hooks/useThermalAwareWorkQueue';

export type {
  ThermalState,
  ThermalLevel,
  ThermalConfig,
  ThermalMetrics,
  ThermalListener,
  ThrottlingStrategy,
  PerformanceContext,
  WorkItem,
  WorkQueue,
} from '@/types';

export { STRATEGY_MATRIX, getStrategiesForLevel } from '@/strategies';
