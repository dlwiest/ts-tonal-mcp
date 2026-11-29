import type { TonalActivitySummary } from '@dlwiest/ts-tonal-client';

export function isExternalActivity(activity: TonalActivitySummary): boolean {
  return activity.activityType === 'External';
}

/** The workout name, or for an imported activity what it was and which app recorded it. */
export function activityTitle(activity: TonalActivitySummary): string {
  if (isExternalActivity(activity)) {
    return `External activity: ${activity.externalWorkoutType ?? 'not reported'} (${activity.source ?? 'source not reported'})`;
  }
  return activity.name ?? 'not reported';
}
