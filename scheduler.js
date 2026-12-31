// Constraint checker and generator, shared by drag-and-drop and Generate.
const find = (list, id) => list.find(x => x.id === id);

// Returns '' if the subject can go there, otherwise the reason.
function canPlace(grid, s, day, p, st) {
  const periods = st.config.periods, per = periods.find(x => x.n === p);
  if (!per || !st.config.days.includes(day)) return 'That period does not exist';
  if (per.block) return 'That is a break period';
  const t = find(st.teachers, s.teacherId), r = find(st.rooms, s.roomId);
  if (!t) return `${s.name} has no teacher`;
  if (s.lab && r?.type !== 'lab') return `${s.name} needs a lab room`;
  const off = t.unavailable.split(';').some(part => {
    const [d, list = ''] = part.split(':');
    return d.trim().toLowerCase() === day.toLowerCase() && list.split(',').map(Number).includes(p);
  });
  if (off) return `${t.name} is unavailable then`;
  const slot = grid.filter(g => g.day === day && g.period === p);
  const name = g => find(st.subjects, g.subjectId)?.name;
  let hit;
  if ((hit = slot.find(g => g.classId === s.classId))) return `${s.classId} already has ${name(hit)} then`;
  if ((hit = slot.find(g => g.teacherId === t.id))) return `${t.name} is already teaching ${name(hit)} then`;
  if (r && (hit = slot.find(g => g.roomId === r.id))) return `${r.name} is occupied by ${hit.classId}`;
  const teaching = periods.filter(x => !x.block);
  if (s.noLast && p === teaching.at(-1)?.n) return `${s.name} cannot be in the last period`;
  const mine = grid.filter(g => g.teacherId === t.id);
  if (mine.filter(g => g.day === day).length >= t.maxPerDay) return `${t.name} has reached the daily limit`;
  if (mine.length >= t.maxPerWeek) return `${t.name} has reached the weekly limit`;
  if (!s.double && grid.some(g => g.subjectId === s.id && g.day === day && Math.abs(g.period - p) === 1))
    return `${s.name} would be in back-to-back periods`;
  return '';
}

const entry = (s, day, period) => ({ classId: s.classId, subjectId: s.id, teacherId: s.teacherId, roomId: s.roomId, day, period, locked: false });

// Places a single or double period; returns new entries or the reason.
function tryBlock(grid, task, day, p, st) {
  const added = [];
  for (let k = 0; k < task.size; k++) {
    const why = canPlace(grid.concat(added), task.s, day, p + k, st);
    if (why) return why;
    added.push(entry(task.s, day, p + k));
  }
  return added;
}

function candidates(grid, task, st) {
  const out = [], why = {};
  for (const day of st.config.days) for (const { n, block } of st.config.periods) {
    if (block) continue;
    const res = tryBlock(grid, task, day, n, st);
    if (typeof res === 'string') { why[res] = (why[res] || 0) + 1; continue; }
    const today = grid.filter(g => g.day === day && g.classId === task.s.classId);
    const score = today.filter(g => g.subjectId === task.s.id).length * 10 + today.length + n * 0.1 + Math.random();
    out.push({ res, score });
  }
  return { out: out.sort((a, b) => a.score - b.score), why };
}

// Demand that can never fit, found before searching.
function findConflicts(st) {
  const slots = st.config.days.length * st.config.periods.filter(p => !p.block).length;
  const out = [], sum = f => st.subjects.filter(f).reduce((a, s) => a + s.weekly, 0);
  st.teachers.forEach(t => {
    const need = sum(s => s.teacherId === t.id);
    const max = Math.min(slots, t.maxPerWeek, t.maxPerDay * st.config.days.length);
    if (need > max) out.push(`${t.name} is assigned ${need} periods but can teach at most ${max}`);
  });
  new Set(st.subjects.map(s => s.classId)).forEach(c => {
    const need = sum(s => s.classId === c);
    if (need > slots) out.push(`${c} needs ${need} periods but the week has ${slots}`);
  });
  return out;
}

function generate(st, backtracking = true, limit = 2000) {
  const locked = st.grid.filter(g => g.locked), tasks = [];
  st.subjects.forEach(s => {
    let left = s.weekly - locked.filter(g => g.subjectId === s.id).length;
    while (left > 0) {
      const size = s.double && left > 1 ? 2 : 1;
      tasks.push({ s, size });
      left -= size;
    }
  });
  // Most constrained first: fewest open slots, then doubles.
  tasks.forEach(t => t.free = candidates(locked, t, st).out.length);
  tasks.sort((a, b) => a.free - b.free || b.size - a.size);
  const end = Date.now() + limit;
  let best = locked, depth = 0;
  const search = (i, grid) => {
    if (i > depth) { depth = i; best = grid; }
    if (i === tasks.length) return true;
    if (Date.now() > end) return false;
    return candidates(grid, tasks[i], st).out.some(c => search(i + 1, grid.concat(c.res)));
  };
  if (backtracking && !findConflicts(st).length && search(0, locked)) return { grid: best, failures: [] };
  // Best effort: fill greedily and explain what is left.
  let grid = locked;
  const failures = [];
  tasks.forEach(task => {
    const { out, why } = candidates(grid, task, st);
    if (out.length) grid = grid.concat(out[0].res);
    else failures.push(`${task.s.classId} ${task.s.name} (${task.size}): ${Object.entries(why).sort((a, b) => b[1] - a[1])[0]?.[0] || 'no open slot'}`);
  });
  if (depth === tasks.length) return { grid: best, failures: [] };
  return { grid, failures };
}

const validate = st => st.grid.flatMap((g, i) => {
  const s = find(st.subjects, g.subjectId);
  const why = canPlace(st.grid.filter((_, j) => j !== i), s, g.day, g.period, st);
  return why ? [`${g.classId} ${s.name}, ${g.day} period ${g.period}: ${why}`] : [];
});
