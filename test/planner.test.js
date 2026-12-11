import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Database } from '@relate/relate';
import { planRecast, readQueries } from '../src/planner.js';
import { production } from '../src/production.js';

function fixture() {
  return {
    performers: [
      { id: 'a', name: 'Ada' }, { id: 'b', name: 'Bea' },
      { id: 'c', name: 'Cleo' }, { id: 'd', name: 'Devin' },
    ],
    roles: [
      { id: 'lead', name: 'Lead', primaryPerformerId: 'a', changeSeconds: 20 },
      { id: 'swing', name: 'Swing', primaryPerformerId: 'b', changeSeconds: 30 },
      { id: 'usher', name: 'Usher', primaryPerformerId: 'c', changeSeconds: 40 },
    ],
    cues: [
      { id: 'intro', roleId: 'lead', start: 0, end: 60 },
      { id: 'scene', roleId: 'swing', start: 30, end: 120 },
      { id: 'exit', roleId: 'usher', start: 190, end: 230 },
    ],
    clearances: [
      { performerId: 'b', roleId: 'lead', rehearsal: 'Run 12', when: '2026-12-03' },
      { performerId: 'c', roleId: 'swing', rehearsal: 'Run 13', when: '2026-12-05' },
    ],
  };
}

function graph(rows) {
  return {
    async query(statement) {
      const entry = Object.entries(readQueries).find(([, query]) => query === statement);
      assert.ok(entry, 'planner must read the graph using a declared query');
      return structuredClone(rows[entry[0]]);
    },
  };
}

test('a cleared cover can require a second recast when cue windows overlap', async () => {
  const rows = fixture();
  const { result, clearances } = await planRecast(graph(rows), { absentPerformerIds: ['a'] });

  assert.equal(result.status, 'feasible');
  assert.deepEqual(result.changes, [
    { roleId: 'lead', fromPerformerId: 'a', toPerformerId: 'b' },
    { roleId: 'swing', fromPerformerId: 'b', toPerformerId: 'c' },
  ]);
  assert.equal(result.minimumSlackSeconds, 30);
  assert.equal(result.rejected[0].conflicts[0].kind, 'overlap');
  assert.equal(result.rejected[0].conflicts[0].overlapSeconds, 30);
  assert.equal(result.assignments[0].rehearsal, 'Run 12');
  assert.equal(clearances[0].path, 'Bea → CLEARED_FOR → Lead');
});

test('reports a measured wardrobe shortfall after a cue is shifted', async () => {
  const rows = fixture();
  const { result, cues } = await planRecast(graph(rows), {
    absentPerformerIds: ['a'],
    shiftSecondsByCue: { exit: -45 },
  });

  assert.equal(result.status, 'blocked');
  assert.equal(result.reason.code, 'cue-conflict');
  assert.deepEqual(result.assignments, []);
  assert.deepEqual(result.conflicts[0], {
    performerId: 'c', fromRoleId: 'swing', toRoleId: 'usher',
    fromCueId: 'scene', toCueId: 'exit', fromEnd: 120, toStart: 145,
    gapSeconds: 25, requiredSeconds: 40, slackSeconds: -15,
    kind: 'wardrobe', shortfallSeconds: 15, overlapSeconds: 0,
  });
  assert.equal(cues.find(cue => cue.id === 'exit').originalStart, 190);
  assert.equal(rows.cues.find(cue => cue.id === 'exit').start, 190);
});

test('an exact wardrobe fit can run, with zero slack', async () => {
  const { result } = await planRecast(graph(fixture()), {
    absentPerformerIds: ['a'],
    shiftSecondsByCue: { exit: -30 },
  });
  assert.equal(result.status, 'feasible');
  assert.equal(result.minimumSlackSeconds, 0);
});

test('a present performer without a clearance cannot cover an unfilled role', async () => {
  const { result } = await planRecast(graph(fixture()), { absentPerformerIds: ['c'] });
  assert.equal(result.status, 'blocked');
  assert.equal(result.reason.code, 'no-clearance');
  assert.deepEqual(result.shortages, [{
    roleId: 'usher', performerIds: ['c'], absentPerformerIds: ['c'],
  }]);
  assert.equal(result.evaluatedAssignments, 0);
});

test('keeps the cast with fewer changes even when a wider recast gives more slack', async () => {
  const rows = fixture();
  rows.cues[1].start = 100;
  rows.clearances.push({ performerId: 'd', roleId: 'swing' });
  const { result } = await planRecast(graph(rows), { absentPerformerIds: ['a'] });
  assert.equal(result.changes.length, 1);
  assert.equal(result.minimumSlackSeconds, 10);
});

test('prefers a wider margin, then stable performer IDs for ties', async () => {
  const rows = fixture();
  rows.cues[1].start = 100;
  rows.clearances.push({ performerId: 'c', roleId: 'lead' });
  let view = await planRecast(graph(rows), { absentPerformerIds: ['a'] });
  assert.equal(view.result.assignments[0].performerId, 'c');

  rows.clearances.push({ performerId: 'd', roleId: 'lead' });
  rows.roles[2].primaryPerformerId = 'd';
  rows.cues[2].start = 100;
  view = await planRecast(graph(rows), { absentPerformerIds: ['a'] });
  assert.equal(view.result.assignments[0].performerId, 'c');
  for (const list of Object.values(rows)) list.reverse();
  const reversed = await planRecast(graph(rows), { absentPerformerIds: ['a'] });
  assert.deepEqual(view.result, reversed.result);
});

test('rejects timeline changes that refer to unknown cues', async () => {
  await assert.rejects(
    planRecast(graph(fixture()), { shiftSecondsByCue: { typo: 5 } }),
    /Invalid cue shift for typo/,
  );
});

test('the persisted Relate store returns the three demo decisions', async t => {
  const path = fileURLToPath(new URL('../data/production.rl', import.meta.url));
  const database = Database.open(path, { readOnly: true });
  const connection = database.connect();
  t.after(() => {
    connection.close();
    database.close();
  });
  const db = { query: (statement, params) => connection.query(statement, params).rows };
  const outputs = new Map();

  for (const scenario of production.scenarios) {
    outputs.set(scenario.id, await planRecast(db, scenario));
  }

  const cascade = outputs.get('cascade').result;
  assert.equal(cascade.status, 'feasible');
  assert.deepEqual(Object.fromEntries(cascade.assignments.map(({ roleId, performerId }) =>
    [roleId, performerId])), production.scenarios[0].expected.assignment);
  assert.ok(cascade.assignments.find(assignment => assignment.roleId === 'iris').cueIds.includes('iris-car'));
  assert.equal(cascade.minimumSlackSeconds, 10);

  const tight = outputs.get('quick-change').result;
  assert.equal(tight.status, 'blocked');
  assert.equal(tight.conflicts[0].performerId, 'noor');
  assert.equal(tight.conflicts[0].gapSeconds, 38);
  assert.equal(tight.conflicts[0].requiredSeconds, 60);
  assert.equal(outputs.get('no-cover').result.shortages[0].roleId, 'bellkeeper');
});
