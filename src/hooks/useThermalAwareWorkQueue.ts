import { useCallback, useRef, useState, useMemo } from 'react';
import { WorkItem, WorkQueue, ThermalLevel } from '@/types';

interface QueueConfig {
  maxConcurrent?: number;
  maxQueueSize?: number;
}

interface WorkQueueMetrics {
  totalQueued: number;
  totalCompleted: number;
  totalSkipped: number;
  averageWaitTime: number;
}

export function useThermalAwareWorkQueue(config?: QueueConfig) {
  const maxConcurrent = config?.maxConcurrent ?? 2;
  const maxQueueSize = config?.maxQueueSize ?? 50;

  const [queue, setQueue] = useState<WorkQueue>({
    items: [],
    activeCount: 0,
    maxConcurrent,
  });

  const metricsRef = useRef<WorkQueueMetrics>({
    totalQueued: 0,
    totalCompleted: 0,
    totalSkipped: 0,
    averageWaitTime: 0,
  });

  const currentLevelRef = useRef<ThermalLevel>('cool');

  const enqueue = useCallback(
    (items: WorkItem[]): boolean => {
      const newItems = items.filter(
        (item) =>
          queue.items.length + items.length <= maxQueueSize
      );

      if (newItems.length === 0) {
        return false;
      }

      setQueue((prev) => ({
        ...prev,
        items: [
          ...prev.items,
          ...newItems.sort((a, b) => {
            const priorityOrder = { high: 0, normal: 1, low: 2 };
            return priorityOrder[a.priority] - priorityOrder[b.priority];
          }),
        ],
      }));

      metricsRef.current.totalQueued += newItems.length;
      return true;
    },
    [queue.items.length, maxQueueSize]
  );

  const shouldProcessItem = useCallback(
    (item: WorkItem, thermalLevel: ThermalLevel): boolean => {
      if (thermalLevel === 'cool') {
        return true;
      }

      if (thermalLevel === 'warm') {
        return item.priority !== 'low' && item.type !== 'cpu-intensive';
      }

      if (thermalLevel === 'hot') {
        return item.priority === 'high';
      }

      if (thermalLevel === 'critical') {
        return false;
      }

      return false;
    },
    []
  );

  const processQueue = useCallback(
    async (thermalLevel: ThermalLevel = 'cool'): Promise<void> => {
      currentLevelRef.current = thermalLevel;

      if (queue.activeCount >= queue.maxConcurrent) {
        return;
      }

      const processableItems = queue.items.filter((item) =>
        shouldProcessItem(item, thermalLevel)
      );

      const itemsToProcess = processableItems.slice(
        0,
        queue.maxConcurrent - queue.activeCount
      );

      if (itemsToProcess.length === 0) {
        return;
      }

      setQueue((prev) => ({
        ...prev,
        activeCount: prev.activeCount + itemsToProcess.length,
      }));

      try {
        await Promise.all(
          itemsToProcess.map(async (item) => {
            try {
              const waitTime = Date.now() - item.createdAt;
              metricsRef.current.averageWaitTime =
                (metricsRef.current.averageWaitTime *
                  metricsRef.current.totalCompleted +
                  waitTime) /
                (metricsRef.current.totalCompleted + 1);

              await item.execute();
              metricsRef.current.totalCompleted += 1;
            } catch (error) {
              console.error(`Failed to execute work item ${item.id}:`, error);
            } finally {
              setQueue((prev) => ({
                ...prev,
                items: prev.items.filter((i) => i.id !== item.id),
                activeCount: Math.max(0, prev.activeCount - 1),
              }));
            }
          })
        );
      } catch (error) {
        console.error('Error processing work queue:', error);
        setQueue((prev) => ({
          ...prev,
          activeCount: Math.max(0, prev.activeCount - itemsToProcess.length),
        }));
      }
    },
    [queue.activeCount, queue.maxConcurrent, queue.items, shouldProcessItem]
  );

  const skipLowPriorityTasks = useCallback((): number => {
    let skipped = 0;
    setQueue((prev) => {
      const filtered = prev.items.filter((item) => {
        if (
          item.priority === 'low' &&
          currentLevelRef.current !== 'cool'
        ) {
          skipped += 1;
          metricsRef.current.totalSkipped += 1;
          return false;
        }
        return true;
      });
      return { ...prev, items: filtered };
    });
    return skipped;
  }, []);

  const clear = useCallback((): number => {
    const count = queue.items.length;
    setQueue((prev) => ({
      ...prev,
      items: [],
      activeCount: 0,
    }));
    return count;
  }, [queue.items.length]);

  const getMetrics = useCallback((): WorkQueueMetrics => {
    return { ...metricsRef.current };
  }, []);

  const getPendingCount = useCallback((): number => {
    return queue.items.length;
  }, [queue.items.length]);

  const getSize = useCallback((): number => {
    return queue.items.length + queue.activeCount;
  }, [queue.items.length, queue.activeCount]);

  return useMemo(
    () => ({
      queue,
      enqueue,
      processQueue,
      skipLowPriorityTasks,
      clear,
      getMetrics,
      getPendingCount,
      getSize,
    }),
    [
      queue,
      enqueue,
      processQueue,
      skipLowPriorityTasks,
      clear,
      getMetrics,
      getPendingCount,
      getSize,
    ]
  );
}
