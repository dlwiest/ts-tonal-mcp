import assert from 'node:assert/strict';
import test from 'node:test';
import type TonalClient from '@dlwiest/ts-tonal-client';
import type {
  TonalMovement,
  TonalWorkout,
  TonalWorkoutEstimateSet,
} from '@dlwiest/ts-tonal-client';
import {
  createWorkout,
  deleteCustomWorkout,
  findWorkoutByName,
  getCustomWorkoutDetails,
} from '../src/tools/custom-workouts.js';
import { updateWorkout } from '../src/tools/workout-editing.js';

function workout(
  id: string,
  title: string,
  overrides: Partial<TonalWorkout> = {}
): TonalWorkout {
  return {
    id,
    title,
    createdAt: '2026-01-01T00:00:00.000Z',
    shortDescription: '',
    description: '',
    assetId: 'asset-id',
    coachId: 'coach-id',
    sets: [],
    duration: 600,
    level: 'Intermediate',
    ...overrides,
  } as TonalWorkout;
}

function tonalClient(methods: Record<string, unknown>): TonalClient {
  return methods as unknown as TonalClient;
}

const BENCH_MOVEMENT = {
  id: 'bench',
  name: 'Bench Press',
  countReps: true,
} as TonalMovement;

test('name lookup preserves complete pagination and caps an always-full response', async () => {
  const exactlyOnePage = Array.from({ length: 100 }, (_, index) =>
    workout(`exact-${index}`, `Workout ${index}`)
  );
  const exactOffsets: number[] = [];
  const exactClient = tonalClient({
    getUserWorkouts: async (offset: number, limit: number) => {
      exactOffsets.push(offset);
      return exactlyOnePage.slice(offset, offset + limit);
    },
  });
  assert.deepEqual(await findWorkoutByName(exactClient, 'missing'), []);
  assert.deepEqual(exactOffsets, [0, 100]);

  const manyWorkouts = Array.from({ length: 250 }, (_, index) =>
    workout(
      `many-${index}`,
      index === 20 || index === 220 ? 'Duplicate' : `Workout ${index}`
    )
  );
  const manyOffsets: number[] = [];
  const manyClient = tonalClient({
    getUserWorkouts: async (offset: number, limit: number) => {
      manyOffsets.push(offset);
      return manyWorkouts.slice(offset, offset + limit);
    },
  });
  assert.deepEqual(
    (await findWorkoutByName(manyClient, 'duplicate')).map(({ id }) => id),
    ['many-20', 'many-220']
  );
  assert.deepEqual(manyOffsets, [0, 100, 200]);

  let emptyCalls = 0;
  const emptyClient = tonalClient({
    getUserWorkouts: async () => {
      emptyCalls++;
      return [];
    },
  });
  assert.deepEqual(await findWorkoutByName(emptyClient, 'missing'), []);
  assert.equal(emptyCalls, 1);

  const cachedFullPage = Array.from({ length: 100 }, (_, index) =>
    workout(`cached-${index}`, `Cached ${index}`)
  );
  let pathologicalCalls = 0;
  const pathologicalClient = tonalClient({
    getUserWorkouts: async () => {
      pathologicalCalls++;
      if (pathologicalCalls > 50) {
        throw new Error('Synthetic request budget exceeded');
      }
      return cachedFullPage;
    },
  });
  await assert.rejects(
    () => findWorkoutByName(pathologicalClient, 'missing'),
    /Workout lookup exceeded pagination limit of 50 pages/
  );
  assert.equal(pathologicalCalls, 50);
});

test('update_workout forwards the fetched short description', async () => {
  const existingWorkout = workout('workout-id', 'Existing Workout', {
    shortDescription: 'Keep this app-created summary',
    description: 'Long description',
  });
  let submittedPayload: Record<string, unknown> | undefined;
  const client = tonalClient({
    getUserWorkouts: async () => [existingWorkout],
    getWorkoutById: async () => existingWorkout,
    getMovements: async () => [BENCH_MOVEMENT],
    updateWorkout: async (payload: Record<string, unknown>) => {
      submittedPayload = payload;
      return workout('workout-id', String(payload.title), {
        shortDescription: existingWorkout.shortDescription,
        description: String(payload.description),
        sets: payload.sets as TonalWorkoutEstimateSet[] as TonalWorkout['sets'],
      });
    },
  });

  const response = await updateWorkout(client, {
    workoutName: 'Existing Workout',
    exercises: [{ movementName: 'Bench Press', sets: 1, reps: 5 }],
  });

  assert.equal(response.isError, undefined);
  assert.equal(
    submittedPayload?.shortDescription,
    'Keep this app-created summary'
  );
});

test('an existing workout deletion preview succeeds without deleting', async () => {
  const existingWorkout = workout('preview-id', 'Preview Me');
  let deleteCalls = 0;
  const client = tonalClient({
    getUserWorkouts: async () => [existingWorkout],
    getWorkoutById: async () => existingWorkout,
    deleteWorkout: async () => {
      deleteCalls++;
    },
  });

  const preview = await deleteCustomWorkout(client, {
    workoutName: 'Preview Me',
    confirm: false,
  });
  assert.equal(preview.isError, undefined);
  assert.equal(deleteCalls, 0);

  const missing = await deleteCustomWorkout(
    tonalClient({ getUserWorkouts: async () => [] }),
    { workoutName: 'Does Not Exist', confirm: false }
  );
  assert.equal(missing.isError, true);
});

