import { planRecast } from './planner.js';
import { production } from './production.js';
import { openRelate } from './relate-client.js';

const byId = (id) => document.getElementById(id);
const make = (tag, text, className) => {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (className) item.className = className;
  return item;
};

const scenarioList = byId('scenario-list');
const castSelect = byId('cast-select');
const runButton = byId('run-plan');
const delayControl = byId('cue-delay');
const delayCue = 'kit-platform-check';
const performerNames = new Map(production.performers.map(({ id, name }) => [id, name]));

let database;
let scenario;
let revision = 0;

function timecode(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function clearResult() {
  revision += 1;
  byId('result').hidden = true;
  byId('ready-panel').hidden = false;
  byId('error').hidden = true;
  byId('status').textContent = '';
  runButton.textContent = 'Find a recast';
  runButton.disabled = !database;
}

function selectScenario(next, custom = false) {
  scenario = next;
  for (const button of scenarioList.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.case === next.id));
  }
  if (!custom) castSelect.value = '';
  const names = next.absentPerformerIds.map((id) => performerNames.get(id)).join(', ');
  byId('case-label').textContent = 'Unavailable · ' + names;
  byId('case-title').textContent = next.title;
  byId('case-brief').textContent = next.brief;

  byId('cue-adjustment').hidden = !['cascade', 'quick-change'].includes(next.id);
  delayControl.value = next.shiftSecondsByCue[delayCue] || 0;
  byId('cue-delay-value').textContent = delayControl.value + 's';
  clearResult();
}

function setupChoices() {
  byId('show-title').textContent = production.title;
  byId('scene-count').textContent = production.scenes.length;
  byId('role-count').textContent = production.roles.length;
  byId('cast-count').textContent = production.performers.length;

  for (const entry of production.scenarios) {
    const button = make('button', undefined, 'scenario-button');
    button.type = 'button';
    button.dataset.case = entry.id;
    const names = entry.absentPerformerIds.map((id) => performerNames.get(id)).join(', ');
    button.append(make('strong', entry.title), make('small', names + ' unavailable'));
    button.addEventListener('click', () => selectScenario(entry));
    scenarioList.append(button);
  }
  for (const performer of production.performers) {
    const option = make('option', performer.name);
    option.value = performer.id;
    castSelect.append(option);
  }
  castSelect.addEventListener('change', () => {
    if (!castSelect.value) {
      selectScenario(production.scenarios[0]);
      return;
    }
    selectScenario({
      id: 'custom',
      title: performerNames.get(castSelect.value) + ' calls out',
      brief: 'Check the remaining cast against tonight’s rehearsal sign-offs and cue sheet.',
      absentPerformerIds: [castSelect.value],
      shiftSecondsByCue: {},
    }, true);
  });
  delayControl.addEventListener('input', () => {
    const seconds = Number(delayControl.value);
    const preset = scenario.shiftSecondsByCue[delayCue] || 0;
    byId('cue-delay-value').textContent = seconds + 's';
    byId('case-title').textContent = seconds === preset ? scenario.title : 'Platform cue retimed';
    byId('case-brief').textContent = seconds === preset ? scenario.brief :
      'The platform signal runs ' + seconds + ' seconds later. Check the gap before Bram’s entrance.';
    clearResult();
  });
  selectScenario(production.scenarios[0]);
}

function makeLookup(data) {
  const roles = new Map(data.roles.map((role) => [role.id, role]));
  const cues = new Map(data.cues.map((cue) => [cue.id, cue]));
  const performers = new Map(data.performers.map((person) => [person.id, person.name]));
  return {
    role: (id) => roles.get(id)?.name || id,
    cue: (id) => cues.get(id),
    person: (id) => performers.get(id) || id,
  };
}

