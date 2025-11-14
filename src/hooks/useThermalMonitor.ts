import { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import {
  ThermalState,
  ThermalLevel,
  ThermalConfig,
  ThermalMetrics,
  ThermalListener,
  EvaluationReason,
  InternalMetrics,
} from '@/types'
import { clamp } from '@/utils/clamp'

const DEFAULT_CHECK_INTERVAL = 1000
const DEFAULT_BASE_TEMPERATURE = 20
const DEFAULT_MAX_TEMPERATURE = 100

const THERMAL_THRESHOLDS = {
  cool: 40,
  warm: 60,
  hot: 80,
  critical: 95,
}

export function useThermalMonitor(config?: ThermalConfig) {
  const checkInterval = config?.checkInterval ?? DEFAULT_CHECK_INTERVAL
  const simulateHeat = config?.simulateHeat ?? true
  const baseTemperature = config?.baseTemperature ?? DEFAULT_BASE_TEMPERATURE
  const maxTemperature = config?.maxTemperature ?? DEFAULT_MAX_TEMPERATURE

  const [thermalState, setThermalState] = useState<ThermalState>({
    temperature: baseTemperature,
    level: 'cool',
    batteryLevel: 100,
    batteryDrain: 0,
    timestamp: Date.now(),
  })

  const listenersRef = useRef<Set<ThermalListener>>(new Set())
  const temperatureRef = useRef<number>(baseTemperature)
  const batteryRef = useRef<number>(100)
  const lastSampleRef = useRef<number>(Date.now())
  const previousLevelRef = useRef<ThermalLevel>('cool')
  const throttleStartRef = useRef<number | null>(null)
  const heatTrendRef = useRef<'rising' | 'falling'>('rising')
  const isMountedRef = useRef<boolean>(true)

  const metricsRef = useRef<InternalMetrics>({
    avgTemperature: baseTemperature,
    peakTemperature: baseTemperature,
    throttleCount: 0,
    totalTimeThrottled: 0,
    recoveryTime: undefined,
    lastThrottleLevel: undefined,
    temperatureSum: baseTemperature,
    sampleCount: 1,
  })

  const calculateThermalLevel = useCallback((temp: number): ThermalLevel => {
    if (temp >= THERMAL_THRESHOLDS.critical) return 'critical'
    if (temp >= THERMAL_THRESHOLDS.hot) return 'hot'
    if (temp >= THERMAL_THRESHOLDS.warm) return 'warm'
    return 'cool'
  }, [])

  const computeBatteryDrain = useCallback(
    (temp: number): number => {
      const normalized = clamp(
        (temp - baseTemperature) /
          Math.max(1, maxTemperature - baseTemperature),
        0,
        1
      )
      const drainPerSecond = 0.05 + normalized * 1.35
      return Number(Math.min(1.5, drainPerSecond).toFixed(3))
    },
    [baseTemperature, maxTemperature]
  )

  const simulateTemperature = useCallback((): number => {
    const range = maxTemperature - baseTemperature
    let next = temperatureRef.current
    const randomDrift = (Math.random() - 0.5) * 3
    next += randomDrift

    if (heatTrendRef.current === 'rising') {
      next += Math.random() * 2
      if (next >= baseTemperature + range * 0.75) {
        heatTrendRef.current = 'falling'
      }
    } else {
      next -= Math.random() * 2.5
      if (next <= baseTemperature + range * 0.25) {
        heatTrendRef.current = 'rising'
      }
    }

    if (Math.random() > 0.92) {
      next += Math.random() * 8
    }

    next = clamp(next, baseTemperature, maxTemperature)
    temperatureRef.current = next
    return next
  }, [baseTemperature, maxTemperature])

  const evaluateTemperature = useCallback(
    (targetTemperature: number, _reason: EvaluationReason) => {
      const now = Date.now()
      const clampedTemperature = clamp(
        targetTemperature,
        baseTemperature,
        maxTemperature
      )
      temperatureRef.current = clampedTemperature

      const level = calculateThermalLevel(clampedTemperature)

      const elapsedSeconds = Math.max(0, (now - lastSampleRef.current) / 1000)
      lastSampleRef.current = now

      const batteryDrain = computeBatteryDrain(clampedTemperature)
      if (elapsedSeconds > 0) {
        const consumed = batteryDrain * elapsedSeconds
        batteryRef.current = clamp(batteryRef.current - consumed, 0, 100)
      }
      const batteryLevel = Number(batteryRef.current.toFixed(2))

      const metrics = metricsRef.current
      metrics.sampleCount += 1
      metrics.temperatureSum += clampedTemperature
      metrics.avgTemperature = metrics.temperatureSum / metrics.sampleCount
      metrics.peakTemperature = Math.max(
        metrics.peakTemperature,
        clampedTemperature
      )

      if (level !== 'cool' && previousLevelRef.current === 'cool') {
        metrics.throttleCount += 1
        metrics.lastThrottleLevel = level
        throttleStartRef.current = now
      }

      if (level === 'cool' && throttleStartRef.current !== null) {
        const duration = now - throttleStartRef.current
        metrics.totalTimeThrottled += duration
        metrics.recoveryTime = duration
        throttleStartRef.current = null
      }

      previousLevelRef.current = level

      if (!isMountedRef.current) {
        return
      }

      const nextState: ThermalState = {
        temperature: clampedTemperature,
        level,
        batteryLevel,
        batteryDrain,
        timestamp: now,
      }

      setThermalState(nextState)
      listenersRef.current.forEach((listener) => listener(nextState))
    },
    [
      baseTemperature,
      maxTemperature,
      calculateThermalLevel,
      computeBatteryDrain,
    ]
  )

  useEffect(() => {
    isMountedRef.current = true
    evaluateTemperature(temperatureRef.current, 'manual')

    const intervalId = window.setInterval(() => {
      if (!isMountedRef.current) {
        return
      }
      const nextTemperature = simulateHeat
        ? simulateTemperature()
        : temperatureRef.current
      evaluateTemperature(nextTemperature, 'timer')
    }, checkInterval)

    return () => {
      isMountedRef.current = false
      window.clearInterval(intervalId)
    }
  }, [checkInterval, simulateHeat, simulateTemperature, evaluateTemperature])

  const subscribe = useCallback((listener: ThermalListener): (() => void) => {
    listenersRef.current.add(listener)
    return () => listenersRef.current.delete(listener)
  }, [])

  const setTemperature = useCallback(
    (temp: number): void => {
      evaluateTemperature(temp, 'manual')
    },
    [evaluateTemperature]
  )

  const forceHeatBurst = useCallback(
    (intensity: number = 0.8) => {
      const delta = (maxTemperature - baseTemperature) * clamp(intensity, 0, 1)
      const burstTarget = temperatureRef.current + delta
      evaluateTemperature(burstTarget, 'burst')
    },
    [baseTemperature, maxTemperature, evaluateTemperature]
  )

  const getMetrics = useCallback((): ThermalMetrics => {
    const metrics = metricsRef.current
    return {
      avgTemperature: Number(metrics.avgTemperature.toFixed(2)),
      peakTemperature: Number(metrics.peakTemperature.toFixed(2)),
      throttleCount: metrics.throttleCount,
      totalTimeThrottled: metrics.totalTimeThrottled,
      recoveryTime: metrics.recoveryTime,
      lastThrottleLevel: metrics.lastThrottleLevel,
    }
  }, [])

  const resetMetrics = useCallback(() => {
    metricsRef.current = {
      avgTemperature: baseTemperature,
      peakTemperature: baseTemperature,
      throttleCount: 0,
      totalTimeThrottled: 0,
      recoveryTime: undefined,
      lastThrottleLevel: undefined,
      temperatureSum: baseTemperature,
      sampleCount: 1,
    }
  }, [baseTemperature])

  const isCritical = useCallback((): boolean => {
    return thermalState.level === 'critical'
  }, [thermalState.level])

  const isThrottled = useCallback((): boolean => {
    return thermalState.level !== 'cool'
  }, [thermalState.level])

  return useMemo(
    () => ({
      thermalState,
      subscribe,
      setTemperature,
      getMetrics,
      resetMetrics,
      forceHeatBurst,
      isCritical,
      isThrottled,
    }),
    [
      thermalState,
      subscribe,
      setTemperature,
      getMetrics,
      resetMetrics,
      forceHeatBurst,
      isCritical,
      isThrottled,
    ]
  )
}
