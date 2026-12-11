/** Fictional cue sheet and cover clearances for one performance. */
export const production = {
  title: 'The Last Train at Lantern Bay',
  description: 'A stationmaster has one night to reunite a lost passenger with a delayed train.',
  scenes: [
    { name: 'The Night Route', start: 0, end: 92 },
    { name: 'The Bell Ledger', start: 92, end: 235 },
    { name: 'Platform Three', start: 235, end: 355 },
    { name: 'The Locked Car', start: 355, end: 500 },
    { name: 'First Light', start: 500, end: 640 },
  ],
  roles: [
    {
      id: 'iris',
      name: 'Iris',
      originalPerformerId: 'maya',
      changeSeconds: 50,
      description: 'The stationmaster holds the last train while the crew searches the platform.',
    },
    {
      id: 'bram',
      name: 'Bram',
      originalPerformerId: 'milo',
      changeSeconds: 60,
      description: 'The conductor carries the lockbox. Wardrobe allows 60 seconds for his coat, cap and satchel.',
    },
    {
      id: 'kit',
      name: 'Kit',
      originalPerformerId: 'noor',
      changeSeconds: 35,
      description: 'The platform porter checks the signal and brings the luggage aboard.',
    },
    {
      id: 'wren',
      name: 'Wren',
      originalPerformerId: 'lou',
      changeSeconds: 30,
      description: 'The passenger is the only one who knows what was left in the locked car.',
    },
    {
      id: 'bellkeeper',
      name: 'The Bellkeeper',
      originalPerformerId: 'tessa',
      changeSeconds: 45,
      description: 'The Bellkeeper rings the arrival and departure cues in sight of the audience.',
    },
  ],
  performers: [
    { id: 'maya', name: 'Maya Chen', initials: 'MC' },
    { id: 'milo', name: 'Milo Voss', initials: 'MV' },
    { id: 'noor', name: 'Noor Calder', initials: 'NC' },
    { id: 'lou', name: 'Lou Sato', initials: 'LS' },
    { id: 'tessa', name: 'Tessa Hart', initials: 'TH' },
    { id: 'rory', name: 'Rory Vale', initials: 'RV' },
  ],
  cues: [
    {
      id: 'iris-arrival', name: 'Hold the train', roleId: 'iris',
      start: 0, end: 52, location: 'Ticket desk', scene: 'The Night Route',
    },
    {
      id: 'wren-ticket', name: 'Present the torn ticket', roleId: 'wren',
      start: 15, end: 65, location: 'Ticket desk', scene: 'The Night Route',
    },
    {
      id: 'bell-arrival', name: 'Ring the arrival', roleId: 'bellkeeper',
      start: 60, end: 72, location: 'Bell tower', scene: 'The Night Route',
    },
    {
      id: 'bram-ledger', name: 'Open the manifest', roleId: 'bram',
      start: 115, end: 156, location: 'Conductor’s office', scene: 'The Bell Ledger',
    },
    {
      id: 'iris-order', name: 'Send the search party', roleId: 'iris',
      start: 207, end: 218, location: 'Conductor’s office', scene: 'The Bell Ledger',
    },
    {
      id: 'kit-platform-check', name: 'Check the platform signal', roleId: 'kit',
      start: 247, end: 307, location: 'Platform three', scene: 'Platform Three',
    },
    {
      id: 'wren-trunk', name: 'Recognize the trunk', roleId: 'wren',
      start: 266, end: 330, location: 'Platform three', scene: 'Platform Three',
    },
    {
      id: 'bell-warning', name: 'Ring the warning', roleId: 'bellkeeper',
      start: 325, end: 341, location: 'Bell tower', scene: 'Platform Three',
    },
    {
      id: 'iris-car', name: 'Question the passenger', roleId: 'iris',
      start: 365, end: 435, location: 'Service corridor', scene: 'The Locked Car',
    },
    {
      id: 'bram-lockbox', name: 'Carry in the lockbox', roleId: 'bram',
      start: 377, end: 420, location: 'Carriage door', scene: 'The Locked Car',
    },
    {
      id: 'wren-key', name: 'Return the missing key', roleId: 'wren',
      start: 430, end: 470, location: 'Carriage door', scene: 'The Locked Car',
    },
    {
      id: 'kit-bags', name: 'Load the last bags', roleId: 'kit',
      start: 530, end: 562, location: 'Platform three', scene: 'First Light',
    },
    {
      id: 'iris-departure', name: 'Release the train', roleId: 'iris',
      start: 551, end: 628, location: 'Platform three', scene: 'First Light',
    },
    {
      id: 'wren-boards', name: 'Board the train', roleId: 'wren',
      start: 567, end: 626, location: 'Carriage door', scene: 'First Light',
    },
    {
      id: 'bell-departure', name: 'Ring the departure', roleId: 'bellkeeper',
      start: 593, end: 630, location: 'Bell tower', scene: 'First Light',
    },
  ],
  clearances: [
    { performerId: 'maya', roleId: 'iris', rehearsal: 'Full dress rehearsal', when: '2026-12-08' },
    { performerId: 'milo', roleId: 'bram', rehearsal: 'Full dress rehearsal', when: '2026-12-08' },
    { performerId: 'noor', roleId: 'kit', rehearsal: 'Full dress rehearsal', when: '2026-12-08' },
    { performerId: 'lou', roleId: 'wren', rehearsal: 'Full dress rehearsal', when: '2026-12-08' },
    { performerId: 'tessa', roleId: 'bellkeeper', rehearsal: 'Full dress rehearsal', when: '2026-12-08' },
    { performerId: 'milo', roleId: 'iris', rehearsal: 'Iris cover run', when: '2026-12-09' },
    { performerId: 'noor', roleId: 'bram', rehearsal: 'Bram cover run', when: '2026-12-09' },
    { performerId: 'rory', roleId: 'wren', rehearsal: 'Wren standby run', when: '2026-12-09' },
  ],
  scenarios: [
    {
      id: 'cascade',
      title: 'The lead calls out',
      brief: 'Maya is out. Milo has rehearsed Iris, but Bram still needs someone at the carriage door.',
      absentPerformerIds: ['maya'],
      shiftSecondsByCue: {},
      expected: {
        status: 'ready',
        assignment: { iris: 'milo', bram: 'noor', kit: 'noor', wren: 'lou', bellkeeper: 'tessa' },
        changedRoleIds: ['iris', 'bram'],
        directCoverConflict: { performerId: 'milo', cueIds: ['iris-car', 'bram-lockbox'] },
      },
    },
    {
      id: 'quick-change',
      title: 'Thirty-eight seconds to change',
      brief: 'Maya is out and the platform signal cue runs 32 seconds later. Noor still has to cross into Bram’s coat.',
      absentPerformerIds: ['maya'],
      shiftSecondsByCue: { 'kit-platform-check': 32 },
      expected: {
        status: 'hold',
        reason: 'quick-change',
        performerId: 'noor',
        cueIds: ['kit-platform-check', 'bram-lockbox'],
        availableSeconds: 38,
        requiredSeconds: 60,
      },
    },
    {
      id: 'no-cover',
      title: 'The Bellkeeper calls out',
      brief: 'Tessa is out. The departure bell stays in the show and nobody else has rehearsed the track.',
      absentPerformerIds: ['tessa'],
      shiftSecondsByCue: {},
      expected: { status: 'hold', reason: 'no-clearance', roleId: 'bellkeeper' },
    },
  ],
};