function renderDecision(data, names, selection) {
  const { result } = data;
  const ready = result.status === 'feasible';
  const changes = result.changes.length;
  const title = ready ? (changes === 0 ? 'Tonight’s cast still fits' : 'Recast ready for review') : 'Hold the curtain';
  const readyDetail = changes
    ? 'Every reassigned role has a rehearsal sign-off and a workable cue sheet.'
    : 'The current callout leaves every booked role covered.';
  const detail = ready ? readyDetail : result.reason.message;
  const state = make('div', undefined, 'decision' + (ready ? '' : ' blocked'));
  const copy = make('div');
  copy.append(make('p', ready ? 'Plan found' : 'Hold', 'kicker'), make('h3', title), make('p', detail));
  const metric = make('div', undefined, 'metric');
  const tight = result.conflicts?.find((conflict) => Number.isFinite(conflict.gapSeconds) && Number.isFinite(conflict.requiredSeconds));
  if (ready) {
    metric.append(make('strong', String(changes)), make('small', changes === 1 ? 'Role reassigned' : 'Roles reassigned'));
  } else if (tight && tight.gapSeconds >= 0) {
    metric.append(make('strong', tight.gapSeconds + 's / ' + tight.requiredSeconds + 's'), make('small', 'Available / required'));
  } else if (result.shortages.length) {
    metric.append(make('strong', '0'), make('small', 'Available cleared covers'));
  } else {
    metric.append(make('strong', tight.overlapSeconds + 's'), make('small', 'Cues overlap'));
  }
  state.append(copy, metric);
  byId('decision').replaceChildren(state);
  byId('tab-proof').textContent = ready ? 'Why this works' : 'Why we’re holding';

  const relay = byId('relay');
  relay.replaceChildren();
  relay.hidden = !ready || !changes;
  const absent = new Set(selection.absentPerformerIds);
  const changesInOrder = [...result.changes].sort((a, b) =>
    Number(absent.has(b.fromPerformerId)) - Number(absent.has(a.fromPerformerId)));
  for (const change of changesInOrder) {
    const card = make('div', undefined, 'relay-card');
    card.append(make('p', names.role(change.roleId)));
    const line = make('strong');
    line.append(make('s', names.person(change.fromPerformerId)), make('span', '→', 'relay-arrow'),
      document.createTextNode(names.person(change.toPerformerId)));
    card.append(line);
    relay.append(card);
  }
}

function renderTimeline(data, names, selection) {
  const { result, roles, cues } = data;
  const panel = byId('panel-cues');
  const ready = result.status === 'feasible';
  const heading = ready ? 'Proposed cue sheet' : 'Booked cue sheet';
  panel.replaceChildren(make('h3', heading), make('p', 'Select a cue to inspect its timing and stage location.'));
  const assignments = new Map(result.assignments.map(({ roleId, performerId }) => [roleId, performerId]));
  const absent = new Set(selection.absentPerformerIds);
  const total = Math.max(production.scenes.at(-1).end, ...cues.map((cue) => cue.end));
  const scroll = make('div', undefined, 'timeline-scroll');
  const timeline = make('div', undefined, 'timeline');
  const axis = make('div', undefined, 'axis');
  const ticks = make('div', undefined, 'ticks');
  for (const part of [0, .25, .5, .75, 1]) ticks.append(make('span', timecode(Math.round(total * part))));
  axis.append(make('span'), ticks);
  timeline.append(axis);

  const inspect = make('div', 'Cue details appear here.', 'cue-inspect');
  inspect.setAttribute('role', 'status');
  for (const role of roles) {
    const current = ready ? assignments.get(role.id) : role.primaryPerformerId;
    const changed = current !== role.primaryPerformerId;
    const row = make('div', undefined, 'timeline-row');
    const label = make('div', undefined, 'track-label');
    label.append(make('strong', role.name), make('small', names.person(current) + (absent.has(current) ? ' · out' : '')));
    const track = make('div', undefined, 'track');
    for (const cue of cues.filter((item) => item.roleId === role.id)) {
      const range = timecode(cue.start) + '–' + timecode(cue.end);
      const cueTitle = cue.name + ' · ' + range;
      const color = absent.has(current) ? ' absent' : changed ? ' changed' : '';
      const marker = make('button', cue.name, 'cue' + color);
      marker.type = 'button';
      marker.dataset.cue = cue.id;
      marker.style.left = (cue.start / total * 100) + '%';
      marker.style.width = ((cue.end - cue.start) / total * 100) + '%';
      marker.title = cueTitle;
      marker.setAttribute('aria-label', role.name + ' · ' + cueTitle);
      marker.addEventListener('click', () => {
        inspect.textContent = cueTitle + ' · ' + cue.scene + ' · ' + cue.location +
          (cue.shiftSeconds ? ' · delayed ' + cue.shiftSeconds + 's' : '');
      });
      track.append(marker);
    }
    row.append(label, track);
    timeline.append(row);
  }
  scroll.append(timeline);
  panel.append(scroll, inspect);
}

