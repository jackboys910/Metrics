import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  ThermalState,
  ThermalLevel,
  ThermalConfig,
  ThermalMetrics,
  ThermalListener,
} from '@/types';

const DEFAULT_CHECK_INTERVAL = 1000;
const DEFAULT_BASE_TEMPERATURE = 20;
const DEFAULT_MAX_TEMPERATURE = 100;

const THERMAL_THRESHOLDS = {
  cool: 40,
  warm: 60,
  hot: 80,
  critical: 95,
};

export function useThermalMonitor(config?: ThermalConfig) {
  const checkInterval = config?.checkInterval ?? DEFAULT_CHECK_INTERVAL;
  const simulateHeat = config?.simulateHeat ?? true;
  const baseTemperature = config?.baseTemperature ?? DEFAULT_BASE_TEMPERATURE;
  const maxTemperature = config?.maxTemperature ?? DEFAULT_MAX_TEMPERATURE;

  const [thermalState, setThermalState] = useState<ThermalState>({
    temperature: baseTemperature,
    level: 'cool',
    batteryLevel: 100,
    batteryDrain: 0,
    timestamp: Date.now(),
  });

  const listenersRef = useRef<Set<ThermalListener>>(new Set());
  const metricsRef = useRef<ThermalMetrics>({
    avgTemperature: baseTemperature,
    peakTemperature: baseTemperature,
    throttleCount: 0,
    totalTimeThrottled: 0,
  });

  const temperatureRef = useRef(baseTemperature);
  const throttleStartRef = useRef<number | null>(null);
  const previousLevelRef = useRef<ThermalLevel>('cool');

  const calculateThermalLevel = useCallback((temp: number): ThermalLevel => {
    if (temp >= THERMAL_THRESHOLDS.critical) return 'critical';
    if (temp >= THERMAL_THRESHOLDS.hot) return 'hot';
    if (temp >= THERMAL_THRESHOLDS.warm) return 'warm';
    return 'cool';
  }, []);

  const simulateTemperatureChange = useCallback((): number => {
    let currentTemp = temperatureRef.current;

    const randomVariation = (Math.random() - 0.5) * 4;
    currentTemp += randomVariation;

    const heavyWorkload = Math.random() > 0.7;
    if (heavyWorkload) {
      currentTemp += Math.random() * 8;
    }

    const coolingEffect = Math.random() > 0.8;
    if (coolingEffect) {
      currentTemp -= Math.random() * 5;
    }

    currentTemp = Math.max(baseTemperature, Math.min(maxTemperature, currentTemp));
    temperatureRef.current = currentTemp;

    return currentTemp;
  }, [baseTemperature, maxTemperature]);

  const updateMetrics = useCallback((level: ThermalLevel) => {
    const metrics = metricsRef.current;
    const temp = temperatureRef.current;

    metrics.avgTemperature =
      (metrics.avgTemperature * 0.9 + temp * 0.1);
    metrics.peakTemperature = Math.max(metrics.peakTemperature, temp);

    if (level !== 'cool' && previousLevelRef.current === 'cool') {
      metrics.throttleCount += 1;
      throttleStartRef.current = Date.now();
      metrics.lastThrottleLevel = level;
    }

    if (level === 'cool' && throttleStartRef.current !== null) {
      const throttleDuration = Date.now() - throttleStartRef.current;
      metrics.totalTimeThrottled += throttleDuration;
      metrics.recoveryTime = throttleDuration;
      throttleStartRef.current = null;
    }
  }, []);

  const monitorThermal = useCallback(() => {
    let newTemp = temperatureRef.current;

    if (simulateHeat) {
      newTemp = simulateTemperatureChange();
    }

    const level = calculateThermalLevel(newTemp);
    const batteryDrain = Math.max(0, (newTemp - baseTemperature) / maxTemperature) * 1.5;
    const batteryLevel = Math.max(0, 100 - (Date.now() / (1000 * 60)) * batteryDrain);

    updateMetrics(level);

    const newState: ThermalState = {
      temperature: newTemp,
      level,
      batteryLevel,
      batteryDrain,
      timestamp: Date.now(),
    };

    setThermalState(newState);

    listenersRef.current.forEach((listener) => listener(newState));

    previousLevelRef.current = level;
  }, [
    simulateHeat,
    simulateTemperatureChange,
    calculateThermalLevel,
    baseTemperature,
    maxTemperature,
    updateMetrics,
  ]);

  useEffect(() => {
    const interval = setInterval(monitorThermal, checkInterval);
    return () => clearInterval(interval);
  }, [monitorThermal, checkInterval]);

  const subscribe = useCallback((listener: ThermalListener): (() => void) => {
    listenersRef.current.add(listener);
    return () => listenersRef.current.delete(listener);
  }, []);

  const setTemperature = useCallback((temp: number): void => {
    temperatureRef.current = Math.max(
      baseTemperature,
      Math.min(maxTemperature, temp)
    );
  }, [baseTemperature, maxTemperature]);

  const getMetrics = useCallback((): ThermalMetrics => {
    return { ...metricsRef.current };
  }, []);

  const resetMetrics = useCallback((): void => {
    metricsRef.current = {
      avgTemperature: baseTemperature,
      peakTemperature: baseTemperature,
      throttleCount: 0,
      totalTimeThrottled: 0,
    };
  }, [baseTemperature]);

  const forceHeatBurst = useCallback((intensity: number = 0.8): void => {
    const burst = maxTemperature * intensity;
    setTemperature(temperatureRef.current + burst);
  }, [maxTemperature, setTemperature]);

  const isCritical = useCallback((): boolean => {
    return thermalState.level === 'critical';
  }, [thermalState.level]);

  const isThrottled = useCallback((): boolean => {
    return thermalState.level !== 'cool';
  }, [thermalState.level]);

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
  );
}
