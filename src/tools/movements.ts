import TonalClient from '@dlwiest/ts-tonal-client';
import { MCPResponse } from '../types/index.js';
import { handleToolError } from '../utils/error-handler.js';
import {
  validateNumberArray,
  validateOptionalBoolean,
  validateOptionalString,
  validateStringArray,
} from '../utils/validation.js';

export async function searchMovements(
  client: TonalClient,
  args?: Record<string, unknown>
): Promise<MCPResponse> {
  try {
    const query = validateOptionalString(args?.query, 'query')?.trim();
    const muscleGroups = validateStringArray(args?.muscleGroups, 'muscleGroups');
    const equipment = validateStringArray(args?.equipment, 'equipment');
    const armAngles = validateStringArray(args?.armAngle, 'armAngle');
    const bodyRegions = validateStringArray(args?.bodyRegion, 'bodyRegion');
    const pushPulls = validateStringArray(args?.pushPull, 'pushPull');
    const families = validateStringArray(args?.family, 'family');
    const onMachine = validateOptionalBoolean(args?.onMachine, 'onMachine');
    const inFreeLift = validateOptionalBoolean(args?.inFreeLift, 'inFreeLift');
    const skillLevel = validateNumberArray(args?.skillLevel, 'skillLevel');
    const isBilateral = validateOptionalBoolean(args?.isBilateral, 'isBilateral');
    const isAlternating = validateOptionalBoolean(args?.isAlternating, 'isAlternating');
    const isTwoSided = validateOptionalBoolean(args?.isTwoSided, 'isTwoSided');

    const movements = await client.getMovements();

    let filteredMovements = movements;
    const appliedFilters: string[] = [];

    if (query) {
      const needle = query.toLowerCase();
      filteredMovements = filteredMovements.filter(movement =>
        movement.name.toLowerCase().includes(needle) ||
        movement.shortName?.toLowerCase().includes(needle)
      );
      appliedFilters.push(`Query: ${query}`);
    }

    if (muscleGroups.length > 0) {
      filteredMovements = filteredMovements.filter(movement =>
        muscleGroups.some(targetGroup =>
          movement.muscleGroups.some(mg =>
            mg.toLowerCase().includes(targetGroup.toLowerCase())
          )
        )
      );
      appliedFilters.push(`Muscle Groups: ${muscleGroups.join(', ')}`);
    }

    if (equipment.length > 0) {
      filteredMovements = filteredMovements.filter(movement => {
        const offMachineAcc = movement.offMachineAccessory?.toLowerCase() || '';
        const onMachineAcc = movement.onMachineInfo?.accessory?.toLowerCase() || '';
        return equipment.some(eq => {
          const eqLower = eq.toLowerCase();
          return offMachineAcc.includes(eqLower) || onMachineAcc.includes(eqLower);
        });
      });
      appliedFilters.push(`Equipment: ${equipment.join(', ')}`);
    }

    if (armAngles.length > 0) {
      filteredMovements = filteredMovements.filter(movement => {
        const armAngleValue = (movement.onMachineInfo as { armAngle?: string | null } | undefined)?.armAngle;
        if (!armAngleValue) return false;
        return armAngles.some(angle =>
          armAngleValue.toLowerCase().includes(angle.toLowerCase())
        );
      });
      appliedFilters.push(`Arm Angle: ${armAngles.join(', ')}`);
    }

    if (bodyRegions.length > 0) {
      filteredMovements = filteredMovements.filter(movement => {
        if (!movement.bodyRegion) return false;
        return bodyRegions.some(region =>
          movement.bodyRegion.toLowerCase().includes(region.toLowerCase())
        );
      });
      appliedFilters.push(`Body Region: ${bodyRegions.join(', ')}`);
    }

    if (pushPulls.length > 0) {
      filteredMovements = filteredMovements.filter(movement => {
        if (!movement.pushPull) return false;
        return pushPulls.some(pp =>
          movement.pushPull.toLowerCase().includes(pp.toLowerCase())
        );
      });
      appliedFilters.push(`Push/Pull: ${pushPulls.join(', ')}`);
    }

    if (families.length > 0) {
      filteredMovements = filteredMovements.filter(movement => {
        if (!movement.family && !movement.familyDisplay) return false;
        return families.some(fam => {
          const famLower = fam.toLowerCase();
          const familyMatch = movement.family?.toLowerCase().includes(famLower);
          const displayMatch = movement.familyDisplay?.toLowerCase().includes(famLower);
          return familyMatch || displayMatch;
        });
      });
      appliedFilters.push(`Family: ${families.join(', ')}`);
    }

    if (onMachine !== undefined) {
      filteredMovements = filteredMovements.filter(movement =>
        movement.onMachine === onMachine
      );
      appliedFilters.push(`On Machine: ${onMachine ? 'Yes' : 'No'}`);
    }

    if (inFreeLift !== undefined) {
      filteredMovements = filteredMovements.filter(movement =>
        movement.inFreeLift === inFreeLift
      );
      appliedFilters.push(`In Free Lift: ${inFreeLift ? 'Yes' : 'No'}`);
    }

    if (skillLevel.length > 0) {
      filteredMovements = filteredMovements.filter(movement =>
        skillLevel.includes(movement.skillLevel)
      );
      appliedFilters.push(`Skill Level: ${skillLevel.join(', ')}`);
    }

    if (isBilateral !== undefined) {
      filteredMovements = filteredMovements.filter(movement =>
        movement.isBilateral === isBilateral
      );
      appliedFilters.push(`Bilateral: ${isBilateral ? 'Yes' : 'No'}`);
    }

    if (isAlternating !== undefined) {
      filteredMovements = filteredMovements.filter(movement =>
        movement.isAlternating === isAlternating
      );
      appliedFilters.push(`Alternating: ${isAlternating ? 'Yes' : 'No'}`);
    }

    if (isTwoSided !== undefined) {
      filteredMovements = filteredMovements.filter(movement =>
        movement.isTwoSided === isTwoSided
      );
      appliedFilters.push(`Two-Sided: ${isTwoSided ? 'Yes' : 'No'}`);
    }

    // Build report
    let report = `# 🔍 Movement Search Results\n\n`;

    if (appliedFilters.length > 0) {
      report += `**Found ${filteredMovements.length} movements** (out of ${movements.length} total)\n\n`;
    } else {
      report += `**Showing all ${movements.length} movements**\n\n`;
    }

    if (filteredMovements.length === 0) {
      report += `No movements found matching your criteria.\n\n`;
      report += `**Try adjusting your filters. Common values:**\n`;
      report += `- Muscle Groups: Chest, Back, Legs, Shoulders, Arms, Core\n`;
      report += `- Equipment: Bench, Mat, Roller, Handles, Rope, StraightBar, AnkleStraps\n`;
      report += `- Arm Angle: High, Middle, Low\n`;
      report += `- Body Region: UpperBody, LowerBody, Core\n`;
      report += `- Push/Pull: Push, Pull, N/A\n`;
      report += `- Family: Row, Squat, BenchPress, ChestPress, OverheadPress, Lunge, Plank, etc.\n`;
      report += `- Skill Level: 0, 1, 2, 3\n`;
      return {
        content: [{ type: 'text' as const, text: report }],
      };
    }

    // Group movements by primary muscle group
    const groupedMovements = filteredMovements.reduce((acc, movement) => {
      const primaryMuscle = movement.muscleGroups[0] || 'Other';
      if (!acc[primaryMuscle]) {
        acc[primaryMuscle] = [];
      }
      acc[primaryMuscle].push(movement);
      return acc;
    }, {} as Record<string, typeof movements>);

    // Sort and display movements
    Object.entries(groupedMovements)
      .sort(([a], [b]) => a.localeCompare(b))
      .forEach(([muscle, movementList]) => {
        report += `## ${muscle} (${movementList.length} movements)\n`;

        movementList
          .sort((a, b) => a.name.localeCompare(b.name))
          .slice(0, 15) // Show more results since they're filtered
          .forEach(movement => {
            report += `- **${movement.name}**`;

            // Add relevant metadata
            const metadata: string[] = [];
            const hasOffMachineAccessory = Boolean(
              movement.offMachineAccessory && movement.offMachineAccessory !== 'None'
            );
            if (hasOffMachineAccessory) {
              metadata.push(`Equipment: ${movement.offMachineAccessory}`);
            }
            const onMachineAccessory = movement.onMachineInfo?.accessory;
            if (onMachineAccessory && onMachineAccessory !== 'None') {
              metadata.push(`Accessory: ${onMachineAccessory}`);
            }
            const armAngleValue = (movement.onMachineInfo as { armAngle?: string | null } | undefined)?.armAngle;
            if (armAngleValue) {
              metadata.push(`Arm Angle: ${armAngleValue}`);
            }
            if (movement.onMachine) metadata.push('On-Machine');
            if (movement.inFreeLift) metadata.push('Free-Lift');
            if (movement.pushPull) metadata.push(movement.pushPull);
            if (movement.isBilateral) metadata.push('Bilateral');
            if (movement.isAlternating) metadata.push('Alternating');
            if (movement.skillLevel) metadata.push(`Level ${movement.skillLevel}`);

            if (metadata.length > 0) {
              report += ` _(${metadata.join(', ')})_`;
            }

            if (movement.muscleGroups.length > 1) {
              const additionalMuscles = movement.muscleGroups.slice(1).join(', ');
              report += ` - Also: ${additionalMuscles}`;
            }
            report += `\n`;
          });

        if (movementList.length > 15) {
          report += `  _(and ${movementList.length - 15} more...)_\n`;
        }
        report += `\n`;
      });

    return {
      content: [{ type: 'text' as const, text: report }],
    };
  } catch (error) {
    return handleToolError(error, 'search_movements');
  }
}

