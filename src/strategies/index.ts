import { ThrottlingStrategy, PerformanceContext, ThermalLevel } from '@/types';

export class AnimationThrottleStrategy implements ThrottlingStrategy {
  name = 'animation-throttle';

  apply(context: PerformanceContext): void {
    context.animationFrameRate = Math.max(15, context.animationFrameRate * 0.6);
  }

  revert(context: PerformanceContext): void {
    context.animationFrameRate = 60;
  }
}

export class BackgroundTaskThrottleStrategy implements ThrottlingStrategy {
  name = 'background-task-disable';

  apply(context: PerformanceContext): void {
    context.backgroundTasksEnabled = false;
  }

  revert(context: PerformanceContext): void {
    context.backgroundTasksEnabled = true;
  }
}

export class VideoQualityThrottleStrategy implements ThrottlingStrategy {
  name = 'video-quality-reduce';

  apply(context: PerformanceContext): void {
    if (context.videoProcessingQuality === 'high') {
      context.videoProcessingQuality = 'medium';
    } else if (context.videoProcessingQuality === 'medium') {
      context.videoProcessingQuality = 'low';
    }
  }

  revert(context: PerformanceContext): void {
    context.videoProcessingQuality = 'high';
  }
}

export class SyncDisableThrottleStrategy implements ThrottlingStrategy {
  name = 'sync-disable';

  apply(context: PerformanceContext): void {
    context.backgroundSyncEnabled = false;
  }

  revert(context: PerformanceContext): void {
    context.backgroundSyncEnabled = true;
  }
}

export class LoggingThrottleStrategy implements ThrottlingStrategy {
  name = 'logging-reduce';

  apply(context: PerformanceContext): void {
    if (context.logDetailLevel === 'verbose') {
      context.logDetailLevel = 'normal';
    } else if (context.logDetailLevel === 'normal') {
      context.logDetailLevel = 'minimal';
    }
  }

  revert(context: PerformanceContext): void {
    context.logDetailLevel = 'verbose';
  }
}

export const STRATEGY_MATRIX: Record<ThermalLevel, ThrottlingStrategy[]> = {
  cool: [],
  warm: [new AnimationThrottleStrategy(), new LoggingThrottleStrategy()],
  hot: [
    new AnimationThrottleStrategy(),
    new BackgroundTaskThrottleStrategy(),
    new VideoQualityThrottleStrategy(),
    new LoggingThrottleStrategy(),
  ],
  critical: [
    new AnimationThrottleStrategy(),
    new BackgroundTaskThrottleStrategy(),
    new VideoQualityThrottleStrategy(),
    new SyncDisableThrottleStrategy(),
    new LoggingThrottleStrategy(),
  ],
};

export function getStrategiesForLevel(level: ThermalLevel): ThrottlingStrategy[] {
  return STRATEGY_MATRIX[level] || [];
}
