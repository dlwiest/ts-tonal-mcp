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

    const statusIcon = (percentage: number) =>
      percentage >= MUSCLE_READINESS.EXCELLENT
        ? '🟢'
        : percentage >= MUSCLE_READINESS.GOOD
          ? '🟡'
          : '🔴';

    let report = `# 🎯 Muscle Readiness Report\n\n`;
    report += `**Overall Readiness: ${overallAvg}%**\n\n`;

    report += `## Regional Breakdown\n`;
    report += `- **Upper Body**: ${upperAvg}% average\n`;
    report += `- **Core**: ${coreAvg}% average\n`;
    report += `- **Lower Body**: ${lowerAvg}% average\n\n`;

    report += `## Detailed Readiness\n`;
    report += `### Upper Body\n`;
    Object.entries(upperBody).forEach(([muscle, percentage]) => {
      report += `- ${muscle}: ${percentage}% ${statusIcon(percentage)}\n`;
    });

    report += `\n### Core\n`;
    Object.entries(core).forEach(([muscle, percentage]) => {
      report += `- ${muscle}: ${percentage}% ${statusIcon(percentage)}\n`;
    });

    report += `\n### Lower Body\n`;
    Object.entries(lowerBody).forEach(([muscle, percentage]) => {
      report += `- ${muscle}: ${percentage}% ${statusIcon(percentage)}\n`;
    });

    if (needsRecovery.length > 0) {
      report += `\n## ⚠️ Recovery Needed\n`;
      report += `These muscle groups are below ${MUSCLE_READINESS.NEEDS_RECOVERY}% readiness:\n`;
      needsRecovery.forEach(([muscle, percentage]) => {
        report += `- ${muscle}: ${percentage}%\n`;
      });
      report += `\nConsider focusing on other muscle groups or taking a rest day.\n`;
    } else {
      report += `\n## ✅ All Systems Go!\n`;
      report += `All muscle groups are above ${MUSCLE_READINESS.NEEDS_RECOVERY}% readiness. You're good for a full workout!\n`;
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
