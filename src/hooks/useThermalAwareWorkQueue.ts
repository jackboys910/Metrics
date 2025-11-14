import { useCallback, useRef, useState, useMemo, useEffect } from 'react'
import { WorkItem, WorkQueue, ThermalLevel, PriorityBucket } from '@/types'

interface QueueConfig {
  maxConcurrent?: number
  maxQueueSize?: number
}

interface WorkQueueMetrics {
  totalQueued: number
  totalCompleted: number
  totalSkipped: number
  averageWaitTime: number
}

interface InternalWorkQueueMetrics extends WorkQueueMetrics {
  totalWaitTime: number
}

const createEmptyBuckets = (): PriorityBucket => ({
  high: [],
  normal: [],
  low: [],
})

const flattenBuckets = (buckets: PriorityBucket): WorkItem[] => [
  ...buckets.high,
  ...buckets.normal,
  ...buckets.low,
]

const bucketSize = (buckets: PriorityBucket): number =>
  buckets.high.length + buckets.normal.length + buckets.low.length

const PRIORITY_ALLOW_LIST: Record<ThermalLevel, WorkItem['priority'][]> = {
  cool: ['high', 'normal', 'low'],
  warm: ['high', 'normal'],
  hot: ['high'],
  critical: [],
}

const takeNextItems = (
  buckets: PriorityBucket,
  priorities: WorkItem['priority'][],
  limit: number
): WorkItem[] => {
  if (limit <= 0) {
    return []
  }

  const picked: WorkItem[] = []

  for (const priority of priorities) {
    const bucket = buckets[priority]
    while (bucket.length > 0 && picked.length < limit) {
      picked.push(bucket.shift()!)
    }
    if (picked.length === limit) {
      break
    }
  }

  return picked
}

