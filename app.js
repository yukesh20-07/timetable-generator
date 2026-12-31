const $ = id => document.getElementById(id);
const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const KEYS = ['config', 'teachers', 'rooms', 'subjects', 'grid'];

function sample() {
  const times = ['09:00-09:50', '09:50-10:40', '10:50-11:40', '11:40-12:30', '12:30-13:20', '13:20-14:10', '14:10-15:00', '15:10-16:00'];
  const periods = times.map((t, i) => ({ n: i + 1, start: t.slice(0, 5), end: t.slice(6), block: i === 4 }));
  const teachers = ['Dr. Priya', 'Mr. Arun', 'Ms. Divya', 'Dr. Kumar', 'Ms. Meena', 'Mr. Rao']
    .map((name, i) => ({ id: 'T' + i, name, maxPerDay: 5, maxPerWeek: 22, unavailable: i === 5 ? 'Mon:1,2' : '' }));
  const rooms = ['Room 101', 'Room 102', 'Lab 1', 'Lab 2']
    .map((name, i) => ({ id: 'R' + i, name, type: i > 1 ? 'lab' : 'classroom', capacity: 60 }));
  const rows = [['Maths', 'MA301', 0, 4], ['Data Structures', 'CS301', 1, 4], ['DBMS', 'CS302', 2, 4], ['Operating Systems', 'CS303', 3, 4],
    ['English', 'HS301', 4, 3], ['Aptitude', 'GE301', 5, 2], ['DS Lab', 'CS311', 1, 2, 2], ['DBMS Lab', 'CS312', 2, 2, 3]];
  const subjects = ['CSE-A', 'CSE-B'].flatMap((classId, c) => rows.map(([name, code, t, weekly, lab], i) => (
    { id: `S${c}${i}`, name, code, classId, teacherId: 'T' + t, weekly, roomId: 'R' + (lab ?? c), lab: !!lab, double: !!lab, noLast: false })));
  return { config: { days: WEEK.slice(0, 5), periods }, teachers, rooms, subjects, grid: [] };
}

let st = sample(), undo = [], redo = [], generated = null, picked = null;
try { KEYS.forEach(k => { const v = JSON.parse(localStorage.getItem('tt:' + k)); if (v) st[k] = v; }); } catch (e) {}

const say = t => $('msg').textContent = t;
function save() { try { KEYS.forEach(k => localStorage.setItem('tt:' + k, JSON.stringify(st[k]))); } catch (e) {} }
function commit(grid) { undo.push(st.grid); redo = []; st.grid = grid; save(); draw(); }

const FIELDS = {
  periods: [['start', 'Starts', 'time'], ['end', 'Ends', 'time'], ['block', 'Break', 'checkbox']],
  teachers: [['name', 'Name'], ['maxPerDay', 'Max a day', 'number'], ['maxPerWeek', 'Max a week', 'number'], ['unavailable', 'Unavailable (Sat:5,6; Mon:1)']],
  rooms: [['name', 'Name'], ['type', 'Type', ['classroom', 'lab']], ['capacity', 'Capacity', 'number']],
  subjects: [['name', 'Name'], ['code', 'Code'], ['classId', 'Class'], ['teacherId', 'Teacher', 'teachers'], ['weekly', 'Weekly', 'number'], ['roomId', 'Room', 'rooms'], ['lab', 'Lab only', 'checkbox'], ['double', 'Double', 'checkbox'], ['noLast', 'Not last', 'checkbox']]
};
const list = k => k === 'periods' ? st.config.periods : st[k];

