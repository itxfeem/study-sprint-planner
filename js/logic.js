/* Study Sprint Planner — pure logic (browser + Node, no dependencies). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.StudyLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 86400000;
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Number(n) || 0));
  const uid = (p = 'id') => p + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  function toISODate(d) { const x = new Date(d); x.setHours(12,0,0,0); return x.toISOString().slice(0,10); }
  function todayISO(now = new Date()) { return toISODate(now); }
  function addDays(iso, days) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + days); return toISODate(d); }
  function daysUntil(iso, fromISO = todayISO()) {
    if (!iso) return null;
    return Math.round((new Date(iso+'T12:00:00') - new Date(fromISO+'T12:00:00')) / DAY);
  }
  function isValidDate(iso) { return /^\d{4}-\d{2}-\d{2}$/.test(iso||'') && !isNaN(Date.parse(iso+'T12:00:00')); }

  /* SM-2-lite: quality 0..5. <3 = lapse (relearn tomorrow, ease drops).
     >=3 grows interval 1 -> 6 -> round(prev * ease); ease follows classic SM-2. */
  function sm2Lite(topic, quality, today = todayISO()) {
    const q = clamp(Math.round(quality), 0, 5);
    let ease = clamp(topic.ease ?? 2.5, 1.3, 2.8);
    let reps = Math.max(0, topic.repetitions || 0);
    let interval;
    if (q < 3) { reps = 0; interval = 1; ease = clamp(ease - 0.2, 1.3, 2.8); }
    else {
      reps += 1;
      interval = reps === 1 ? 1 : reps === 2 ? 6 : Math.max(1, Math.round((topic.interval || 6) * ease));
      ease = clamp(ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)), 1.3, 2.8);
    }
    return { ...topic, ease: Math.round(ease*100)/100, repetitions: reps, interval,
             lastReviewed: today, dueDate: addDays(today, interval),
             status: q < 3 ? 'learning' : reps >= 3 ? 'mastered' : 'review' };
  }

  function subjectWeakness(subject, topics, today = todayISO()) {
    const mine = topics.filter(t => t.subjectId === subject.id);
    const overdue = mine.filter(t => t.dueDate && daysUntil(t.dueDate, today) < 0).length;
    const hard = mine.filter(t => (t.difficulty||3) >= 4).length;
    const confidenceGap = 6 - clamp(subject.confidence || 3, 1, 5); // 1..5
    return Math.round((confidenceGap * 2 + overdue * 1.5 + hard * 0.5) * 10) / 10;
  }

  /* Daily plan: score every topic, then greedily fill available minutes in
     25–50 min blocks, capping any one subject at 60% so weak subjects get
     time without starving everything else. */
  function topicScore(topic, subject, today = todayISO()) {
    let score = 0; const reasons = [];
    const due = topic.dueDate ? daysUntil(topic.dueDate, today) : null;
    if (due !== null && due < 0) { score += 40 + Math.min(20, -due * 2); reasons.push('overdue review'); }
    else if (due === 0) { score += 35; reasons.push('review due today'); }
    else if (due !== null && due <= 3) { score += 18; reasons.push('review due soon'); }
    if (subject && subject.examDate) {
      const d = daysUntil(subject.examDate, today);
      if (d >= 0 && d <= 7) { score += 30 - d * 3; reasons.push('exam in ' + d + 'd'); }
      else if (d > 7 && d <= 30) { score += 12; reasons.push('exam this month'); }
    }
    const gap = 6 - clamp(subject ? subject.confidence || 3 : 3, 1, 5);
    score += gap * 4; if (gap >= 4) reasons.push('weak subject');
    score += (clamp(topic.difficulty || 3, 1, 5) - 1) * 2;
    if (topic.status === 'new') { score += 6; reasons.push('not started'); }
    if (topic.status === 'mastered') score -= 25;
    return { score, reasons };
  }

  function generateDailyPlan(subjects, topics, availableMinutes, today = todayISO()) {
    const budget = clamp(Math.round(availableMinutes), 0, 16 * 60);
    if (!budget || !topics.length) return { blocks: [], totalMinutes: 0, budget };
    const byId = Object.fromEntries(subjects.map(s => [s.id, s]));
    const ranked = topics.map(t => ({ t, ...topicScore(t, byId[t.subjectId], today) }))
      .filter(r => r.score > 0).sort((a,b) => b.score - a.score);
    const cap = subjects.length > 1 ? Math.ceil(budget * 0.6) : budget;
    const perSubject = {}; const blocks = []; let used = 0;
    for (const r of ranked) {
      if (used >= budget) break;
      const want = clamp(r.t.estMinutes || 45, 25, 50);
      const room = Math.min(budget - used, cap - (perSubject[r.t.subjectId] || 0));
      if (room < 15) continue;
      const minutes = Math.min(want, room);
      blocks.push({ topicId: r.t.id, subjectId: r.t.subjectId, title: r.t.title,
        subjectName: byId[r.t.subjectId] ? byId[r.t.subjectId].name : 'General',
        minutes, score: r.score, reason: r.reasons.join(', ') || 'steady progress' });
      perSubject[r.t.subjectId] = (perSubject[r.t.subjectId] || 0) + minutes;
      used += minutes;
    }
    return { blocks, totalMinutes: used, budget };
  }

  const GRADE_BANDS = [[85,'A',4.0],[80,'A-',3.7],[75,'B+',3.3],[70,'B',3.0],[65,'B-',2.7],[60,'C+',2.3],[55,'C',2.0],[50,'D',1.0],[0,'F',0]];
  function gradeFromPercent(p) {
    const pct = clamp(p, 0, 100);
    const band = GRADE_BANDS.find(b => pct >= b[0]);
    return { percent: pct, letter: band[1], points: band[2] };
  }
  /* courses: [{credits, percent}] planned this semester.
     Also: what GPA is needed across remainingCredits to hit targetGPA overall? */
  function gpaCalculator(courses, opts = {}) {
    let credits = 0, points = 0;
    const rows = (courses || []).map(c => {
      const cr = clamp(c.credits, 0, 6), g = gradeFromPercent(c.percent ?? 0);
      credits += cr; points += cr * g.points;
      return { ...c, credits: cr, letter: g.letter, points: g.points };
    });
    const semesterGPA = credits ? Math.round(points / credits * 100) / 100 : 0;
    let needed = null, feasible = null;
    const doneCr = clamp(opts.completedCredits, 0, 300), doneGPA = clamp(opts.completedGPA, 0, 4);
    const remCr = clamp(opts.remainingCredits ?? credits, 0, 300), target = clamp(opts.targetGPA, 0, 4);
    if (target > 0 && remCr > 0) {
      needed = Math.round(((target * (doneCr + remCr) - doneGPA * doneCr) / remCr) * 100) / 100;
      feasible = needed <= 4.0;
    }
    const projectedCGPA = (doneCr + credits) ? Math.round(((doneGPA*doneCr + points) / (doneCr + credits)) * 100) / 100 : semesterGPA;
    return { rows, totalCredits: credits, semesterGPA, projectedCGPA, neededGPA: needed, feasible };
  }

  function activityByDay(sessions) {
    const map = {};
    (sessions || []).forEach(s => { const d = (s.date || '').slice(0,10); if (d) map[d] = (map[d]||0) + (Number(s.minutes)||0); });
    return map;
  }
  function currentStreak(sessions, today = todayISO()) {
    const map = activityByDay(sessions);
    let cursor = map[today] ? today : addDays(today, -1); // streak survives until end of today
    let streak = 0;
    while (map[cursor] > 0) { streak++; cursor = addDays(cursor, -1); }
    return streak;
  }
  function heatmapData(sessions, weeks = 12, today = todayISO()) {
    const map = activityByDay(sessions); const days = [];
    const start = addDays(today, -(weeks * 7 - 1));
    for (let i = 0; i < weeks * 7; i++) {
      const date = addDays(start, i), minutes = map[date] || 0;
      const level = minutes === 0 ? 0 : minutes < 30 ? 1 : minutes < 60 ? 2 : minutes < 120 ? 3 : 4;
      days.push({ date, minutes, level });
    }
    return days;
  }
  function nearestExam(subjects, today = todayISO()) {
    const upcoming = subjects.filter(s => s.examDate && daysUntil(s.examDate, today) >= 0)
      .sort((a,b) => a.examDate.localeCompare(b.examDate));
    return upcoming.length ? { subject: upcoming[0], days: daysUntil(upcoming[0].examDate, today) } : null;
  }

  function validateSubject(s) {
    const errors = [];
    if (!s || !String(s.name||'').trim()) errors.push('Subject name is required.');
    if (s && s.examDate && !isValidDate(s.examDate)) errors.push('Exam date must be YYYY-MM-DD.');
    if (s && s.credits !== undefined && (isNaN(s.credits) || s.credits < 0 || s.credits > 6)) errors.push('Credits must be 0–6.');
    if (s && s.confidence !== undefined && (s.confidence < 1 || s.confidence > 5)) errors.push('Confidence must be 1–5.');
    return errors;
  }
  function validateTopic(t) {
    const errors = [];
    if (!t || !String(t.title||'').trim()) errors.push('Topic title is required.');
    if (!t || !t.subjectId) errors.push('Pick a subject for the topic.');
    if (t && t.estMinutes !== undefined && (isNaN(t.estMinutes) || t.estMinutes < 5 || t.estMinutes > 600)) errors.push('Estimated minutes must be 5–600.');
    return errors;
  }
  /* Sanitise imported JSON; never trust shape. Returns null if unusable. */
  function sanitizeImport(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.subjects) || !Array.isArray(data.topics)) return null;
    const str = (v, n=120) => String(v ?? '').slice(0, n);
    const subjects = data.subjects.filter(s => s && s.id && s.name).slice(0, 60).map(s => ({
      id: str(s.id, 60), name: str(s.name), code: str(s.code, 20), color: /^#[0-9a-f]{6}$/i.test(s.color||'') ? s.color : '#2563eb',
      credits: clamp(s.credits ?? 3, 0, 6), examDate: isValidDate(s.examDate) ? s.examDate : '',
      confidence: clamp(s.confidence ?? 3, 1, 5), expectedPercent: clamp(s.expectedPercent ?? 70, 0, 100) }));
    const ids = new Set(subjects.map(s => s.id));
    const topics = data.topics.filter(t => t && t.id && t.title && ids.has(t.subjectId)).slice(0, 1000).map(t => ({
      id: str(t.id, 60), subjectId: t.subjectId, title: str(t.title, 160),
      difficulty: clamp(t.difficulty ?? 3, 1, 5), estMinutes: clamp(t.estMinutes ?? 45, 5, 600),
      status: ['new','learning','review','mastered'].includes(t.status) ? t.status : 'new',
      ease: clamp(t.ease ?? 2.5, 1.3, 2.8), interval: clamp(t.interval ?? 0, 0, 365),
      repetitions: clamp(t.repetitions ?? 0, 0, 100),
      dueDate: isValidDate(t.dueDate) ? t.dueDate : '', lastReviewed: isValidDate(t.lastReviewed) ? t.lastReviewed : '' }));
    const sessions = (Array.isArray(data.sessions) ? data.sessions : []).filter(s => s && isValidDate((s.date||'').slice(0,10)))
      .slice(0, 5000).map(s => ({ id: str(s.id || uid('ses'), 60), date: s.date.slice(0,10),
        minutes: clamp(s.minutes, 1, 1440), subjectId: ids.has(s.subjectId) ? s.subjectId : '', note: str(s.note, 160) }));
    const checklist = (Array.isArray(data.checklist) ? data.checklist : []).filter(c => c && c.text).slice(0, 500)
      .map(c => ({ id: str(c.id || uid('chk'), 60), text: str(c.text, 200), done: !!c.done }));
    return { version: 1, subjects, topics, sessions, checklist,
             settings: { availableHours: clamp(data.settings?.availableHours ?? 4, 0.5, 16),
                         focusMinutes: clamp(data.settings?.focusMinutes ?? 25, 5, 120),
                         breakMinutes: clamp(data.settings?.breakMinutes ?? 5, 1, 60),
                         dailyGoalMinutes: clamp(data.settings?.dailyGoalMinutes ?? 180, 15, 960),
                         theme: data.settings?.theme === 'dark' ? 'dark' : 'light' } };
  }

  function sampleData(today = todayISO()) {
    const S = (name, code, color, credits, examIn, confidence, expectedPercent) =>
      ({ id: uid('sub'), name, code, color, credits, examDate: addDays(today, examIn), confidence, expectedPercent });
    const subjects = [
      S('Quantum Mechanics II','PHY-701','#7c3aed',3,18,2,68), S('Electrodynamics','PHY-702','#2563eb',3,25,3,74),
      S('Statistical Mechanics','PHY-703','#059669',3,32,3,72), S('Solid State Physics','PHY-704','#d97706',3,39,4,80),
      S('Computational Physics','PHY-705','#db2777',2,11,4,85), S('Mathematical Methods','PHY-706','#0891b2',3,46,2,66) ];
    const T = (si, title, difficulty, est, dueIn, status='new', reps=0) => ({ id: uid('top'),
      subjectId: subjects[si].id, title, difficulty, estMinutes: est, status,
      ease: 2.5, interval: reps ? 6 : 0, repetitions: reps,
      dueDate: dueIn === null ? '' : addDays(today, dueIn), lastReviewed: reps ? addDays(today,-6) : '' });
    const topics = [
      T(0,'Time-independent perturbation theory',5,60,-1,'review',2), T(0,'WKB approximation',4,45,0,'learning',1),
      T(0,'Scattering theory & Born approximation',5,60,null), T(0,'Angular momentum & Clebsch–Gordan',4,50,2,'review',2),
      T(1,'Maxwell equations in matter',3,40,-2,'review',2), T(1,'Electromagnetic waves & Poynting vector',3,45,1,'learning',1),
      T(1,'Radiation from moving charges',5,60,null), T(2,'Canonical ensemble & partition function',4,55,0,'learning',1),
      T(2,'Fermi–Dirac & Bose–Einstein statistics',4,50,3,'review',2), T(3,'Crystal structures & reciprocal lattice',3,40,4,'review',3),
      T(3,'Energy bands & semiconductors',4,55,null), T(4,'Numerical ODE solvers (RK4) in Python',3,45,-1,'review',2),
      T(4,'Monte Carlo methods',3,40,2,'learning',1), T(5,'Fourier & Laplace transforms',4,50,0,'learning',1),
      T(5,'Green functions',5,60,null), T(5,'Tensor analysis basics',4,45,5,'new') ];
    const sessions = [];
    [6,5,4,3,2,1,0].forEach((back, i) => sessions.push({ id: uid('ses'), date: addDays(today,-back),
      minutes: [50,75,25,100,60,90,50][i], subjectId: subjects[i % subjects.length].id, note: 'Sample session' }));
    return { version: 1, subjects, topics, sessions,
      checklist: [ {id:uid('chk'),text:'Print formula sheets for Quantum Mechanics',done:false},
                   {id:uid('chk'),text:'Solve 2 past papers under timed conditions',done:false},
                   {id:uid('chk'),text:'Confirm exam hall & roll number slip',done:true} ],
      settings: { availableHours: 4, focusMinutes: 25, breakMinutes: 5, dailyGoalMinutes: 180, theme: 'light' } };
  }

  return { DAY, clamp, uid, todayISO, addDays, daysUntil, isValidDate, sm2Lite, subjectWeakness,
           topicScore, generateDailyPlan, gradeFromPercent, gpaCalculator, activityByDay,
           currentStreak, heatmapData, nearestExam, validateSubject, validateTopic,
           sanitizeImport, sampleData };
});
