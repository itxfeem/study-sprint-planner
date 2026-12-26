'use strict';
const L = window.StudyLogic;
const KEY = 'study-sprint-planner-v1';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const emptyState = () => ({ version:1, subjects:[], topics:[], sessions:[], checklist:[],
  settings:{ availableHours:4, focusMinutes:25, breakMinutes:5, dailyGoalMinutes:180, theme:'light' } });

let state;
try { state = L.sanitizeImport(JSON.parse(localStorage.getItem(KEY))) || L.sampleData(); }
catch { state = L.sampleData(); }
let lastPlan = null;

function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
function subjectById(id) { return state.subjects.find(s => s.id === id); }

function renderStats() {
  const today = L.todayISO();
  const near = L.nearestExam(state.subjects, today);
  $('stat-exam').textContent = near ? near.days + (near.days === 1 ? ' day' : ' days') : '—';
  $('stat-exam-sub').textContent = near ? near.subject.name + ' · ' + near.subject.examDate : 'add an exam date';
  $('stat-streak').textContent = L.currentStreak(state.sessions, today) + ' days';
  const todayMins = L.activityByDay(state.sessions)[today] || 0;
  $('stat-today').textContent = todayMins + ' min';
  $('stat-goal').textContent = 'of ' + state.settings.dailyGoalMinutes + ' min daily goal';
  $('stat-due').textContent = state.topics.filter(t => t.dueDate && L.daysUntil(t.dueDate, today) <= 0).length;
}

function renderSubjects() {
  const today = L.todayISO();
  const opts = state.subjects.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
  $('top-subject').innerHTML = opts || '<option value="">Add a subject first</option>';
  $('pomo-subject').innerHTML = '<option value="">General study</option>' + opts;
  $('subject-list').innerHTML = state.subjects.map(s => {
    const topics = state.topics.filter(t => t.subjectId === s.id);
    const exam = s.examDate ? L.daysUntil(s.examDate, today) : null;
    const examBadge = exam === null ? '' : exam < 0 ? '<span class="badge">exam passed</span>'
      : `<span class="badge ${exam <= 14 ? 'due' : 'ok'}">exam in ${exam}d · ${esc(s.examDate)}</span>`;
    const rows = topics.map(t => {
      const due = t.dueDate ? L.daysUntil(t.dueDate, today) : null;
      const dueBadge = due === null ? '<span class="badge">not scheduled</span>'
        : due < 0 ? `<span class="badge due">${-due}d overdue</span>`
        : due === 0 ? '<span class="badge due">due today</span>'
        : `<span class="badge ok">due in ${due}d</span>`;
      return `<div class="topic"><div><strong>${esc(t.title)}</strong> ${dueBadge}
        <div class="meta">${esc(t.status)} · difficulty ${t.difficulty}/5 · ~${t.estMinutes} min · interval ${t.interval}d · ease ${t.ease}</div></div>
        <div class="review-btns" role="group" aria-label="Grade your recall of ${esc(t.title)}">
          ${[['Again',1],['Hard',3],['Good',4],['Easy',5]].map(([label,q]) =>
            `<button type="button" data-review="${esc(t.id)}" data-q="${q}">${label}</button>`).join('')}
          <button type="button" data-del-topic="${esc(t.id)}" aria-label="Delete ${esc(t.title)}">✕</button>
        </div></div>`;
    }).join('') || '<p class="muted">No topics yet — add your first above.</p>';
    return `<article class="subject" style="border-left-color:${esc(s.color)}">
      <div class="subject-head"><h3>${esc(s.name)} ${s.code ? `<span class="muted">(${esc(s.code)})</span>` : ''}</h3>
      <div>${examBadge} <span class="badge">confidence ${s.confidence}/5</span>
      <span class="badge">weakness ${L.subjectWeakness(s, state.topics, today)}</span>
      <button type="button" data-del-subject="${esc(s.id)}">Delete</button></div></div>${rows}</article>`;
  }).join('') || '<p class="muted">No subjects yet. Add one above or load the sample semester.</p>';
}

function renderPlan() {
  const list = $('plan-list');
  if (!lastPlan || !lastPlan.blocks.length) { list.innerHTML = ''; $('plan-empty').hidden = !!lastPlan; 
    if (lastPlan) $('plan-empty').textContent = 'Nothing to schedule — add topics or increase your available hours.';
    return; }
  $('plan-empty').hidden = true;
  list.innerHTML = lastPlan.blocks.map(b =>
    `<li><span class="mins">${b.minutes} min</span> — <strong>${esc(b.title)}</strong>
     <span class="muted">(${esc(b.subjectName)} · ${esc(b.reason)})</span></li>`).join('')
    + `<li class="muted">Total: ${lastPlan.totalMinutes} of ${lastPlan.budget} available minutes. Take a 5-minute break between blocks.</li>`;
}

