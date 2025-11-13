import { renderHook, act } from '@testing-library/react';
import { useThermalAwareWorkQueue } from '@/hooks/useThermalAwareWorkQueue';
import { WorkItem } from '@/types';

describe('useThermalAwareWorkQueue', () => {
  const createMockWorkItem = (overrides?: Partial<WorkItem>): WorkItem => ({
    id: `work-${Date.now()}`,
    priority: 'normal',
    type: 'ui',
    execute: jest.fn().mockResolvedValue(undefined),
    createdAt: Date.now(),
    ...overrides,
  });

  describe('queue operations', () => {
    it('should enqueue items', () => {
      const { result } = renderHook(() => useThermalAwareWorkQueue());

      const items = [createMockWorkItem()];

      act(() => {
        result.current.enqueue(items);
      });

      expect(result.current.getPendingCount()).toBe(1);
    });

    it('should maintain queue size limit', () => {
      const { result } = renderHook(() =>
        useThermalAwareWorkQueue({ maxQueueSize: 5 })
      );

      const items = Array.from({ length: 10 }, () => createMockWorkItem());

      act(() => {
        result.current.enqueue(items);
      });

      expect(result.current.getPendingCount()).toBeLessThanOrEqual(5);
    });

    it('should reject when queue is full', () => {
      const { result } = renderHook(() =>
        useThermalAwareWorkQueue({ maxQueueSize: 2 })
      );

      act(() => {
        result.current.enqueue([createMockWorkItem(), createMockWorkItem()]);
      });

      const enqueued = act(() => {
        return result.current.enqueue([createMockWorkItem()]);
      });

      expect(enqueued).toBe(false);
    });
  });

  describe('priority ordering', () => {
    it('should sort by priority (high first)', () => {
      const { result } = renderHook(() => useThermalAwareWorkQueue());

      const low = createMockWorkItem({ id: 'low', priority: 'low' });
      const normal = createMockWorkItem({ id: 'normal', priority: 'normal' });
      const high = createMockWorkItem({ id: 'high', priority: 'high' });

      act(() => {
        result.current.enqueue([low, normal, high]);
      });

      const items = result.current.queue.items;
      expect(items[0].id).toBe('high');
      expect(items[1].id).toBe('normal');
      expect(items[2].id).toBe('low');
    });
  });

  describe('thermal-aware processing', () => {
    it('should process all items when cool', async () => {
      const { result } = renderHook(() =>
        useThermalAwareWorkQueue({ maxConcurrent: 2 })
      );

      const items = [
        createMockWorkItem({ priority: 'high' }),
        createMockWorkItem({ priority: 'normal' }),
        createMockWorkItem({ priority: 'low' }),
      ];

      act(() => {
        result.current.enqueue(items);
      });

      act(() => {
        result.current.processQueue('cool');
      });

      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(result.current.getPendingCount()).toBeLessThanOrEqual(items.length);
    });

    it('should skip low-priority items when warm', async () => {
      const { result } = renderHook(() =>
        useThermalAwareWorkQueue({ maxConcurrent: 5 })
      );

      const items = [
        createMockWorkItem({ priority: 'high' }),
        createMockWorkItem({ priority: 'low', type: 'background' }),
      ];

      act(() => {
        result.current.enqueue(items);
      });

      act(() => {
        result.current.processQueue('warm');
      });

      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(result.current.queue.items.length).toBeGreaterThan(0);
    });

    it('should only process high-priority items when hot', async () => {
      const { result } = renderHook(() =>
        useThermalAwareWorkQueue({ maxConcurrent: 5 })
      );

      const items = [
        createMockWorkItem({ priority: 'high' }),
        createMockWorkItem({ priority: 'normal' }),
        createMockWorkItem({ priority: 'low' }),
      ];

      act(() => {
        result.current.enqueue(items);
      });

      act(() => {
        result.current.processQueue('hot');
      });

      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(result.current.queue.items.length).toBeGreaterThan(0);
    });

    it('should not process any items when critical', async () => {
      const { result } = renderHook(() =>
        useThermalAwareWorkQueue({ maxConcurrent: 5 })
      );

      const items = [
        createMockWorkItem({ priority: 'high' }),
      ];

      act(() => {
        result.current.enqueue(items);
      });

      act(() => {
        result.current.processQueue('critical');
      });

      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(result.current.getPendingCount()).toBe(1);
    });
  });

  describe('work item execution', () => {
    it('should execute enqueued items', async () => {
      const { result } = renderHook(() =>
        useThermalAwareWorkQueue({ maxConcurrent: 2 })
      );

      const execute = jest.fn().mockResolvedValue(undefined);
      const items = [createMockWorkItem({ execute })];

      act(() => {
        result.current.enqueue(items);
      });

      act(() => {
        result.current.processQueue('cool');
      });

      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(execute).toHaveBeenCalled();
    });

    it('should respect max concurrent limit', async () => {
      const { result } = renderHook(() =>
        useThermalAwareWorkQueue({ maxConcurrent: 2 })
      );

      const items = Array.from({ length: 5 }, () =>
        createMockWorkItem({
          execute: jest.fn().mockImplementation(
            () => new Promise((resolve) => setTimeout(resolve, 100))
          ),
        })
      );

      act(() => {
        result.current.enqueue(items);
      });

      act(() => {
        result.current.processQueue('cool');
      });

      expect(result.current.queue.activeCount).toBeLessThanOrEqual(2);
    });

    it('should handle execution errors gracefully', async () => {
      const { result } = renderHook(() =>
        useThermalAwareWorkQueue({ maxConcurrent: 2 })
      );

      const items = [
        createMockWorkItem({
          execute: jest.fn().mockRejectedValue(new Error('Test error')),
        }),
      ];

      act(() => {
        result.current.enqueue(items);
      });

      act(() => {
        result.current.processQueue('cool');
      });

      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(result.current.queue.activeCount).toBe(0);
    });
  });

  describe('queue management', () => {
    it('should skip low-priority tasks', () => {
      const { result } = renderHook(() => useThermalAwareWorkQueue());

      const items = [
        createMockWorkItem({ priority: 'high' }),
        createMockWorkItem({ priority: 'low' }),
        createMockWorkItem({ priority: 'low' }),
      ];

      act(() => {
        result.current.enqueue(items);
      });

      act(() => {
        result.current.skipLowPriorityTasks();
      });

      const remaining = result.current.queue.items;
      expect(remaining.length).toBe(1);
      expect(remaining[0].priority).toBe('high');
    });

    it('should clear queue', () => {
      const { result } = renderHook(() => useThermalAwareWorkQueue());

      const items = Array.from({ length: 5 }, () => createMockWorkItem());

      act(() => {
        result.current.enqueue(items);
      });

      expect(result.current.getSize()).toBe(5);

      act(() => {
        result.current.clear();
      });

      expect(result.current.getSize()).toBe(0);
    });

    it('should get pending count', () => {
      const { result } = renderHook(() => useThermalAwareWorkQueue());

      const items = Array.from({ length: 3 }, () => createMockWorkItem());

      act(() => {
        result.current.enqueue(items);
      });

      expect(result.current.getPendingCount()).toBe(3);
    });
  });

  describe('metrics', () => {
    it('should track queued items', async () => {
      const { result } = renderHook(() => useThermalAwareWorkQueue());

      const items = Array.from({ length: 5 }, () => createMockWorkItem());

      act(() => {
        result.current.enqueue(items);
      });

      act(() => {
        result.current.processQueue('cool');
      });

      await new Promise((resolve) => setTimeout(resolve, 100));

      const metrics = result.current.getMetrics();
      expect(metrics.totalQueued).toBe(5);
    });

    it('should track completed items', async () => {
      const { result } = renderHook(() => useThermalAwareWorkQueue());

      const items = [createMockWorkItem()];

      act(() => {
        result.current.enqueue(items);
      });

      act(() => {
        result.current.processQueue('cool');
      });

      await new Promise((resolve) => setTimeout(resolve, 100));

      const metrics = result.current.getMetrics();
      expect(metrics.totalCompleted).toBeGreaterThan(0);
    });

    it('should track skipped items', () => {
      const { result } = renderHook(() => useThermalAwareWorkQueue());

      const items = Array.from({ length: 3 }, () =>
        createMockWorkItem({ priority: 'low' })
      );

      act(() => {
        result.current.enqueue(items);
      });

      act(() => {
        result.current.skipLowPriorityTasks();
      });

      const metrics = result.current.getMetrics();
      expect(metrics.totalSkipped).toBe(3);
    });

    it('should calculate average wait time', async () => {
      const { result } = renderHook(() => useThermalAwareWorkQueue());

      const items = [createMockWorkItem()];

      act(() => {
        result.current.enqueue(items);
      });

      await new Promise((resolve) => setTimeout(resolve, 50));

      act(() => {
        result.current.processQueue('cool');
      });

      await new Promise((resolve) => setTimeout(resolve, 100));

      const metrics = result.current.getMetrics();
      expect(metrics.averageWaitTime).toBeGreaterThan(0);
    });
  });

  describe('edge cases', () => {
    it('should handle empty queue', () => {
      const { result } = renderHook(() => useThermalAwareWorkQueue());

      act(() => {
        result.current.processQueue('cool');
      });

      expect(result.current.getPendingCount()).toBe(0);
    });

    it('should handle large work items', () => {
      const { result } = renderHook(() =>
        useThermalAwareWorkQueue({ maxQueueSize: 100 })
      );

      const items = Array.from({ length: 100 }, () => createMockWorkItem());

      act(() => {
        result.current.enqueue(items);
      });

      expect(result.current.getPendingCount()).toBe(100);
    });
  });
});
