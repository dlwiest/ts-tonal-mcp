import type TonalClient from '@dlwiest/ts-tonal-client';
import type { MCPResponse } from '../types/index.js';
import { handleToolError } from '../utils/error-handler.js';
import { exercisesToSets, reconstructExercisesFromSets } from '../utils/workout-conversion.js';
import { formatPoundConversions, resolvePoundTargets } from '../utils/pound-targets.js';
import { assertTitleAvailable, resolveCustomWorkout } from './custom-workouts.js';
import {
  validateOptionalString,
  validateRequiredString,
  validateWorkoutExercises,
} from '../utils/validation.js';

/**
 * Fetches a workout and returns it in a high-level, editable format.
 * Converts low-level sets into simple exercise structure for easy LLM manipulation.
 */
export async function getWorkoutForEditing(
  client: TonalClient,
  args?: Record<string, unknown>
): Promise<MCPResponse> {
  try {
    const resolved = await resolveCustomWorkout(client, args);
    if ('response' in resolved) {
      return resolved.response;
    }
    const detailedWorkout = await client.getWorkoutById(resolved.workout.id);
    const movements = await client.getMovements();
    const exercises = reconstructExercisesFromSets(detailedWorkout.sets ?? [], movements);

    let report = `# 🏋️ Workout Ready for Editing\n\n`;
    report += `**${detailedWorkout.title}**\n\n`;
    report += `**Workout ID:** ${detailedWorkout.id}\n`;
    report += `**Duration:** ${Math.round(detailedWorkout.duration / 60)} minutes\n`;
    if (detailedWorkout.description) {
      report += `**Description:** ${detailedWorkout.description}\n`;
    }
    report += `\n## Current Structure\n\n`;
    report += `\`\`\`json\n`;
    report += JSON.stringify(
      {
        title: detailedWorkout.title,
        description: detailedWorkout.description || '',
        exercises,
      },
      null,
      2
    );
    report += `\n\`\`\`\n\n`;
    report += `_Use update_workout to save changes to this workout._\n`;

    return {
      content: [{ type: 'text' as const, text: report }],
    };
  } catch (error) {
    return handleToolError(error, 'get_workout_for_editing');
  }
}

/**
 * Updates an existing workout with modified exercise structure.
 * Converts high-level exercises back to low-level sets and persists to API.
 * Returns fresh workout state to prevent hallucination drift.
 */
export async function updateWorkout(
  client: TonalClient,
  args?: Record<string, unknown>
): Promise<MCPResponse> {
  try {
    const title =
      args?.title === undefined
        ? undefined
        : validateRequiredString(args.title, 'Workout title');
    const description = validateOptionalString(args?.description, 'Workout description');
    const requestedExercises = args?.exercises;
    validateWorkoutExercises(requestedExercises);

    const resolved = await resolveCustomWorkout(client, args);
    if ('response' in resolved) {
      return resolved.response;
    }
    if (title !== undefined) {
      await assertTitleAvailable(client, title, resolved.workout.id);
    }
    const detailedWorkout = await client.getWorkoutById(resolved.workout.id);
    const movements = await client.getMovements();
    const { exercises, conversions } = await resolvePoundTargets(client, requestedExercises, movements);
    const newSets = exercisesToSets(exercises, movements);

    const updatedWorkout = await client.updateWorkout({
      id: detailedWorkout.id,
      title: title || detailedWorkout.title,
      shortDescription: detailedWorkout.shortDescription,
      description: description !== undefined ? description : detailedWorkout.description || '',
      sets: newSets,
      coachId: detailedWorkout.coachId,
      assetId: detailedWorkout.assetId,
      level: detailedWorkout.level,
      createdSource: 'WorkoutBuilder',
    });

    const freshExercises = reconstructExercisesFromSets(updatedWorkout.sets ?? [], movements);

    let report = `# ✅ Workout Updated Successfully\n\n`;
    report += `**${updatedWorkout.title}**\n\n`;
    report += `**Workout ID:** ${updatedWorkout.id}\n`;
    report += `**Duration:** ${Math.round(updatedWorkout.duration / 60)} minutes\n\n`;
    report += `## Updated Structure\n\n`;
    report += `\`\`\`json\n`;
    report += JSON.stringify(
      {
        title: updatedWorkout.title,
        description: updatedWorkout.description || '',
        exercises: freshExercises,
      },
      null,
      2
    );
    report += `\n\`\`\`\n\n`;
    report += formatPoundConversions(conversions);
    report += `\n_Your changes have been saved and synced to your Tonal!_\n`;

    return {
      content: [{ type: 'text' as const, text: report }],
    };
  } catch (error) {
    return handleToolError(error, 'update_workout');
  }
}
