# Thermal-Aware Performance Management Assessment

## Challenge

Build a **thermal-aware performance management system** with three core capabilities:

1. **Monitor thermal state** - Track device temperature, classify into thermal levels, detect battery drain
2. **Adapt performance** - Apply graduated throttling strategies based on thermal conditions
3. **Manage work intelligently** - Queue and process tasks respecting priority and thermal constraints

## Requirements

Implement three interconnected React hooks:
- `useThermalMonitor` - Real-time temperature and battery monitoring
- `usePerformanceThrottling` - Strategy-based performance adaptation
- `useThermalAwareWorkQueue` - Priority-based task queue management

## Architecture

### Thermal Levels

| Level | Temperature | Impact | Action |
|-------|------------|--------|--------|
| **cool** | < 40°C | Normal | No throttling |
| **warm** | 40-60°C | Slight stress | Reduce animations, logging |
| **hot** | 60-80°C | Significant stress | Disable bg tasks, reduce video quality |
| **critical** | 80°C+ | Extreme | Disable sync, only high-priority work |

### Throttling Strategies

Graduated performance reduction based on thermal level:

```
Cool     → All systems normal
Warm     → AnimationThrottle + LoggingThrottle
Hot      → Animation + Background + Video + Logging
Critical → Animation + Background + Video + Sync + Logging
```

### Performance Context

```typescript
{
  animationFrameRate: number;           // 15-60 FPS
  backgroundTasksEnabled: boolean;      // Enabled/disabled per level
  videoProcessingQuality: 'high' | 'medium' | 'low';
  backgroundSyncEnabled: boolean;       // Enabled/disabled per level
  logDetailLevel: 'verbose' | 'normal' | 'minimal';
}
```

### Work Queue Priority

| Priority | Cool | Warm | Hot | Critical |
|----------|------|------|-----|----------|
| High | Yes | Yes | Yes | Yes |
| Normal | Yes | Yes | No | No |
| Low | Yes | No | No | No |

## Test Coverage

80+ test cases define requirements:

**useThermalMonitor** (20+ tests)
- Temperature classification at thermal thresholds
- Battery drain rate calculation
- Thermal level transitions
- Metrics tracking
- Listener notifications and subscriptions
- Heat simulation
- Edge cases and boundary conditions

**usePerformanceThrottling** (20+ tests)
- Strategy application for each thermal level
- Performance score calculation (0-100)
- Task type throttling decisions
- Throttle factor generation (0.0-1.0)
- Progressive recovery sequences
- Context reset and reversion

**useThermalAwareWorkQueue** (30+ tests)
- Enqueue and dequeue operations
- Priority ordering (high/normal/low)
- Thermal-aware filtering
- Concurrency limits
- Error handling
- Metrics collection
- Large queue scenarios

**Integration** (10+ tests)
- Multi-hook coordination
- Thermal state transitions
- Queue processing under load

## API Reference

**useThermalMonitor(config?)**

Returns: `{ thermalState, subscribe, setTemperature, forceHeatBurst, isCritical, isThrottled, getMetrics, resetMetrics }`

Configuration: `{ simulateHeat?: boolean, checkInterval?: number, baseTemperature?: number, maxTemperature?: number }`

**usePerformanceThrottling()**

Returns: `{ applyThrottling(level), getContext(), getPerformanceScore(), getThrottleFactor(), shouldThrottleTask(type), resetContext() }`

**useThermalAwareWorkQueue(config?)**

Returns: `{ enqueue(items), processQueue(level), skipLowPriorityTasks(), clear(), getMetrics(), getPendingCount() }`

Configuration: `{ maxConcurrent?: number, maxQueueSize?: number }`

## Success Criteria

**Functionality**
- All 80+ tests pass
- Edge cases handled (rapid temperature swings, queue overflow)
- Metrics accurate and complete

**Code Quality**
- Well-structured and readable code
- Proper error handling
- TypeScript strict mode compliance

**Performance**
- O(1) core operations
- No memory leaks
- Efficient queue operations

**Architecture**
- Strategy pattern correctly implemented
- Clear separation of concerns
- Extensible design

## Deliverables

1. Implementation of three hooks in `src/hooks/`
2. All 80+ tests passing
3. Brief technical documentation explaining design decisions

**Expected Duration**: 120-180 minutes