function describeConflict(conflict, names) {
  if (conflict.message) return conflict.message;
  const earlier = names.cue(conflict.fromCueId);
  const later = names.cue(conflict.toCueId);
  const pair = [earlier?.name, later?.name].filter(Boolean).join(' → ');
  const person = names.person(conflict.performerId);
  if (conflict.gapSeconds < 0) return person + ' has ' + conflict.overlapSeconds + 's of overlapping cues. ' + pair;
  return person + ' has ' + conflict.gapSeconds + 's for a ' + conflict.requiredSeconds + 's change. ' + pair;
}

function proofCard(title, detail, rejected = false) {
  const card = make('article', undefined, 'proof-card' + (rejected ? ' reject' : ''));
  card.append(make('h4', title), make('p', detail));
  return card;
}

function renderProof(data, names, selection) {
  const { result } = data;
  const panel = byId('panel-proof');
  panel.replaceChildren(make('h3', 'Rehearsal and timing checks'));
  const grid = make('div', undefined, 'proof-grid');

  for (const change of result.changes) {
    const proof = data.clearances.find((row) => row.performerId === change.toPerformerId && row.roleId === change.roleId);
    const evidence = [proof?.rehearsal, proof?.when].filter(Boolean).join(' · ');
    grid.append(proofCard(names.person(change.toPerformerId) + ' can cover ' + names.role(change.roleId), evidence));
  }

  const transitions = [...result.transitions].sort((a, b) => a.slackSeconds - b.slackSeconds);
  const tightest = transitions[0];
  if (tightest) {
    const before = names.cue(tightest.fromCueId);
    const after = names.cue(tightest.toCueId);
    grid.append(proofCard('Tightest quick change', names.person(tightest.performerId) +
      ' has ' + tightest.gapSeconds + 's for a ' + tightest.requiredSeconds + 's change. ' +
      [before?.name, after?.name].filter(Boolean).join(' → ')));
  }

  for (const shortage of result.shortages || []) {
    grid.append(proofCard('Missing cover · ' + names.role(shortage.roleId),
      'The graph has no available performer with a rehearsal sign-off for this role.', true));
  }
  const rejections = result.conflicts?.length ? result.conflicts : (result.rejected?.[0]?.conflicts || []);
  for (const conflict of rejections.slice(0, 2)) {
    grid.append(proofCard('Rejected assignment', describeConflict(conflict, names), true));
  }
  if (!grid.childElementCount) grid.append(proofCard('Cue sheet checked', 'Every booked role is covered.'));
  panel.append(grid);

  if (result.status !== 'feasible') return;
  const exportButton = make('button', 'Export cue plan', 'secondary');
  exportButton.id = 'export-plan';
  exportButton.type = 'button';
  exportButton.addEventListener('click', () => exportPlan(data, selection));
  panel.append(exportButton);
}