function renderChecklist() {
  $('check-list').innerHTML = state.checklist.map(c =>
    `<li><input type="checkbox" data-check="${esc(c.id)}" ${c.done ? 'checked' : ''} aria-label="Mark done: ${esc(c.text)}">
     <span class="${c.done ? 'done' : ''}">${esc(c.text)}</span>
     <button type="button" data-del-check="${esc(c.id)}" aria-label="Delete ${esc(c.text)}">✕</button></li>`).join('')
    || '<li class="muted">Checklist is empty — add your next revision task.</li>';
}

function renderSessions() {
  $('session-list').innerHTML = [...state.sessions].slice(-8).reverse().map(s =>
    `<li>${esc(s.date)} · <strong>${s.minutes} min</strong> · ${esc(subjectById(s.subjectId)?.name || 'General')}
     ${s.note ? `<span class="muted">${esc(s.note)}</span>` : ''}
     <button type="button" data-del-session="${esc(s.id)}" aria-label="Delete session">✕</button></li>`).join('')
    || '<li class="muted">No sessions logged yet.</li>';
}

function renderHeatmap() {
  const days = L.heatmapData(state.sessions, 12);
  $('heatmap').innerHTML = days.map(d =>
    `<i class="lvl${d.level}" title="${d.date}: ${d.minutes} min"></i>`).join('');
  const map = L.activityByDay(state.sessions), today = L.todayISO();
  const week = Array.from({length:7}, (_,i) => { const date = L.addDays(today, i-6);
    return { date, minutes: map[date] || 0 }; });
  const max = Math.max(60, ...week.map(d => d.minutes));
  $('week-bars').innerHTML = week.map(d =>
    `<figure><div class="bar" style="height:${Math.round(d.minutes/max*70)}px" title="${d.date}: ${d.minutes} min"></div>
     <figcaption>${'SMTWTFS'[new Date(d.date+'T12:00:00').getDay()]}<br>${d.minutes}m</figcaption></figure>`).join('');
}

function renderGPA() {
  $('gpa-rows').innerHTML = state.subjects.map(s =>
    `<div class="gpa-row"><span><strong>${esc(s.name)}</strong> <span class="muted">${s.credits} cr</span></span>
     <label>Expected % <input type="number" min="0" max="100" value="${s.expectedPercent}" data-gpa="${esc(s.id)}"></label>
     <span class="badge">${L.gradeFromPercent(s.expectedPercent).letter} · ${L.gradeFromPercent(s.expectedPercent).points.toFixed(1)}</span>
     <span class="muted">${s.confidence <= 2 ? '⚠ weak — plan extra sprints' : ''}</span></div>`).join('')
    || '<p class="muted">Add subjects to use the calculator.</p>';
  const r = L.gpaCalculator(state.subjects.map(s => ({ credits:s.credits, percent:s.expectedPercent })), {
    completedCredits: +$('gpa-done-credits').value, completedGPA: +$('gpa-done-gpa').value,
    remainingCredits: +$('gpa-remaining').value, targetGPA: +$('gpa-target').value });
  $('gpa-result').innerHTML = state.subjects.length
    ? `<strong>Expected semester GPA: ${r.semesterGPA.toFixed(2)}</strong> (${r.totalCredits} credit hours) ·
       projected CGPA <strong>${r.projectedCGPA.toFixed(2)}</strong>.<br>` +
      (r.neededGPA === null ? '' : r.feasible
        ? `To reach your target you need a <strong>${r.neededGPA.toFixed(2)} GPA</strong> across the remaining credits — achievable. 💪`
        : `⚠ Target needs a <strong>${r.neededGPA.toFixed(2)} GPA</strong> over remaining credits — above the 4.00 maximum. Lower the target or add more remaining credits.`)
    : 'Your GPA projection will appear here.';
}

function renderAll() { renderStats(); renderSubjects(); renderPlan(); renderChecklist(); renderSessions(); renderHeatmap(); renderGPA(); }

