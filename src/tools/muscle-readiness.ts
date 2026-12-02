import TonalClient from '@dlwiest/ts-tonal-client';
import { MUSCLE_READINESS } from '../constants.js';
import { MCPResponse } from '../types/index.js';
import { handleToolError } from '../utils/error-handler.js';

function average(values: number[]): number {
  return values.length > 0
    ? Math.round(values.reduce((a, b) => a + b, 0) / values.length)
    : 0;
}

export async function getMuscleReadiness(client: TonalClient): Promise<MCPResponse> {
  try {
    const readiness = await client.getMuscleReadiness();

    // Group muscles by body region
    const upperBody = {
      Chest: readiness.Chest,
      Shoulders: readiness.Shoulders,
      Back: readiness.Back,
      Triceps: readiness.Triceps,
      Biceps: readiness.Biceps,
    };

    const core = {
      Abs: readiness.Abs,
      Obliques: readiness.Obliques,
    };

    const lowerBody = {
      Quads: readiness.Quads,
      Glutes: readiness.Glutes,
      Hamstrings: readiness.Hamstrings,
      Calves: readiness.Calves,
    };

    const knownMuscles: Record<string, number> = {
      ...upperBody,
      ...core,
      ...lowerBody,
    };

    // Calculate averages from known muscle groups only so unexpected metadata keys cannot cause NaN.
    const upperAvg = average(Object.values(upperBody));
    const coreAvg = average(Object.values(core));
    const lowerAvg = average(Object.values(lowerBody));
    const overallAvg = average(Object.values(knownMuscles));

    // Find muscles needing recovery
    const needsRecovery = Object.entries(knownMuscles)
      .filter(([_, percentage]) => percentage < MUSCLE_READINESS.NEEDS_RECOVERY);

    const statusLabel = (percentage: number) =>
      percentage >= MUSCLE_READINESS.EXCELLENT
        ? 'ready'
        : percentage >= MUSCLE_READINESS.GOOD
          ? 'moderate'
          : 'recovering';

    let report = `# Muscle Readiness\n\n`;
    report += `**Overall Readiness: ${overallAvg}%**\n\n`;

    report += `## Regional Breakdown\n`;
    report += `- **Upper Body**: ${upperAvg}% average\n`;
    report += `- **Core**: ${coreAvg}% average\n`;
    report += `- **Lower Body**: ${lowerAvg}% average\n\n`;

    report += `## Detailed Readiness\n`;
    report += `### Upper Body\n`;
    Object.entries(upperBody).forEach(([muscle, percentage]) => {
      report += `- ${muscle}: ${percentage}% (${statusLabel(percentage)})\n`;
    });

    report += `\n### Core\n`;
    Object.entries(core).forEach(([muscle, percentage]) => {
      report += `- ${muscle}: ${percentage}% (${statusLabel(percentage)})\n`;
    });

    report += `\n### Lower Body\n`;
    Object.entries(lowerBody).forEach(([muscle, percentage]) => {
      report += `- ${muscle}: ${percentage}% (${statusLabel(percentage)})\n`;
    });

    if (needsRecovery.length > 0) {
      report += `\n## Recovery Needed\n`;
      report += `Muscle groups below ${MUSCLE_READINESS.NEEDS_RECOVERY}% readiness:\n`;
      needsRecovery.forEach(([muscle, percentage]) => {
        report += `- ${muscle}: ${percentage}%\n`;
      });
    } else {
      report += `\n## Recovery Status\n`;
      report += `All muscle groups are at or above ${MUSCLE_READINESS.NEEDS_RECOVERY}% readiness.\n`;
    }

    return {
      content: [
        {
          type: 'text' as const,
          text: report,
        },
      ],
    };
  } catch (error) {
    return handleToolError(error, 'get_muscle_readiness');
  }
}