function exportPlan(data, selection) {
  const { result, roles, performers, cues } = data;
  const text = JSON.stringify({
    production: production.title,
    scenario: selection.title,
    database: { mode: database.mode, version: database.version },
    roles, performers, cues,
    assignments: result.assignments,
    changes: result.changes,
    transitions: result.transitions,
  }, null, 2);
  const objectUrl = URL.createObjectURL(new Blob([text + '\n'], { type: 'application/json' }));
  const link = make('a');
  link.href = objectUrl;
  link.download = 'curtain-relay-' + selection.id + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

function renderPaths(data, names, selection) {
  const panel = byId('panel-graph');
  panel.replaceChildren(make('h3', 'Paths read from Relate'),
    make('p', 'Rehearsal sign-offs connect performers to roles. Roles connect to their scheduled cues.'));
  const absent = new Set(selection.absentPerformerIds);
  const relevant = new Set(data.roles.filter((role) => absent.has(role.primaryPerformerId)).map((role) => role.id));
  for (const change of data.result.changes) relevant.add(change.roleId);
  for (const conflict of data.result.conflicts || []) {
    for (const cueId of [conflict.fromCueId, conflict.toCueId]) {
      const cue = names.cue(cueId);
      if (cue) relevant.add(cue.roleId);
    }
  }
  const rows = data.clearances.filter((row) => !relevant.size || relevant.has(row.roleId));
  for (const row of rows) {
    const lastCue = row.cueIds.map(names.cue).filter(Boolean).at(-1);
    const path = make('div', undefined, 'path');
    const person = names.person(row.performerId) + (absent.has(row.performerId) ? ' · out' : '');
    path.append(make('span', person, 'node'), make('span', 'CLEARED_FOR →', 'relation'),
      make('span', names.role(row.roleId), 'node'));
    if (lastCue) path.append(make('span', 'HAS_CUE →', 'relation'), make('span', lastCue.name, 'node'));
    panel.append(path);
  }
  if (!rows.length) panel.append(make('p', 'This role has no recorded rehearsal path.'));
}

function selectTab(id) {
  for (const button of document.querySelectorAll('[role="tab"]')) {
    const active = button.dataset.tab === id;
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
    byId(button.getAttribute('aria-controls')).hidden = !active;
  }
}

const tabs = [...document.querySelectorAll('[role="tab"]')];
for (const button of tabs) {
  button.addEventListener('click', () => selectTab(button.dataset.tab));
  button.addEventListener('keydown', (event) => {
    const offsets = { ArrowLeft: -1, ArrowRight: 1 };
    if (!(event.key in offsets)) return;
    event.preventDefault();
    const next = tabs[(tabs.indexOf(button) + offsets[event.key] + tabs.length) % tabs.length];
    selectTab(next.dataset.tab);
    next.focus();
  });
}

runButton.addEventListener('click', async () => {
  const active = ++revision;
  const selected = byId('cue-adjustment').hidden ? scenario : {
    ...scenario, shiftSecondsByCue: { ...scenario.shiftSecondsByCue, [delayCue]: Number(delayControl.value) },
  };
  runButton.disabled = true;
  runButton.textContent = 'Checking cues…';
  byId('error').hidden = true;
  byId('status').textContent = 'Reading rehearsal and cue paths from Relate.';
  try {
    const data = await planRecast(database, selected);
    if (active !== revision) return;
    const names = makeLookup(data);
      renderDecision(data, names, selected);
    renderTimeline(data, names, selected);
    renderProof(data, names, selected);
    renderPaths(data, names, selected);
    selectTab('cues');
    byId('ready-panel').hidden = true;
    byId('result').hidden = false;
    byId('status').textContent = data.result.status === 'feasible' ? 'Recast ready for review.' : 'Hold the curtain.';
  } catch (error) {
    if (active !== revision) return;
    byId('status').textContent = '';
    const alert = byId('error');
    alert.hidden = false;
    alert.textContent = error.message || 'Relate could not check the cue sheet.';
  } finally {
    if (active === revision) {
      runButton.disabled = false;
      runButton.textContent = 'Find a recast';
    }
  }
});

setupChoices();
try {
  database = await openRelate();
  const badge = byId('database-state');
  const mode = database.mode === 'Single file' ? 'Local file' : 'Browser';
  badge.replaceChildren(make('i'), document.createTextNode('Relate ' + database.version + ' · ' + mode));
  badge.classList.add('ready');
  castSelect.disabled = false;
  runButton.disabled = false;
} catch (error) {
  const badge = byId('database-state');
  badge.replaceChildren(make('i'), document.createTextNode('Relate unavailable'));
  badge.classList.add('failed');
  const alert = byId('error');
  alert.hidden = false;
  alert.textContent = error.message || 'The graph database could not open.';
}