/* ---- forms ---- */
$('subject-form').addEventListener('submit', e => {
  e.preventDefault();
  const s = { id: L.uid('sub'), name: $('sub-name').value.trim(), code: $('sub-code').value.trim(),
    examDate: $('sub-exam').value, credits: +$('sub-credits').value,
    confidence: +$('sub-confidence').value, color: $('sub-color').value, expectedPercent: 70 };
  const errors = L.validateSubject(s);
  $('subject-error').textContent = errors.join(' ');
  if (errors.length) return;
  state.subjects.push(s); save(); e.target.reset(); $('sub-credits').value = 3; $('sub-confidence').value = 3; renderAll();
});
$('topic-form').addEventListener('submit', e => {
  e.preventDefault();
  const t = { id: L.uid('top'), subjectId: $('top-subject').value, title: $('top-title').value.trim(),
    difficulty: L.clamp(+$('top-difficulty').value,1,5), estMinutes: +$('top-minutes').value,
    status:'new', ease:2.5, interval:0, repetitions:0, dueDate:'', lastReviewed:'' };
  const errors = L.validateTopic(t);
  $('topic-error').textContent = errors.join(' ');
  if (errors.length) return;
  state.topics.push(t); save(); $('top-title').value = ''; renderAll();
});
$('plan-form').addEventListener('submit', e => {
  e.preventDefault();
  state.settings.availableHours = L.clamp(+$('plan-hours').value, 0.5, 16); save();
  lastPlan = L.generateDailyPlan(state.subjects, state.topics, state.settings.availableHours * 60);
  renderPlan();
});
$('btn-print').addEventListener('click', () => {
  if (!lastPlan) lastPlan = L.generateDailyPlan(state.subjects, state.topics, state.settings.availableHours * 60);
  renderPlan(); window.print();
});
$('check-form').addEventListener('submit', e => {
  e.preventDefault();
  const text = $('check-text').value.trim(); if (!text) return;
  state.checklist.push({ id: L.uid('chk'), text, done:false }); save(); $('check-text').value=''; renderChecklist();
});
$('log-form').addEventListener('submit', e => {
  e.preventDefault();
  const minutes = L.clamp(Math.round(+$('log-minutes').value), 1, 1440);
  state.sessions.push({ id: L.uid('ses'), date: L.todayISO(), minutes,
    subjectId: $('pomo-subject').value, note: 'Manual log' });
  save(); $('log-minutes').value=''; renderAll();
});
$('gpa-form').addEventListener('input', renderGPA);
$('gpa-rows').addEventListener('change', e => {
  const s = subjectById(e.target.dataset.gpa); if (!s) return;
  s.expectedPercent = L.clamp(+e.target.value, 0, 100); save(); renderGPA();
});

document.addEventListener('click', e => {
  const review = e.target.closest('[data-review]');
  if (review) {
    const i = state.topics.findIndex(t => t.id === review.dataset.review);
    if (i >= 0) { state.topics[i] = L.sm2Lite(state.topics[i], +review.dataset.q);
      state.sessions.push({ id: L.uid('ses'), date: L.todayISO(), minutes: 5,
        subjectId: state.topics[i].subjectId, note: 'Review: ' + state.topics[i].title });
      save(); renderAll(); }
    return;
  }
  const del = (attr, fn) => { const el = e.target.closest('['+attr+']'); if (el) fn(el.getAttribute(attr)); };
  del('data-del-topic', id => { state.topics = state.topics.filter(t => t.id !== id); save(); renderAll(); });
  del('data-del-check', id => { state.checklist = state.checklist.filter(c => c.id !== id); save(); renderChecklist(); });
  del('data-del-session', id => { state.sessions = state.sessions.filter(s => s.id !== id); save(); renderAll(); });
  del('data-del-subject', id => {
    if (!confirm('Delete this subject and all its topics?')) return;
    state.subjects = state.subjects.filter(s => s.id !== id);
    state.topics = state.topics.filter(t => t.subjectId !== id); save(); renderAll();
  });
});
document.addEventListener('change', e => {
  if (e.target.matches('[data-check]')) {
    const c = state.checklist.find(x => x.id === e.target.dataset.check);
    if (c) { c.done = e.target.checked; save(); renderChecklist(); }
  }
});