export function useThermalAwareWorkQueue(config?: QueueConfig) {
  const maxConcurrent = Math.max(1, config?.maxConcurrent ?? 2)
  const maxQueueSize = config?.maxQueueSize ?? 100

  const [queueState, setQueueState] = useState<WorkQueue>(() => ({
    items: [],
    activeCount: 0,
    maxConcurrent,
  }))

  const bucketsRef = useRef<PriorityBucket>(createEmptyBuckets())
  const queueRef = useRef<WorkQueue>(queueState)
  const currentLevelRef = useRef<ThermalLevel>('cool')
  const isMountedRef = useRef<boolean>(true)
  const scheduleNextRef = useRef<() => void>(() => undefined)
  const lastEnqueueResultRef = useRef<boolean>(true)
  const metricsRef = useRef<InternalWorkQueueMetrics>({
    totalQueued: 0,
    totalCompleted: 0,
    totalSkipped: 0,
    averageWaitTime: 0,
    totalWaitTime: 0,
  })

  const commitQueueState = useCallback(
    (mutator: (previous: WorkQueue) => WorkQueue) => {
      if (!isMountedRef.current) {
        return
      }
      setQueueState((previous) => {
        const next = mutator(previous)
        queueRef.current = next
        return next
      })
    },
    []
  )

  useEffect(
    () => () => {
      isMountedRef.current = false
    },
    []
  )

  const enqueue = useCallback(
    (items: WorkItem[]): void => {
      if (items.length === 0) {
        lastEnqueueResultRef.current = true
        return
      }

      const buckets = bucketsRef.current
      const pendingCount = bucketSize(buckets)
      const available = Math.max(0, maxQueueSize - pendingCount)

      if (available <= 0) {
        lastEnqueueResultRef.current = false
        return
      }

      const acceptedItems = items.slice(0, available)
      acceptedItems.forEach((item) => {
        buckets[item.priority].push(item)
      })

      metricsRef.current.totalQueued += acceptedItems.length

      if (acceptedItems.length) {
        commitQueueState((prev) => ({
          items: flattenBuckets(buckets),
          activeCount: prev.activeCount,
          maxConcurrent,
        }))
      }
    },
    [commitQueueState, maxConcurrent, maxQueueSize]
  )

  const runWorkItem = useCallback(
    (item: WorkItem) => {
      Promise.resolve()
        .then(() => item.execute())
        .then(() => {
          metricsRef.current.totalCompleted += 1
        })
        .catch((error) => {
          console.error(`Failed to execute work item ${item.id}:`, error)
        })
        .finally(() => {
          if (!isMountedRef.current) {
            return
          }

          commitQueueState((prev) => ({
            items: flattenBuckets(bucketsRef.current),
            activeCount: Math.max(0, prev.activeCount - 1),
            maxConcurrent,
          }))

          const completed = metricsRef.current.totalCompleted
          metricsRef.current.averageWaitTime =
            completed > 0 ? metricsRef.current.totalWaitTime / completed : 0

          scheduleNextRef.current()
        })
    },
    [commitQueueState, maxConcurrent]
  )

  const scheduleNext = useCallback(() => {
    if (!isMountedRef.current) {
      return
    }

    const availableSlots = Math.max(
      0,
      maxConcurrent - queueRef.current.activeCount
    )
    if (availableSlots === 0) {
      return
    }

    const buckets = bucketsRef.current
    const allowedPriorities = PRIORITY_ALLOW_LIST[currentLevelRef.current]
    const itemsToStart = takeNextItems(
      buckets,
      allowedPriorities,
      availableSlots
    )

    if (itemsToStart.length === 0) {
      return
    }

    const now = Date.now()
    itemsToStart.forEach((item) => {
      metricsRef.current.totalWaitTime += Math.max(0, now - item.createdAt)
    })

    commitQueueState((previous) => ({
      items: flattenBuckets(buckets),
      activeCount: previous.activeCount + itemsToStart.length,
      maxConcurrent,
    }))

    itemsToStart.forEach(runWorkItem)
  }, [commitQueueState, maxConcurrent, runWorkItem])

  useEffect(() => {
    scheduleNextRef.current = scheduleNext
  }, [scheduleNext])

  const processQueue = useCallback(
    (level: ThermalLevel = 'cool') => {
      currentLevelRef.current = level

      if (level === 'critical') {
        return
      }

      const availableSlots = Math.max(
        0,
        maxConcurrent - queueRef.current.activeCount
      )
      if (availableSlots === 0) {
        return
      }

      const buckets = bucketsRef.current
      const allowedPriorities = PRIORITY_ALLOW_LIST[level]
      const itemsToStart = takeNextItems(
        buckets,
        allowedPriorities,
        availableSlots
      )

      if (itemsToStart.length === 0) {
        return
      }

      const now = Date.now()
      itemsToStart.forEach((item) => {
        metricsRef.current.totalWaitTime += Math.max(0, now - item.createdAt)
      })

      commitQueueState((previous) => ({
        items: flattenBuckets(buckets),
        activeCount: previous.activeCount + itemsToStart.length,
        maxConcurrent,
      }))

      itemsToStart.forEach(runWorkItem)
    },
    [commitQueueState, maxConcurrent, runWorkItem]
  )

  const skipLowPriorityTasks = useCallback((): number => {
    const lowBucket = bucketsRef.current.low
    if (lowBucket.length === 0) {
      return 0
    }

    const skipped = lowBucket.length
    bucketsRef.current.low = []
    metricsRef.current.totalSkipped += skipped

    commitQueueState((previous) => ({
      items: flattenBuckets(bucketsRef.current),
      activeCount: previous.activeCount,
      maxConcurrent,
    }))

    return skipped
  }, [commitQueueState, maxConcurrent])

  const clear = useCallback((): number => {
    const pending = bucketSize(bucketsRef.current)
    const active = queueRef.current.activeCount

    bucketsRef.current = createEmptyBuckets()

    commitQueueState(() => ({
      items: [],
      activeCount: 0,
      maxConcurrent,
    }))

    return pending + active
  }, [commitQueueState, maxConcurrent])

  const getMetrics = useCallback((): WorkQueueMetrics => {
    const { totalQueued, totalCompleted, totalSkipped, averageWaitTime } =
      metricsRef.current
    return {
      totalQueued,
      totalCompleted,
      totalSkipped,
      averageWaitTime: Number(averageWaitTime.toFixed(2)),
    }
  }, [])

  const getPendingCount = useCallback((): number => {
    return queueRef.current.items.length
  }, [])

  const getSize = useCallback((): number => {
    return queueRef.current.items.length + queueRef.current.activeCount
  }, [])

  const getLastEnqueueResult = useCallback(
    () => lastEnqueueResultRef.current,
    []
  )

  return useMemo(
    () => ({
      queue: queueState,
      enqueue,
      processQueue,
      skipLowPriorityTasks,
      clear,
      getMetrics,
      getPendingCount,
      getSize,
      getLastEnqueueResult,
    }),
    [
      queueState,
      enqueue,
      processQueue,
      skipLowPriorityTasks,
      clear,
      getMetrics,
      getPendingCount,
      getSize,
    ]
  )
}
