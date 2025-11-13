import { renderHook, act } from '@testing-library/react';
import { usePerformanceThrottling } from '@/hooks/usePerformanceThrottling';

describe('usePerformanceThrottling', () => {
  describe('context management', () => {
    it('should return default context', () => {
      const { result } = renderHook(() => usePerformanceThrottling());
      const context = result.current.getContext();

      expect(context.animationFrameRate).toBe(60);
      expect(context.backgroundTasksEnabled).toBe(true);
      expect(context.videoProcessingQuality).toBe('high');
      expect(context.backgroundSyncEnabled).toBe(true);
      expect(context.logDetailLevel).toBe('verbose');
    });

    it('should reset context to defaults', () => {
      const { result } = renderHook(() => usePerformanceThrottling());

      act(() => {
        result.current.applyThrottling('hot');
      });

      let context = result.current.getContext();
      expect(context.animationFrameRate).toBeLessThan(60);

      act(() => {
        result.current.resetContext();
      });

      context = result.current.getContext();
      expect(context.animationFrameRate).toBe(60);
      expect(context.backgroundTasksEnabled).toBe(true);
    });
  });

  describe('throttling strategies', () => {
    it('should apply warm throttling', () => {
      const { result } = renderHook(() => usePerformanceThrottling());

      act(() => {
        result.current.applyThrottling('warm');
      });

      const context = result.current.getContext();
      expect(context.animationFrameRate).toBeLessThan(60);
      expect(context.backgroundTasksEnabled).toBe(true);
      expect(context.videoProcessingQuality).toBe('high');
    });

    it('should apply hot throttling', () => {
      const { result } = renderHook(() => usePerformanceThrottling());

      act(() => {
        result.current.applyThrottling('hot');
      });

      const context = result.current.getContext();
      expect(context.animationFrameRate).toBeLessThan(60);
      expect(context.backgroundTasksEnabled).toBe(false);
      expect(context.videoProcessingQuality).toBe('low');
    });

    it('should apply critical throttling', () => {
      const { result } = renderHook(() => usePerformanceThrottling());

      act(() => {
        result.current.applyThrottling('critical');
      });

      const context = result.current.getContext();
      expect(context.backgroundTasksEnabled).toBe(false);
      expect(context.backgroundSyncEnabled).toBe(false);
    });

    it('should no-op for cool level', () => {
      const { result } = renderHook(() => usePerformanceThrottling());

      act(() => {
        result.current.applyThrottling('cool');
      });

      const context = result.current.getContext();
      expect(context.animationFrameRate).toBe(60);
      expect(context.backgroundTasksEnabled).toBe(true);
    });
  });

  describe('performance scoring', () => {
    it('should return 100 for default context', () => {
      const { result } = renderHook(() => usePerformanceThrottling());
      const score = result.current.getPerformanceScore();
      expect(score).toBe(100);
    });

    it('should reduce score for animation throttling', () => {
      const { result } = renderHook(() => usePerformanceThrottling());

      act(() => {
        result.current.applyThrottling('warm');
      });

      const score = result.current.getPerformanceScore();
      expect(score).toBeLessThan(100);
      expect(score).toBeGreaterThan(0);
    });

    it('should reduce score more for hot throttling', () => {
      const { result } = renderHook(() => usePerformanceThrottling());

      act(() => {
        result.current.applyThrottling('warm');
      });
      const warmScore = result.current.getPerformanceScore();

      act(() => {
        result.current.applyThrottling('hot');
      });
      const hotScore = result.current.getPerformanceScore();

      expect(hotScore).toBeLessThan(warmScore);
    });

    it('should reduce score most for critical throttling', () => {
      const { result } = renderHook(() => usePerformanceThrottling());

      act(() => {
        result.current.applyThrottling('critical');
      });

      const score = result.current.getPerformanceScore();
      expect(score).toBeLessThan(50);
    });
  });

  describe('task throttling decisions', () => {
    it('should not throttle tasks when cool', () => {
      const { result } = renderHook(() => usePerformanceThrottling());

      act(() => {
        result.current.applyThrottling('cool');
      });

      expect(result.current.shouldThrottleTask('background')).toBe(false);
      expect(result.current.shouldThrottleTask('cpu-intensive')).toBe(false);
    });

    it('should throttle background tasks when not enabled', () => {
      const { result } = renderHook(() => usePerformanceThrottling());

      act(() => {
        result.current.applyThrottling('hot');
      });

      expect(result.current.shouldThrottleTask('background')).toBe(true);
    });

    it('should throttle cpu-intensive tasks when quality is low', () => {
      const { result } = renderHook(() => usePerformanceThrottling());

      act(() => {
        result.current.applyThrottling('hot');
      });

      expect(result.current.shouldThrottleTask('cpu-intensive')).toBe(true);
    });
  });

  describe('throttle factor', () => {
    it('should return 1.0 for default context', () => {
      const { result } = renderHook(() => usePerformanceThrottling());
      const factor = result.current.getThrottleFactor();
      expect(factor).toBe(1.0);
    });

    it('should return reduced factor for warm throttling', () => {
      const { result } = renderHook(() => usePerformanceThrottling());

      act(() => {
        result.current.applyThrottling('warm');
      });

      const factor = result.current.getThrottleFactor();
      expect(factor).toBeLessThan(1.0);
      expect(factor).toBeGreaterThan(0);
    });

    it('should return most reduced factor for critical throttling', () => {
      const { result } = renderHook(() => usePerformanceThrottling());

      act(() => {
        result.current.applyThrottling('critical');
      });

      const factor = result.current.getThrottleFactor();
      expect(factor).toBeLessThan(0.5);
    });
  });

  describe('progressive throttling', () => {
    it('should allow recovery from throttling', () => {
      const { result } = renderHook(() => usePerformanceThrottling());

      act(() => {
        result.current.applyThrottling('hot');
      });

      let context = result.current.getContext();
      const hotFrameRate = context.animationFrameRate;

      act(() => {
        result.current.applyThrottling('warm');
      });

      context = result.current.getContext();
      expect(context.animationFrameRate).toBeGreaterThan(hotFrameRate);
    });

    it('should recover completely to cool', () => {
      const { result } = renderHook(() => usePerformanceThrottling());

      act(() => {
        result.current.applyThrottling('critical');
      });

      act(() => {
        result.current.applyThrottling('cool');
      });

      const context = result.current.getContext();
      expect(context.animationFrameRate).toBe(60);
      expect(context.backgroundTasksEnabled).toBe(true);
    });
  });
});