export const productionStatements = [
  ...production.performers.map(({ id, name, initials }) => ({
    statement: 'CREATE (:Performer {id: $id, name: $name, initials: $initials})',
    params: { id, name, initials },
  })),
  ...production.roles.map(({ id, name, changeSeconds, description }) => ({
    statement: 'CREATE (:Role {id: $id, name: $name, changeSeconds: $changeSeconds, description: $description})',
    params: { id, name, changeSeconds, description },
  })),
  ...production.cues.map(({ id, name, start, end, scene, location }) => ({
    statement: 'CREATE (:Cue {id: $id, name: $name, start: $start, end: $end, scene: $scene, location: $location})',
    params: { id, name, start, end, scene, location },
  })),
  ...production.roles.map(({ id: roleId, originalPerformerId: performerId }) => ({
    statement: `
      MATCH (performer:Performer {id: $performerId}), (role:Role {id: $roleId})
      CREATE (performer)-[:BOOKED_AS]->(role)
    `,
    params: { performerId, roleId },
  })),
  ...production.clearances.map(({ performerId, roleId, rehearsal, when }) => ({
    statement: `
      MATCH (performer:Performer {id: $performerId}), (role:Role {id: $roleId})
      CREATE (performer)-[:CLEARED_FOR {rehearsal: $rehearsal, when: $when}]->(role)
    `,
    params: { performerId, roleId, rehearsal, when },
  })),
  ...production.cues.map(({ id: cueId, roleId }) => ({
    statement: `
      MATCH (role:Role {id: $roleId}), (cue:Cue {id: $cueId})
      CREATE (role)-[:HAS_CUE]->(cue)
    `,
    params: { roleId, cueId },
  })),
];