/* ---- Pomodoro ---- */
let timer = { mode:'focus', remaining: state.settings.focusMinutes * 60, total: state.settings.focusMinutes * 60, endAt:null, handle:null };
function drawTimer() {
  const m = String(Math.floor(timer.remaining/60)).padStart(2,'0'), s = String(timer.remaining%60).padStart(2,'0');
  $('timer-display').textContent = m + ':' + s;
  $('timer-bar').style.width = (timer.total ? timer.remaining/timer.total*100 : 0) + '%';
  $('timer-mode').textContent = timer.mode === 'focus' ? '🎯 Focus' : '☕ Break';
  document.title = (timer.handle ? m+':'+s+' · ' : '') + 'Study Sprint Planner';
}
function setTimer(mode) {
  clearInterval(timer.handle); timer.handle = null; timer.mode = mode;
  timer.total = timer.remaining = (mode === 'focus' ? state.settings.focusMinutes : state.settings.breakMinutes) * 60;
  $('timer-start').textContent = mode === 'focus' ? '▶ Start focus' : '▶ Start break';
  $('timer-pause').disabled = true; drawTimer();
}
function beep() { try { const ctx = new (window.AudioContext||window.webkitAudioContext)();
  const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 880;
  o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(.15, ctx.currentTime);
  o.start(); o.stop(ctx.currentTime + .4); } catch {} }
function finishTimer() {
  const wasFocus = timer.mode === 'focus'; beep();
  if (wasFocus) {
    state.sessions.push({ id: L.uid('ses'), date: L.todayISO(), minutes: state.settings.focusMinutes,
      subjectId: $('pomo-subject').value, note: 'Pomodoro focus' });
    save(); renderAll();
    $('timer-status').textContent = 'Focus complete — ' + state.settings.focusMinutes + ' min logged. Take your break! 🎉';
    setTimer('break');
  } else { $('timer-status').textContent = 'Break over — ready for the next sprint.'; setTimer('focus'); }
}
$('timer-start').addEventListener('click', () => {
  state.settings.focusMinutes = L.clamp(+$('pomo-focus').value || 25, 5, 120);
  state.settings.breakMinutes = L.clamp(+$('pomo-break').value || 5, 1, 60); save();
  if (!timer.handle && timer.remaining === timer.total) setTimer(timer.mode);
  timer.endAt = Date.now() + timer.remaining * 1000;
  clearInterval(timer.handle);
  timer.handle = setInterval(() => {
    timer.remaining = Math.max(0, Math.round((timer.endAt - Date.now())/1000)); drawTimer();
    if (timer.remaining <= 0) finishTimer();
  }, 250);
  $('timer-pause').disabled = false;
  $('timer-status').textContent = timer.mode === 'focus' ? 'Focusing… phone face-down. 📵' : 'Break running — stretch, water, look away.';
  drawTimer();
});
$('timer-pause').addEventListener('click', () => {
  clearInterval(timer.handle); timer.handle = null; $('timer-pause').disabled = true;
  $('timer-status').textContent = 'Paused at ' + $('timer-display').textContent + '.'; drawTimer();
});
$('timer-reset').addEventListener('click', () => { setTimer('focus'); $('timer-status').textContent = 'Ready when you are.'; });

/* ---- data & theme ---- */
$('btn-sample').addEventListener('click', () => {
  if (!confirm('Replace current data with the sample BS Physics semester?')) return;
  state = L.sampleData(); lastPlan = null; save(); initInputs(); renderAll();
  $('data-status').textContent = 'Sample semester loaded.';
});
$('btn-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type:'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = 'study-sprint-planner-' + L.todayISO() + '.json'; a.click(); URL.revokeObjectURL(a.href);
});
$('file-import').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const clean = L.sanitizeImport(JSON.parse(await file.text()));
    if (!clean) throw new Error('not a Study Sprint Planner export');
    state = clean; lastPlan = null; save(); initInputs(); renderAll();
    $('data-status').textContent = 'Imported ' + clean.subjects.length + ' subjects, ' + clean.topics.length + ' topics.';
  } catch (err) { $('data-status').textContent = 'Import failed: ' + err.message; }
  e.target.value = '';
});
$('btn-reset').addEventListener('click', () => {
  if (!confirm('Delete ALL subjects, topics and sessions from this browser?')) return;
  state = emptyState(); lastPlan = null; save(); initInputs(); renderAll();
  $('data-status').textContent = 'All data cleared.';
});
function applyTheme() {
  document.documentElement.dataset.theme = state.settings.theme;
  $('btn-theme').textContent = state.settings.theme === 'dark' ? '☀️ Light' : '🌙 Dark';
  $('btn-theme').setAttribute('aria-pressed', state.settings.theme === 'dark');
}
$('btn-theme').addEventListener('click', () => {
  state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark'; save(); applyTheme();
});
function initInputs() {
  $('plan-hours').value = state.settings.availableHours;
  $('pomo-focus').value = state.settings.focusMinutes;
  $('pomo-break').value = state.settings.breakMinutes;
  applyTheme(); setTimer('focus');
}
initInputs(); renderAll(); save();