function input(k, i, [f, label, type = 'text']) {
  const v = list(k)[i][f], a = `data-k="${k}" data-i="${i}" data-f="${f}" aria-label="${label}"`;
  if (type === 'checkbox') return `<input type="checkbox" ${a} ${v ? 'checked' : ''}>`;
  if (Array.isArray(type) || st[type]) {
    const opts = Array.isArray(type) ? type.map(x => [x, x]) : st[type].map(x => [x.id, x.name]);
    return `<select ${a}><option value="">None</option>${opts.map(([id, n]) => `<option value="${esc(id)}" ${id === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  }
  return `<input type="${type}" min="0" value="${esc(v)}" ${a}>`;
}

function drawData() {
  $('days').value = st.config.days.length;
  for (const k in FIELDS)
    $(k).innerHTML = `<tr>${k === 'periods' ? '<th>Period</th>' : ''}${FIELDS[k].map(f => `<th>${f[1]}</th>`).join('')}<th></th></tr>` +
      list(k).map((row, i) => `<tr>${k === 'periods' ? `<td>${row.n}</td>` : ''}${FIELDS[k].map(f => `<td>${input(k, i, f)}</td>`).join('')}<td><button data-remove="${k}" data-i="${i}">Remove</button></td></tr>`).join('');
}

const hue = id => [...id].reduce((a, c) => (a * 47 + c.charCodeAt(0)) % 360, 7);
const VIEW = { class: 'classId', teacher: 'teacherId', room: 'roomId' };

function card(g, i) {
  const s = find(st.subjects, g.subjectId), view = $('view').value;
  const who = view === 'teacher' ? g.classId : find(st.teachers, g.teacherId)?.name;
  const where = view === 'room' ? g.classId : find(st.rooms, g.roomId)?.name;
  return `<div class="card ${g.locked ? 'locked' : ''} ${picked?.g === g ? 'picked' : ''}" style="--h:${hue(s.name)}" draggable="${!g.locked}" tabindex="0" data-g="${i}">
    <b>${esc(s.name)}</b><span>${esc(who || '')}</span><span>${esc(where || '')}</span>
    <button data-lock="${i}">${g.locked ? 'Unlock' : 'Lock'}</button>${g.locked ? '' : `<button data-del="${i}">Remove</button>`}</div>`;
}

function draw() {
  const view = $('view').value, key = VIEW[view];
  const items = view === 'class' ? [...new Set(st.subjects.map(s => s.classId))].map(c => ({ id: c, name: c })) : st[view + 's'];
  $('output').innerHTML = items.map(x => `<section class="sheet"><h3>${esc(x.name)}</h3><div class="scroll"><table class="week"><tr><th>Day</th>${
    st.config.periods.map(p => `<th>${p.block ? 'Break' : 'Period ' + p.n}<small>${p.start} to ${p.end}</small></th>`).join('')}</tr>${
    st.config.days.map(d => `<tr><th>${d}</th>${st.config.periods.map(p => p.block ? '<td class="break"></td>' :
      `<td data-view="${esc(x.id)}" data-day="${d}" data-p="${p.n}">${st.grid.map((g, i) => g[key] === x.id && g.day === d && g.period === p.n ? card(g, i) : '').join('')}</td>`).join('')}</tr>`).join('')}</table></div></section>`).join('');

  $('tray').innerHTML = st.subjects.map(s => {
    const left = s.weekly - st.grid.filter(g => g.subjectId === s.id).length;
    return left > 0 ? `<div class="card" style="--h:${hue(s.name)}" draggable="true" tabindex="0" data-s="${s.id}"><b>${esc(s.name)}</b><span>${esc(s.classId)}, ${left} left</span></div>` : '';
  }).join('') || '<p>All weekly periods are placed.</p>';

  const items2 = (a, empty) => a.length ? a.map(x => `<li>${esc(x)}</li>`).join('') : `<li>${empty}</li>`;
  $('clashes').innerHTML = items2([...findConflicts(st), ...validate(st)], 'No clashes.');
  drawStats();
  $('undo').disabled = !undo.length;
  $('redo').disabled = !redo.length;
  $('reset').disabled = !generated;
}

function drawStats() {
  const days = st.config.days, n = f => st.grid.filter(f).length;
  const slots = days.length * st.config.periods.filter(p => !p.block).length;
  const table = (title, head, rows) => `<h3>${title}</h3><div class="scroll"><table><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>`;
  $('stats').innerHTML =
    table('Teacher load', ['Teacher', ...days, 'Week', 'Status'], st.teachers.map(t => {
      const need = st.subjects.filter(s => s.teacherId === t.id).reduce((a, s) => a + s.weekly, 0);
      return [t.name, ...days.map(d => n(g => g.teacherId === t.id && g.day === d)), n(g => g.teacherId === t.id), need > t.maxPerWeek ? 'Overloaded' : 'OK'];
    })) +
    table('Subjects across the week', ['Class', 'Subject', ...days], st.subjects.map(s => [s.classId, s.name, ...days.map(d => n(g => g.subjectId === s.id && g.day === d))])) +
    table('Free periods', ['Class', 'Free a week'], [...new Set(st.subjects.map(s => s.classId))].map(c => [c, slots - n(g => g.classId === c)])) +
    table('Room use', ['Room', 'Used'], st.rooms.map(r => [r.name, Math.round(n(g => g.roomId === r.id) / slots * 100 || 0) + '%']));
}

// Moving: drag a card, or select it and then select a slot.
const source = el => el.dataset.s ? { s: el.dataset.s } : { g: st.grid[el.dataset.g] };
function check(cell, from) {
  const s = find(st.subjects, from.s || from.g.subjectId);
  const owner = { class: s.classId, teacher: s.teacherId, room: s.roomId }[$('view').value];
  const rest = st.grid.filter(g => g !== from.g);
  const why = cell.dataset.view !== owner ? 'This card belongs to another timetable' : canPlace(rest, s, cell.dataset.day, +cell.dataset.p, st);
  return { why, grid: why ? null : rest.concat(entry(s, cell.dataset.day, +cell.dataset.p)) };
}
function move(cell) {
  const { why, grid } = check(cell, picked);
  if (why) return say('Cannot place: ' + why + '.');
  picked = null; say('Placed.'); commit(grid);
}
const mark = () => document.querySelectorAll('td[data-day]').forEach(td => {
  const { why } = check(td, picked);
  td.className = why ? 'bad' : 'ok'; td.title = why;
});

document.addEventListener('dragstart', e => {
  const c = e.target.closest?.('.card');
  if (!c) return;
  picked = source(c); e.dataTransfer.setData('text', ''); mark();
});
document.addEventListener('dragover', e => { const td = e.target.closest?.('td[data-day]'); if (td) e.preventDefault(); });
document.addEventListener('drop', e => { const td = e.target.closest?.('td[data-day]'); if (td && picked) { e.preventDefault(); move(td); } });
document.addEventListener('dragend', () => { picked = null; draw(); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.card')) e.target.click(); });

document.addEventListener('click', e => {
  const b = e.target.closest('button'), d = b?.dataset || {};
  if (d.lock) return commit(st.grid.map((g, i) => i == d.lock ? { ...g, locked: !g.locked } : g));
  if (d.del) return commit(st.grid.filter((_, i) => i != d.del));
  if (d.remove) { list(d.remove).splice(+d.i, 1); return changed(); }
  if (d.add) {
    const k = d.add, row = Object.fromEntries(FIELDS[k].map(([f, , t]) => [f, t === 'number' ? 1 : t === 'checkbox' ? false : '']));
    if (k === 'periods') Object.assign(row, { n: st.config.periods.length + 1 });
    else row.id = k[0] + Date.now();
    if (k === 'teachers') Object.assign(row, { name: 'New teacher', maxPerDay: 5, maxPerWeek: 22 });
    if (k === 'rooms') Object.assign(row, { name: 'New room', type: 'classroom', capacity: 60 });
    if (k === 'subjects') Object.assign(row, { name: 'New subject', classId: 'CSE-A' });
    list(k).push(row); return changed();
  }
  const c = e.target.closest('.card'), td = e.target.closest('td[data-day]');
  if (c) { picked = source(c); draw(); mark(); say('Now select a highlighted slot.'); }
  else if (td && picked) move(td);
});

// Keeps placed periods consistent after setup data is edited.
function changed() {
  st.config.periods.forEach((p, i) => p.n = i + 1);
  st.grid = st.grid.flatMap(g => {
    const s = find(st.subjects, g.subjectId);
    const ok = s && st.config.days.includes(g.day) && g.period <= st.config.periods.length;
    return ok ? [{ ...g, classId: s.classId, teacherId: s.teacherId, roomId: s.roomId }] : [];
  });
  undo = []; redo = []; generated = null; picked = null;
  save(); drawData(); draw();
}

document.addEventListener('change', e => {
  const { k, i, f } = e.target.dataset, el = e.target;
  if (!k) return;
  list(k)[i][f] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Math.max(0, Math.floor(+el.value)) : el.value.trim();
  changed();
});
$('days').onchange = e => { st.config.days = WEEK.slice(0, +e.target.value); changed(); };
$('view').onchange = () => { picked = null; draw(); };
$('generate').onclick = () => {
  if (!st.subjects.length) return say('Add a subject first.');
  say('Generating…'); $('generate').disabled = true;
  setTimeout(() => {
    const r = generate(st, $('backtrack').checked);
    generated = r.grid; picked = null; commit(r.grid);
    $('unfilled').innerHTML = r.failures.map(x => `<li>${esc(x)}</li>`).join('');
    say(r.failures.length ? `Best effort: ${r.failures.length} blocks could not be placed. See the reasons below.` : 'All periods placed.');
    $('generate').disabled = false;
  }, 30);
};
$('undo').onclick = () => { redo.push(st.grid); st.grid = undo.pop(); picked = null; save(); draw(); };
$('redo').onclick = () => { undo.push(st.grid); st.grid = redo.pop(); picked = null; save(); draw(); };
$('reset').onclick = () => commit(generated);
$('sample').onclick = () => { if (confirm('Replace all your data with the sample?')) { st = sample(); changed(); } };
$('print').onclick = () => window.print();

function download(href, name) { const a = document.createElement('a'); a.href = href; a.download = name; a.click(); }
$('csv').onclick = () => {
  const q = v => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const rows = st.grid.map(g => [g.classId, g.day, g.period, find(st.subjects, g.subjectId).name, find(st.teachers, g.teacherId)?.name, find(st.rooms, g.roomId)?.name]);
  const text = [['Class', 'Day', 'Period', 'Subject', 'Teacher', 'Room'], ...rows].map(r => r.map(q).join(',')).join('\n');
  download(URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' })), 'timetable.csv');
};
$('image').onclick = () => {
  const sheets = [...document.querySelectorAll('.sheet')], W = 150, H = 64;
  const cols = st.config.periods.length + 1, block = (st.config.days.length + 1) * H + 40;
  const c = document.createElement('canvas'); c.width = cols * W; c.height = sheets.length * block;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#000'; x.font = '13px sans-serif';
  sheets.forEach((s, n) => {
    const top = n * block;
    x.fillText(s.querySelector('h3').textContent, 8, top + 24);
    [...s.querySelectorAll('tr')].forEach((tr, r) => [...tr.children].forEach((cell, i) => {
      x.strokeRect(i * W, top + 40 + r * H, W, H);
      const lines = cell.querySelector('b') ? [...cell.querySelectorAll('b,span')].map(e => e.textContent) : [cell.textContent.trim()];
      lines.forEach((t, l) => x.fillText(t, i * W + 6, top + 58 + r * H + l * 16, W - 12));
    }));
  });
  download(c.toDataURL(), 'timetable.png');
};

drawData();
draw();
