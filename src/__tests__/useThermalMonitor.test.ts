import { renderHook, act } from '@testing-library/react';
import { useThermalMonitor } from '@/hooks/useThermalMonitor';

describe('useThermalMonitor', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  describe('thermal levels', () => {
    it('should start at cool level', () => {
      const { result } = renderHook(() => useThermalMonitor({ simulateHeat: false }));
      expect(result.current.thermalState.level).toBe('cool');
    });

    it('should classify temperatures correctly', () => {
      const { result } = renderHook(() =>
        useThermalMonitor({ simulateHeat: false, baseTemperature: 20 })
      );

      act(() => {
        result.current.setTemperature(40);
        jest.advanceTimersByTime(1000);
      });
      expect(result.current.thermalState.level).toBe('cool');

      act(() => {
        result.current.setTemperature(65);
        jest.advanceTimersByTime(1000);
      });
      expect(result.current.thermalState.level).toBe('warm');

      act(() => {
        result.current.setTemperature(85);
        jest.advanceTimersByTime(1000);
      });
      expect(result.current.thermalState.level).toBe('hot');

      act(() => {
        result.current.setTemperature(98);
        jest.advanceTimersByTime(1000);
      });
      expect(result.current.thermalState.level).toBe('critical');
    });
  });

  describe('temperature control', () => {
    it('should set temperature within bounds', () => {
      const { result } = renderHook(() =>
        useThermalMonitor({ simulateHeat: false, baseTemperature: 20, maxTemperature: 100 })
      );

      act(() => {
        result.current.setTemperature(150);
        jest.advanceTimersByTime(1000);
      });

      expect(result.current.thermalState.temperature).toBeLessThanOrEqual(100);

      act(() => {
        result.current.setTemperature(10);
        jest.advanceTimersByTime(1000);
      });

      expect(result.current.thermalState.temperature).toBeGreaterThanOrEqual(20);
    });

    it('should force heat burst', () => {
      const { result } = renderHook(() =>
        useThermalMonitor({ simulateHeat: false, baseTemperature: 30 })
      );

      const initialTemp = result.current.thermalState.temperature;

      act(() => {
        result.current.forceHeatBurst(0.5);
        jest.advanceTimersByTime(1000);
      });

      expect(result.current.thermalState.temperature).toBeGreaterThan(initialTemp);
    });
  });

  describe('battery tracking', () => {
    it('should reduce battery as temperature increases', () => {
      const { result } = renderHook(() =>
        useThermalMonitor({ simulateHeat: false, baseTemperature: 20 })
      );

      const initialBattery = result.current.thermalState.batteryLevel;

      act(() => {
        result.current.setTemperature(80);
        jest.advanceTimersByTime(5000);
      });

      expect(result.current.thermalState.batteryLevel).toBeLessThan(initialBattery);
    });

    it('should calculate battery drain based on temperature', () => {
      const { result } = renderHook(() =>
        useThermalMonitor({ simulateHeat: false, baseTemperature: 20, maxTemperature: 100 })
      );

      act(() => {
        result.current.setTemperature(70);
        jest.advanceTimersByTime(1000);
      });

      expect(result.current.thermalState.batteryDrain).toBeGreaterThan(0);
      expect(result.current.thermalState.batteryDrain).toBeLessThanOrEqual(1.5);
    });
  });

  describe('listeners', () => {
    it('should notify listeners of state changes', () => {
      const { result } = renderHook(() =>
        useThermalMonitor({ simulateHeat: false, baseTemperature: 20 })
      );

      const listener = jest.fn();

      act(() => {
        result.current.subscribe(listener);
        result.current.setTemperature(70);
        jest.advanceTimersByTime(1000);
      });

      expect(listener).toHaveBeenCalled();
      expect(listener).toHaveBeenCalledWith(expect.objectContaining({ level: 'warm' }));
    });

    it('should unsubscribe listeners', () => {
      const { result } = renderHook(() =>
        useThermalMonitor({ simulateHeat: false, baseTemperature: 20 })
      );

      const listener = jest.fn();
      const unsubscribe = result.current.subscribe(listener);

      act(() => {
        result.current.setTemperature(70);
        jest.advanceTimersByTime(1000);
      });

      const callCount = listener.mock.calls.length;

      act(() => {
        unsubscribe();
        result.current.setTemperature(75);
        jest.advanceTimersByTime(1000);
      });

      expect(listener.mock.calls.length).toBe(callCount);
    });
  });

  describe('metrics', () => {
    it('should track peak temperature', () => {
      const { result } = renderHook(() =>
        useThermalMonitor({ simulateHeat: false, baseTemperature: 20 })
      );

      act(() => {
        result.current.setTemperature(50);
        jest.advanceTimersByTime(1000);
      });

      let metrics = result.current.getMetrics();
      const peak1 = metrics.peakTemperature;

      act(() => {
        result.current.setTemperature(80);
        jest.advanceTimersByTime(1000);
      });

      metrics = result.current.getMetrics();
      expect(metrics.peakTemperature).toBeGreaterThan(peak1);
    });

    it('should count throttle occurrences', () => {
      const { result } = renderHook(() =>
        useThermalMonitor({ simulateHeat: false, baseTemperature: 20 })
      );

      act(() => {
        result.current.setTemperature(30);
        jest.advanceTimersByTime(1000);
      });

      act(() => {
        result.current.setTemperature(70);
        jest.advanceTimersByTime(1000);
      });

      const metrics = result.current.getMetrics();
      expect(metrics.throttleCount).toBeGreaterThan(0);
    });

    it('should calculate throttle duration', () => {
      const { result } = renderHook(() =>
        useThermalMonitor({ simulateHeat: false, baseTemperature: 20 })
      );

      act(() => {
        result.current.setTemperature(70);
        jest.advanceTimersByTime(1000);
      });

      act(() => {
        jest.advanceTimersByTime(2000);
        result.current.setTemperature(30);
        jest.advanceTimersByTime(1000);
      });

      const metrics = result.current.getMetrics();
      expect(metrics.totalTimeThrottled).toBeGreaterThan(0);
    });

    it('should reset metrics', () => {
      const { result } = renderHook(() =>
        useThermalMonitor({ simulateHeat: false, baseTemperature: 20 })
      );

      act(() => {
        result.current.setTemperature(80);
        jest.advanceTimersByTime(1000);
      });

      let metrics = result.current.getMetrics();
      expect(metrics.throttleCount).toBeGreaterThan(0);

      act(() => {
        result.current.resetMetrics();
      });

      metrics = result.current.getMetrics();
      expect(metrics.throttleCount).toBe(0);
      expect(metrics.totalTimeThrottled).toBe(0);
    });
  });

  describe('critical state', () => {
    it('should detect critical temperature', () => {
      const { result } = renderHook(() =>
        useThermalMonitor({ simulateHeat: false, baseTemperature: 20, maxTemperature: 100 })
      );

      expect(result.current.isCritical()).toBe(false);

      act(() => {
        result.current.setTemperature(96);
        jest.advanceTimersByTime(1000);
      });

      expect(result.current.isCritical()).toBe(true);
    });

    it('should detect throttled state', () => {
      const { result } = renderHook(() =>
        useThermalMonitor({ simulateHeat: false, baseTemperature: 20 })
      );

      expect(result.current.isThrottled()).toBe(false);

      act(() => {
        result.current.setTemperature(70);
        jest.advanceTimersByTime(1000);
      });

      expect(result.current.isThrottled()).toBe(true);
    });
  });

  describe('heat simulation', () => {
    it('should simulate temperature changes when enabled', () => {
      const { result } = renderHook(() =>
        useThermalMonitor({ simulateHeat: true, baseTemperature: 30 })
      );

      const temps: number[] = [];

      act(() => {
        for (let i = 0; i < 5; i++) {
          jest.advanceTimersByTime(1000);
          temps.push(result.current.thermalState.temperature);
        }
      });

      const hasVariation = temps.some((t, i) => t !== temps[0]);
      expect(hasVariation).toBe(true);
    });
  });

  describe('edge cases', () => {
    it('should handle rapid temperature swings', () => {
      const { result } = renderHook(() =>
        useThermalMonitor({ simulateHeat: false, baseTemperature: 20, maxTemperature: 100 })
      );

      act(() => {
        for (let i = 0; i < 10; i++) {
          result.current.setTemperature(Math.random() * 100);
          jest.advanceTimersByTime(100);
        }
      });

      const metrics = result.current.getMetrics();
      expect(metrics.avgTemperature).toBeGreaterThanOrEqual(0);
      expect(metrics.peakTemperature).toBeLessThanOrEqual(100);
    });

    it('should maintain battery between 0-100', () => {
      const { result } = renderHook(() =>
        useThermalMonitor({ simulateHeat: true, baseTemperature: 20, maxTemperature: 100 })
      );

      act(() => {
        for (let i = 0; i < 100; i++) {
          jest.advanceTimersByTime(1000);
          const battery = result.current.thermalState.batteryLevel;
          expect(battery).toBeGreaterThanOrEqual(0);
          expect(battery).toBeLessThanOrEqual(100);
        }
      });
    });
  });
});
