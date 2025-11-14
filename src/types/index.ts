export type ThermalLevel = 'cool' | 'warm' | 'hot' | 'critical'

export type EvaluationReason = 'manual' | 'timer' | 'burst'

export type PriorityBucket = Record<WorkItem['priority'], WorkItem[]>

export interface ThermalState {
  temperature: number
  level: ThermalLevel
  batteryLevel: number
  batteryDrain: number
  timestamp: number
}

export interface ThrottleConfig {
  threshold: number
  level: ThermalLevel
}

export interface ThrottlingStrategy {
  name: string
  apply(context: PerformanceContext): void
  revert(context: PerformanceContext): void
}

export interface PerformanceContext {
  animationFrameRate: number
  backgroundTasksEnabled: boolean
  videoProcessingQuality: 'high' | 'medium' | 'low'
  backgroundSyncEnabled: boolean
  logDetailLevel: 'verbose' | 'normal' | 'minimal'
}

export interface WorkItem {
  id: string
  priority: 'high' | 'normal' | 'low'
  type: 'cpu-intensive' | 'io' | 'ui' | 'background'
  execute: () => Promise<void>
  createdAt: number
}

export interface WorkQueue {
  items: WorkItem[]
  activeCount: number
  maxConcurrent: number
}

export interface ThermalConfig {
  checkInterval?: number
  simulateHeat?: boolean
  baseTemperature?: number
  maxTemperature?: number
}

export interface ThermalMetrics {
  avgTemperature: number
  peakTemperature: number
  throttleCount: number
  totalTimeThrottled: number
  recoveryTime?: number
  lastThrottleLevel?: ThermalLevel
}

export interface InternalMetrics extends ThermalMetrics {
  temperatureSum: number
  sampleCount: number
}

export type ThermalListener = (state: ThermalState) => void
