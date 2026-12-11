export const readQueries = Object.freeze({
  performers: `MATCH (performer:Performer)
RETURN performer.id AS id, performer.name AS name, performer.initials AS initials`,

  roles: `MATCH (role:Role)
OPTIONAL MATCH (performer:Performer)-[:BOOKED_AS]->(role)
RETURN role.id AS id, role.name AS name, role.description AS description,
       role.changeSeconds AS changeSeconds, performer.id AS primaryPerformerId`,

  cues: `MATCH (role:Role)-[:HAS_CUE]->(cue:Cue)
RETURN role.id AS roleId, cue.id AS id, cue.name AS name, cue.scene AS scene,
       cue.location AS location, cue.\`start\` AS \`start\`, cue.\`end\` AS \`end\``,

  clearances: `MATCH (performer:Performer)-[clearance:CLEARED_FOR]->(role:Role)-[:HAS_CUE]->(cue:Cue)
RETURN performer.id AS performerId, role.id AS roleId,
       clearance.rehearsal AS rehearsal, clearance.\`when\` AS \`when\`, collect(cue.id) AS cueIds`,
});

function compareIds(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

const byId = (a, b) => compareIds(a.id, b.id);

function indexById(rows, type) {
  const index = new Map(rows.map(row => [row.id, row]));
  if (index.size !== rows.length || rows.some(row => typeof row.id !== 'string' || !row.id)) {
    throw new Error(`Relate returned missing or duplicate ${type} IDs.`);
  }
  return index;
}

function applyCueShifts(cues, shifts) {
  const cueIds = indexById(cues, 'cue');
  for (const [id, shift] of Object.entries(shifts)) {
    if (!cueIds.has(id) || !Number.isSafeInteger(shift)) {
      throw new Error(`Invalid cue shift for ${id}.`);
    }
  }
  return cues.map(cue => {
    const shiftSeconds = shifts[cue.id] ?? 0;
    const { start: originalStart, end: originalEnd } = cue;
    const start = originalStart + shiftSeconds;
    const end = originalEnd + shiftSeconds;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= end) {
      throw new Error(`Invalid time window for cue ${cue.id}.`);
    }
    return { ...cue, originalStart, originalEnd, shiftSeconds, start, end };
  }).sort((a, b) => a.start - b.start || a.end - b.end || byId(a, b));
}

function eligiblePerformers(role, performers, clearances, absent) {
  const evidence = new Map(clearances
    .filter(clearance => clearance.roleId === role.id)
    .map(clearance => [clearance.performerId, clearance]));
  const eligible = performers.filter(performer =>
    performer.id === role.primaryPerformerId || evidence.has(performer.id));
  const available = eligible.filter(performer => !absent.has(performer.id)).map(performer => {
    const isPrimary = performer.id === role.primaryPerformerId;
    const clearance = evidence.get(performer.id);
    return {
      roleId: role.id,
      performerId: performer.id,
      basis: isPrimary ? 'booking' : 'clearance',
      path: `${performer.name} → ${isPrimary ? 'BOOKED_AS' : 'CLEARED_FOR'} → ${role.name}`,
      rehearsal: clearance?.rehearsal ?? null,
      when: clearance?.when ?? null,
      cueIds: clearance?.cueIds ?? [],
    };
  });
  return { eligible, available };
}

function evaluateTimeline(assignments, cues, rolesById) {
  const assignmentsByRole = new Map(assignments.map(assignment => [assignment.roleId, assignment]));
  const previousByPerformer = new Map();
  const transitions = [];
  const conflicts = [];

  for (const cue of cues) {
    const { performerId } = assignmentsByRole.get(cue.roleId);
    const previous = previousByPerformer.get(performerId);
    previousByPerformer.set(performerId, cue);
    if (!previous) continue;

    const changingRoles = previous.roleId !== cue.roleId;
    const requiredSeconds = changingRoles ? rolesById.get(cue.roleId).changeSeconds : 0;
    const gapSeconds = cue.start - previous.end;
    const slackSeconds = gapSeconds - requiredSeconds;
    const transition = {
      performerId,
      fromRoleId: previous.roleId,
      toRoleId: cue.roleId,
      fromCueId: previous.id,
      toCueId: cue.id,
      fromEnd: previous.end,
      toStart: cue.start,
      gapSeconds,
      requiredSeconds,
      slackSeconds,
    };

    if (changingRoles) transitions.push(transition);
    if (slackSeconds < 0) {
      conflicts.push({
        ...transition,
        kind: gapSeconds < 0 ? 'overlap' : 'wardrobe',
        shortfallSeconds: -slackSeconds,
        overlapSeconds: Math.max(0, Math.min(previous.end, cue.end) - cue.start),
      });
    }
  }

  const minimumSlackSeconds = transitions.length
    ? Math.min(...transitions.map(transition => transition.slackSeconds))
    : null;
  return { transitions, conflicts, minimumSlackSeconds };
}