test('custom workout details render stored 1-based block headings unchanged', async () => {
  const storedSets: TonalWorkoutEstimateSet[] = [1, 2].map((blockNumber) => ({
    blockStart: true,
    movementId: 'bench',
    prescribedReps: 5,
    repetition: 1,
    repetitionTotal: 1,
    blockNumber,
    burnout: false,
    spotter: false,
    eccentric: false,
    chains: false,
    flex: false,
    warmUp: false,
    weightPercentage: 50,
    setGroup: 1,
    round: 1,
    description: '',
    dropSet: false,
  }));
  const detailedWorkout = workout('stored-blocks', 'Stored Blocks', {
    sets: storedSets as TonalWorkout['sets'],
  });
  const client = tonalClient({
    getUserWorkouts: async () => [detailedWorkout],
    getWorkoutById: async () => detailedWorkout,
    getMovements: async () => [BENCH_MOVEMENT],
  });

  const response = await getCustomWorkoutDetails(client, {
    workoutName: 'Stored Blocks',
  });

  assert.equal(response.isError, undefined);
  const content = response.content[0];
  assert.ok(content && content.type === 'text');
  assert.deepEqual(content.text.match(/^### Block \d+$/gm), [
    '### Block 1',
    '### Block 2',
  ]);
});

test('custom workout details render all training modes including spotter, eccentric, chains, and flex', async () => {
  const modeSet: TonalWorkoutEstimateSet = {
    blockStart: true,
    movementId: 'bench',
    prescribedReps: 8,
    repetition: 1,
    repetitionTotal: 1,
    blockNumber: 1,
    burnout: true,
    spotter: true,
    eccentric: true,
    chains: true,
    flex: true,
    warmUp: false,
    weightPercentage: 80,
    setGroup: 1,
    round: 1,
    description: '',
    dropSet: false,
  };
  const detailedWorkout = workout('mode-workout', 'Modes Workout', {
    sets: [modeSet] as TonalWorkout['sets'],
  });
  const client = tonalClient({
    getUserWorkouts: async () => [detailedWorkout],
    getWorkoutById: async () => detailedWorkout,
    getMovements: async () => [BENCH_MOVEMENT],
  });

  const text = responseText(await getCustomWorkoutDetails(client, { workoutName: 'Modes Workout' }));
  for (const label of ['(Burnout)', '(Spotter)', '(Eccentric)', '(Chains)', '(Smart Flex)']) {
    assert.ok(text.includes(label), `expected ${label} in details output`);
  }
});

function responseText(response: { content: Array<{ type: string; text?: string }> }): string {
  const [content] = response.content;
  assert.ok(content && content.type === 'text' && typeof content.text === 'string');
  return content.text;
}

test('workouts sharing a name stay reachable by workoutId', async () => {
  const first = workout('dup-1', 'Same Name', { sets: [{}, {}] as TonalWorkout['sets'] });
  const second = workout('dup-2', 'Same Name', { sets: [{}, {}, {}] as TonalWorkout['sets'] });
  const deleted: string[] = [];
  const client = tonalClient({
    getUserWorkouts: async () => [first, second],
    getWorkoutById: async (id: string) => (id === first.id ? first : second),
    deleteWorkout: async (id: string) => {
      deleted.push(id);
    },
  });

  const ambiguous = await deleteCustomWorkout(client, { workoutName: 'Same Name', confirm: true });
  assert.equal(ambiguous.isError, true);
  assert.match(responseText(ambiguous), /workoutId: dup-1/);
  assert.match(responseText(ambiguous), /workoutId: dup-2/);
  assert.match(responseText(ambiguous), /Pass workoutId/);

  // The preview reports the full workout's sets, which the list payload doesn't carry.
  const preview = await deleteCustomWorkout(client, { workoutId: 'dup-2', confirm: false });
  assert.match(responseText(preview), /\*\*Sets\*\*: 3/);

  const mismatched = await deleteCustomWorkout(client, {
    workoutId: 'dup-2',
    workoutName: 'Other Workout',
    confirm: true,
  });
  assert.equal(mismatched.isError, true);

  const unknown = await deleteCustomWorkout(client, { workoutId: 'nope', confirm: true });
  assert.equal(unknown.isError, true);
  assert.deepEqual(deleted, []);

  const removed = await deleteCustomWorkout(client, { workoutId: 'dup-2', confirm: true });
  assert.equal(removed.isError, undefined);
  assert.deepEqual(deleted, ['dup-2']);
});

test('create_workout and a rename refuse a title another custom workout uses', async () => {
  const existing = workout('taken-id', 'Leg Day');
  const own = workout('own-id', 'Push Day');
  let created = false;
  let updatedTitle: unknown;
  const client = tonalClient({
    getUserWorkouts: async () => [existing, own],
    getWorkoutById: async () => own,
    getMovements: async () => [BENCH_MOVEMENT],
    createWorkout: async () => {
      created = true;
    },
    updateWorkout: async (payload: Record<string, unknown>) => {
      updatedTitle = payload.title;
      return workout('own-id', String(payload.title));
    },
  });
  const exercises = [{ movementName: 'Bench Press', sets: 1, reps: 5 }];

  const duplicate = await createWorkout(client, { title: ' leg day ', exercises });
  assert.equal(duplicate.isError, true);
  assert.match(responseText(duplicate), /already exists/);
  assert.equal(created, false);

  const renameOntoOther = await updateWorkout(client, { workoutName: 'Push Day', title: 'Leg Day', exercises });
  assert.equal(renameOntoOther.isError, true);
  assert.equal(updatedTitle, undefined);

  // Keeping (or recasing) the workout's own title is not a conflict.
  const recased = await updateWorkout(client, { workoutName: 'Push Day', title: 'PUSH DAY', exercises });
  assert.equal(recased.isError, undefined);
  assert.equal(updatedTitle, 'PUSH DAY');
});
