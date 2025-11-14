import { useCallback, useRef, useMemo } from 'react'
import { PerformanceContext, ThrottlingStrategy, ThermalLevel } from '@/types'
import { getStrategiesForLevel } from '@/strategies'

const DEFAULT_CONTEXT: PerformanceContext = {
  animationFrameRate: 60,
  backgroundTasksEnabled: true,
  videoProcessingQuality: 'high',
  backgroundSyncEnabled: true,
  logDetailLevel: 'verbose',
}

const DEFAULT_FRAME_RATE = DEFAULT_CONTEXT.animationFrameRate

const FRAME_RATE_TARGETS: Record<Exclude<ThermalLevel, 'cool'>, number> = {
  warm: Math.max(30, Math.round(DEFAULT_FRAME_RATE * 0.75)),
  hot: Math.max(24, Math.round(DEFAULT_FRAME_RATE * 0.5)),
  critical: 20,
}

const VIDEO_QUALITY_TARGETS: Record<
  Exclude<ThermalLevel, 'cool'>,
  PerformanceContext['videoProcessingQuality']
> = {
  warm: 'high',
  hot: 'low',
  critical: 'low',
}

const LOG_LEVEL_TARGETS: Record<
  Exclude<ThermalLevel, 'cool'>,
  PerformanceContext['logDetailLevel']
> = {
  warm: 'normal',
  hot: 'minimal',
  critical: 'minimal',
}

const cloneContext = (context: PerformanceContext): PerformanceContext => ({
  animationFrameRate: context.animationFrameRate,
  backgroundTasksEnabled: context.backgroundTasksEnabled,
  videoProcessingQuality: context.videoProcessingQuality,
  backgroundSyncEnabled: context.backgroundSyncEnabled,
  logDetailLevel: context.logDetailLevel,
})

export function usePerformanceThrottling() {
  const contextRef = useRef<PerformanceContext>({ ...DEFAULT_CONTEXT })
  const appliedStrategiesRef = useRef<ThrottlingStrategy[]>([])
  const currentLevelRef = useRef<ThermalLevel>('cool')

  const getContext = useCallback(() => cloneContext(contextRef.current), [])

  const resetContext = useCallback(() => {
    appliedStrategiesRef.current.forEach((strategy) => {
      strategy.revert(contextRef.current)
    })
    contextRef.current = { ...DEFAULT_CONTEXT }
    appliedStrategiesRef.current = []
    currentLevelRef.current = 'cool'
  }, [])

  const applyLevelOverrides = useCallback(
    (level: ThermalLevel, context: PerformanceContext) => {
      if (level === 'cool') {
        return
      }

      const keyedLevel = level as Exclude<ThermalLevel, 'cool'>

      context.animationFrameRate = Math.max(
        15,
        Math.min(DEFAULT_FRAME_RATE, FRAME_RATE_TARGETS[keyedLevel])
      )

      if (level === 'hot' || level === 'critical') {
        context.backgroundTasksEnabled = false
      } else {
        context.backgroundTasksEnabled = true
      }

      if (level === 'critical') {
        context.backgroundSyncEnabled = false
      } else {
        context.backgroundSyncEnabled = true
      }

      context.videoProcessingQuality = VIDEO_QUALITY_TARGETS[keyedLevel]
      context.logDetailLevel = LOG_LEVEL_TARGETS[keyedLevel]
    },
    []
  )

  const applyThrottling = useCallback(
    (level: ThermalLevel) => {
      resetContext()

      if (level === 'cool') {
        return
      }

      const strategies = getStrategiesForLevel(level)
      strategies.forEach((strategy) => {
        strategy.apply(contextRef.current)
      })

      applyLevelOverrides(level, contextRef.current)
      appliedStrategiesRef.current = strategies
      currentLevelRef.current = level
    },
    [applyLevelOverrides, resetContext]
  )

  const getPerformanceScore = useCallback((): number => {
    const context = contextRef.current
    let score = 100

    const framePenalty =
      ((DEFAULT_FRAME_RATE - context.animationFrameRate) / DEFAULT_FRAME_RATE) *
      45
    score -= framePenalty

    if (!context.backgroundTasksEnabled) {
      score -= 12
    }

    if (!context.backgroundSyncEnabled) {
      score -= 10
    }

    if (context.videoProcessingQuality === 'medium') {
      score -= 12
    } else if (context.videoProcessingQuality === 'low') {
      score -= 25
    }

    if (context.logDetailLevel === 'normal') {
      score -= 5
    } else if (context.logDetailLevel === 'minimal') {
      score -= 12
    }

    return Math.max(0, Math.min(100, Math.round(score)))
  }, [])

  const shouldThrottleTask = useCallback(
    (taskType: 'cpu-intensive' | 'io' | 'ui' | 'background'): boolean => {
      const context = contextRef.current

      if (taskType === 'background') {
        return !context.backgroundTasksEnabled
      }

      if (taskType === 'cpu-intensive') {
        return (
          context.videoProcessingQuality === 'low' ||
          context.animationFrameRate <= FRAME_RATE_TARGETS.hot
        )
      }

      if (taskType === 'ui') {
        return context.animationFrameRate <= 24
      }

      if (taskType === 'io') {
        return (
          !context.backgroundSyncEnabled && context.logDetailLevel === 'minimal'
        )
      }

      return false
    },
    []
  )

  const getThrottleFactor = useCallback(() => {
    const factor = contextRef.current.animationFrameRate / DEFAULT_FRAME_RATE
    return Number(factor.toFixed(2))
  }, [])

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
  )
}