function comparePlans(a, b) {
  const changes = a.changes.length - b.changes.length;
  if (changes) return changes;

  const aSlack = a.minimumSlackSeconds ?? Infinity;
  const bSlack = b.minimumSlackSeconds ?? Infinity;
  if (aSlack !== bSlack) return aSlack > bSlack ? -1 : 1;
  return compareIds(a.tieKey, b.tieKey);
}

function compareRejected(a, b) {
  const shortfall = plan => plan.conflicts.reduce((total, conflict) => total + conflict.shortfallSeconds, 0);
  return a.conflicts.length - b.conflicts.length
    || shortfall(a) - shortfall(b)
    || comparePlans(a, b);
}

function searchAssignments(roles, options, cues, rolesById) {
  let best = null;
  let evaluatedAssignments = 0;
  const rejected = [];
  const assignments = [];

  function visit(roleIndex) {
    if (roleIndex < roles.length) {
      for (const assignment of options[roleIndex]) {
        assignments.push(assignment);
        visit(roleIndex + 1);
        assignments.pop();
      }
      return;
    }

    evaluatedAssignments++;
    const changes = assignments.flatMap(assignment => {
      const fromPerformerId = rolesById.get(assignment.roleId).primaryPerformerId;
      const { roleId, performerId: toPerformerId } = assignment;
      return fromPerformerId === toPerformerId ? [] : [{ roleId, fromPerformerId, toPerformerId }];
    });
    const candidate = {
      assignments: [...assignments],
      changes,
      tieKey: JSON.stringify(assignments.map(assignment => assignment.performerId)),
      ...evaluateTimeline(assignments, cues, rolesById),
    };
    if (candidate.conflicts.length) {
      rejected.push(candidate);
      rejected.sort(compareRejected);
      if (rejected.length > 3) rejected.pop();
    } else if (!best || comparePlans(candidate, best) < 0) {
      best = candidate;
    }
  }

  visit(0);
  return { best, rejected, evaluatedAssignments };
}

function removeTieKey({ tieKey, ...plan }) {
  return plan;
}

/** Read one production from Relate and evaluate the scenario without modifying the graph. */
export async function planRecast(db, scenario) {
  const [performerRows, roleRows, cueRows, clearanceRows] = await Promise.all([
    db.query(readQueries.performers, {}),
    db.query(readQueries.roles, {}),
    db.query(readQueries.cues, {}),
    db.query(readQueries.clearances, {}),
  ]);
  const performers = [...performerRows].sort(byId);
  const roles = [...roleRows].sort(byId);
  const performersById = indexById(performers, 'performer');
  const rolesById = indexById(roles, 'role');
  const cues = applyCueShifts(cueRows, scenario.shiftSecondsByCue ?? {});
  const absent = new Set(scenario.absentPerformerIds ?? []);

  if (!roles.length || !cues.length) throw new Error('The Relate production graph is empty.');
  for (const role of roles) {
    if (!performersById.has(role.primaryPerformerId) || !Number.isSafeInteger(role.changeSeconds)
        || role.changeSeconds < 0 || !cues.some(cue => cue.roleId === role.id)) {
      throw new Error(`Role ${role.id} has an incomplete booking or cue schedule in Relate.`);
    }
  }
  for (const id of absent) {
    if (!performersById.has(id)) throw new Error(`Unknown absent performer ${id}.`);
  }

  const clearances = clearanceRows.map(clearance => ({
    ...clearance,
    cueIds: [...(clearance.cueIds ?? [])].sort(compareIds),
    path: `${performersById.get(clearance.performerId).name} → CLEARED_FOR → ${rolesById.get(clearance.roleId).name}`,
  })).sort((a, b) => compareIds(a.roleId, b.roleId) || compareIds(a.performerId, b.performerId)
    || compareIds(a.when ?? '', b.when ?? '') || compareIds(a.rehearsal ?? '', b.rehearsal ?? ''));
  const candidates = roles.map(role => eligiblePerformers(role, performers, clearances, absent));
  const shortages = candidates.flatMap(({ eligible, available }, index) => available.length ? [] : [{
    roleId: roles[index].id,
    performerIds: eligible.map(performer => performer.id),
    absentPerformerIds: eligible.filter(performer => absent.has(performer.id)).map(performer => performer.id),
  }]);

  const search = shortages.length ? { best: null, rejected: [], evaluatedAssignments: 0 }
    : searchAssignments(roles, candidates.map(candidate => candidate.available), cues, rolesById);
  const { best, rejected, evaluatedAssignments } = search;
  const reason = shortages.length
    ? { code: 'no-clearance', message: 'At least one role has no available cleared performer.' }
    : best ? null : { code: 'cue-conflict', message: 'Every cleared cast has a cue or wardrobe conflict.' };

  return {
    roles,
    performers,
    cues,
    clearances,
    result: {
      status: best ? 'feasible' : 'blocked',
      assignments: best?.assignments ?? [],
      changes: best?.changes ?? [],
      transitions: best?.transitions ?? [],
      conflicts: best ? [] : rejected[0]?.conflicts ?? [],
      minimumSlackSeconds: best?.minimumSlackSeconds ?? null,
      rejected: rejected.map(removeTieKey),
      shortages,
      evaluatedAssignments,
      reason,
    },
  };
}
