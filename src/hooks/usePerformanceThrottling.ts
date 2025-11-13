import { useCallback, useRef, useMemo } from 'react';
import {
  PerformanceContext,
  ThrottlingStrategy,
  ThermalLevel,
} from '@/types';
import { getStrategiesForLevel } from '@/strategies';

const DEFAULT_CONTEXT: PerformanceContext = {
  animationFrameRate: 60,
  backgroundTasksEnabled: true,
  videoProcessingQuality: 'high',
  backgroundSyncEnabled: true,
  logDetailLevel: 'verbose',
};

export function usePerformanceThrottling() {
  const contextRef = useRef<PerformanceContext>({ ...DEFAULT_CONTEXT });
  const appliedStrategiesRef = useRef<ThrottlingStrategy[]>([]);

  const getContext = useCallback((): PerformanceContext => {
    return { ...contextRef.current };
  }, []);

  const resetContext = useCallback((): void => {
    contextRef.current = { ...DEFAULT_CONTEXT };
    appliedStrategiesRef.current = [];
  }, []);

  const applyThrottling = useCallback((level: ThermalLevel): void => {
    const strategies = getStrategiesForLevel(level);

    appliedStrategiesRef.current.forEach((strategy) => {
      strategy.revert(contextRef.current);
    });

    strategies.forEach((strategy) => {
      strategy.apply(contextRef.current);
    });

    appliedStrategiesRef.current = strategies;
  }, []);

  const getPerformanceScore = useCallback((): number => {
    const ctx = contextRef.current;
    let score = 100;

    const frameRateReduction = (60 - ctx.animationFrameRate) / 60;
    score -= frameRateReduction * 20;

    if (!ctx.backgroundTasksEnabled) score -= 15;
    if (!ctx.backgroundSyncEnabled) score -= 10;

    if (ctx.videoProcessingQuality === 'medium') score -= 10;
    else if (ctx.videoProcessingQuality === 'low') score -= 25;

    if (ctx.logDetailLevel === 'normal') score -= 5;
    else if (ctx.logDetailLevel === 'minimal') score -= 10;

    return Math.max(0, score);
  }, []);

  const shouldThrottleTask = useCallback(
    (taskType: 'cpu-intensive' | 'io' | 'ui' | 'background'): boolean => {
      const ctx = contextRef.current;

      if (taskType === 'background' && !ctx.backgroundTasksEnabled) {
        return true;
      }

      if (taskType === 'cpu-intensive' && ctx.videoProcessingQuality === 'low') {
        return true;
      }

      return false;
    },
    []
  );

  const getThrottleFactor = useCallback((): number => {
    const ctx = contextRef.current;
    return ctx.animationFrameRate / 60;
  }, []);

  return useMemo(
    () => ({
      getContext,
      resetContext,
      applyThrottling,
      getPerformanceScore,
      shouldThrottleTask,
      getThrottleFactor,
    }),
    [
      getContext,
      resetContext,
      applyThrottling,
      getPerformanceScore,
      shouldThrottleTask,
      getThrottleFactor,
    ]
  );
}