export async function getMovements(
  client: TonalClient,
  args?: Record<string, unknown>
): Promise<MCPResponse> {
  try {
    const muscleGroups = validateStringArray(args?.muscleGroups, 'muscleGroups');
    const movements = await client.getMovements();

    // Filter by muscle groups if specified
    let filteredMovements = movements;
    if (muscleGroups.length > 0) {
      filteredMovements = movements.filter(movement =>
        muscleGroups.some(targetGroup =>
          movement.muscleGroups.some(mg =>
            mg.toLowerCase().includes(targetGroup.toLowerCase())
          )
        )
      );
    }

    let report = `# 💪 Available Movements\n\n`;

    if (muscleGroups.length > 0) {
      report += `**Filtered by: ${muscleGroups.join(', ')}**\n`;
      report += `Found ${filteredMovements.length} movements (out of ${movements.length} total)\n\n`;
    } else {
      report += `**All movements** (${movements.length} total)\n\n`;
    }

    if (filteredMovements.length === 0) {
      const filterText = muscleGroups.length > 0 ? ` for "${muscleGroups.join(', ')}"` : '';
      report += `No movements found${filterText}.\n`;
      report += `Try terms like: Chest, Back, Legs, Shoulders, Arms, Core\n`;
      return {
        content: [{ type: 'text' as const, text: report }],
      };
    }

    // Group movements by primary muscle group for better organization
    const groupedMovements = filteredMovements.reduce((acc, movement) => {
      const primaryMuscle = movement.muscleGroups[0] || 'Other';
      if (!acc[primaryMuscle]) {
        acc[primaryMuscle] = [];
      }
      acc[primaryMuscle].push(movement);
      return acc;
    }, {} as Record<string, typeof movements>);

    // Sort muscle groups and show movements
    Object.entries(groupedMovements)
      .sort(([a], [b]) => a.localeCompare(b))
      .forEach(([muscle, movementList]) => {
        report += `## ${muscle} (${movementList.length} movements)\n`;

        movementList
          .sort((a, b) => a.name.localeCompare(b.name))
          .slice(0, 10) // Limit to 10 per group to avoid overwhelming output
          .forEach(movement => {
            report += `- **${movement.name}**`;
            if (movement.muscleGroups.length > 1) {
              const additionalMuscles = movement.muscleGroups.slice(1).join(', ');
              report += ` _(also: ${additionalMuscles})_`;
            }
            report += `\n`;
          });

        if (movementList.length > 10) {
          report += `  _(and ${movementList.length - 10} more...)_\n`;
        }
        report += `\n`;
      });

    return {
      content: [
        {
          type: 'text' as const,
          text: report,
        },
      ],
    };
  } catch (error) {
    return handleToolError(error, 'get_movements');
  }
}
