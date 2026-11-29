import TonalClient from '@dlwiest/ts-tonal-client';
import { MCPResponse } from '../types/index.js';
import { handleToolError } from '../utils/error-handler.js';
import { exercisesToSets, formatExerciseSummaryLines } from '../utils/workout-conversion.js';
import { formatPoundConversions, resolvePoundTargets } from '../utils/pound-targets.js';
import { validateWorkoutExercises } from '../utils/validation.js';

export async function estimateWorkoutDuration(
  client: TonalClient,
  args?: Record<string, unknown>
): Promise<MCPResponse> {
  try {
    const requestedExercises = args?.exercises;
    validateWorkoutExercises(requestedExercises);

    const movements = await client.getMovements();
    const { exercises, conversions } = await resolvePoundTargets(client, requestedExercises, movements);
    const sets = exercisesToSets(exercises, movements);
    const estimate = await client.estimateWorkoutDuration(sets);

    const minutes = Math.round(estimate.duration / 60);

    let report = `# ⏱️ Estimated Workout Duration\n\n`;
    report += `**${minutes} minute${minutes === 1 ? '' : 's'}** (${estimate.duration}s across ${sets.length} set${sets.length === 1 ? '' : 's'})\n\n`;
    report += `## Exercises (${exercises.length} total)\n\n`;
    report += formatExerciseSummaryLines(exercises);
    report += formatPoundConversions(conversions);
    report += `\n_Estimate only — nothing was created or modified on your Tonal._\n`;

    return {
      content: [{ type: 'text' as const, text: report }],
    };
  } catch (error) {
    return handleToolError(error, 'estimate_workout_duration');
  }
}
