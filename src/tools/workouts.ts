import TonalClient from '@dlwiest/ts-tonal-client';
import { MCPResponse } from '../types/index.js';
import { activityTitle, isExternalActivity } from '../utils/activity-summaries.js';
import type { ActivitySummary } from '../utils/activity-summaries.js';
import { handleToolError } from '../utils/error-handler.js';
import { relativeDayLabel } from '../utils/relative-day.js';
import { validateOptionalLimit } from '../utils/validation.js';

export async function getRecentWorkouts(
  client: TonalClient,
  args?: Record<string, unknown>
): Promise<MCPResponse> {
  try {
    const limit = validateOptionalLimit(args?.limit);
    // Use activity summaries for completed workout data; sort explicitly newest-first.
    const activities: ActivitySummary[] = await client.getActivitySummaries();
    const recentActivities = [...activities]
      .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
      .slice(0, limit);

    let report = `# 🏋️ Recent Workouts\n\n`;

    if (recentActivities.length === 0) {
      report += `No recent workouts found. Time to get moving! 💪\n`;
      return {
        content: [{ type: 'text' as const, text: report }],
      };
    }

    // Show summary stats. Imported activities carry no Tonal volume or time under tension,
    // so the totals cover Tonal workouts only and imported ones are counted separately.
    const tonalActivities = recentActivities.filter(activity => !isExternalActivity(activity));
    const externalCount = recentActivities.length - tonalActivities.length;
    const totalVolume = tonalActivities.reduce((sum, w) => sum + w.totalVolume, 0);
    const totalWallClockTime = tonalActivities.reduce((sum, w) => sum + w.duration, 0);
    const totalTimeUnderTension = tonalActivities.reduce(
      (sum, w) => sum + w.timeUnderTension,
      0
    );
    const avgWallClockDuration = tonalActivities.length > 0
      ? totalWallClockTime / tonalActivities.length / 60
      : 0;
    const avgTimeUnderTension = tonalActivities.length > 0
      ? totalTimeUnderTension / tonalActivities.length / 60
      : 0;

    report += `**Summary (last ${tonalActivities.length} workouts):**\n`;
    report += `- Total Volume: ${totalVolume.toLocaleString()} lbs\n`;
    report += `- Total Wall-clock Time: ${Math.round(totalWallClockTime / 60)} minutes\n`;
    report += `- Average Wall-clock Duration: ${Math.round(avgWallClockDuration)} minutes\n`;
    report += `- Total Time Under Tension: ${Math.round(totalTimeUnderTension / 60)} minutes\n`;
    report += `- Average Time Under Tension: ${Math.round(avgTimeUnderTension)} minutes\n`;
    if (externalCount > 0) {
      report += `- External Activities: ${externalCount} (imported from other apps, not included above)\n`;
    }
    report += `\n`;

    report += `## Workout History\n\n`;

    recentActivities.forEach(activity => {
      const timeAgo = relativeDayLabel(activity.timestamp, activity.timeZone);
      const wallClockDuration = Math.round(activity.duration / 60);

      if (isExternalActivity(activity)) {
        report += `**${activityTitle(activity)}** (${timeAgo})\n`;
        report += `- workoutActivityId ${activity.id}\n`;
        report += `- Wall-clock duration (duration): ${wallClockDuration} min\n`;
        report += `- Type: External (no Tonal activity detail, volume, reps, or time under tension)\n\n`;
        return;
      }

      const timeUnderTension = Math.round(activity.timeUnderTension / 60);
      const volume = activity.totalVolume.toLocaleString();

      report += `**${activityTitle(activity)}** (${timeAgo})\n`;
      report += `- workoutActivityId ${activity.id}\n`;
      report += `- Wall-clock duration (duration): ${wallClockDuration} min | Time under tension (timeUnderTension): ${timeUnderTension} min | Volume: ${volume} lbs | Reps: ${activity.totalReps}\n`;
      report += `- Target: ${activity.targetArea} | Type: ${activity.isGuidedWorkout ? 'Guided' : 'Free Lift'}\n`;

      if (activity.isInProgram) {
        report += `- Part of Program\n`;
      }

      report += `\n`;
    });

    return {
      content: [{ type: 'text' as const, text: report }],
    };
  } catch (error) {
    return handleToolError(error, 'get_recent_workouts');
  }
}
