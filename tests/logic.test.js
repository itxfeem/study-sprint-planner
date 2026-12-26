'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
const TODAY = '2026-12-24';

test('daysUntil / addDays', () => {
  assert.equal(L.daysUntil('2026-12-31', TODAY), 7);
  assert.equal(L.daysUntil('2026-12-20', TODAY), -4);
  assert.equal(L.addDays(TODAY, 6), '2026-12-30');
  assert.equal(L.isValidDate('2026-13-40'), false);
});

test('SM-2-lite: good recall grows 1 -> 6 -> ease-scaled', () => {
  let t = { ease: 2.5, repetitions: 0, interval: 0 };
  t = L.sm2Lite(t, 4, TODAY); assert.equal(t.interval, 1); assert.equal(t.dueDate, '2026-12-25');
  t = L.sm2Lite(t, 4, TODAY); assert.equal(t.interval, 6);
  t = L.sm2Lite(t, 5, TODAY); assert.equal(t.interval, 15); assert.ok(t.ease > 2.5);
  assert.equal(t.status, 'mastered');
});

test('SM-2-lite: lapse resets reps, drops ease, relearn tomorrow', () => {
  const t = L.sm2Lite({ ease: 2.5, repetitions: 4, interval: 30 }, 1, TODAY);
  assert.equal(t.repetitions, 0); assert.equal(t.interval, 1);
  assert.equal(t.ease, 2.3); assert.equal(t.status, 'learning');
  const floor = L.sm2Lite({ ease: 1.35, repetitions: 2, interval: 6 }, 0, TODAY);
  assert.ok(floor.ease >= 1.3);
});

test('daily plan respects budget, caps one subject, prioritises overdue+weak', () => {
  const subs = [
    { id:'a', name:'Quantum', confidence:1, examDate:'2026-12-28' },
    { id:'b', name:'Solid State', confidence:5, examDate:'2027-02-01' }];
  const topics = [
    { id:'t1', subjectId:'a', title:'Perturbation', difficulty:5, estMinutes:60, status:'review', dueDate:'2026-12-22' },
    { id:'t2', subjectId:'a', title:'WKB', difficulty:4, estMinutes:45, status:'new', dueDate:'' },
    { id:'t3', subjectId:'b', title:'Bands', difficulty:2, estMinutes:45, status:'mastered', dueDate:'2027-01-20' }];
  const plan = L.generateDailyPlan(subs, topics, 120, TODAY);
  assert.ok(plan.totalMinutes <= 120);
  assert.equal(plan.blocks[0].topicId, 't1');
  assert.match(plan.blocks[0].reason, /overdue/);
  const aMins = plan.blocks.filter(b=>b.subjectId==='a').reduce((s,b)=>s+b.minutes,0);
  assert.ok(aMins <= Math.ceil(120*0.6));
  assert.equal(L.generateDailyPlan(subs, topics, 0, TODAY).blocks.length, 0);
});

test('GPA calculator: semester GPA, projection, needed GPA feasibility', () => {
  const r = L.gpaCalculator(
    [{credits:3,percent:85},{credits:3,percent:70},{credits:2,percent:60}],
    { completedCredits:90, completedGPA:3.0, remainingCredits:17, targetGPA:3.2 });
  assert.equal(r.totalCredits, 8);
  assert.equal(r.semesterGPA, Math.round((3*4+3*3+2*2.3)/8*100)/100);
  assert.deepEqual(r.rows.map(x=>x.letter), ['A','B','C+']);
  assert.ok(r.neededGPA > 4); assert.equal(r.feasible, false);
  const ok = L.gpaCalculator([], { completedCredits:90, completedGPA:3.4, remainingCredits:17, targetGPA:3.4 });
  assert.equal(ok.neededGPA, 3.4); assert.equal(ok.feasible, true);
  assert.equal(L.gradeFromPercent(49).letter, 'F');
  assert.equal(L.gradeFromPercent(150).percent, 100);
});

test('streak & heatmap', () => {
  const s = [0,1,2,4].map(back => ({ date: L.addDays(TODAY,-back), minutes: 50 }));
  assert.equal(L.currentStreak(s, TODAY), 3);
  // No session today yet: streak still counts through yesterday.
  assert.equal(L.currentStreak(s.filter(x=>x.date!==TODAY), TODAY), 2);
  const heat = L.heatmapData(s, 12, TODAY);
  assert.equal(heat.length, 84);
  assert.equal(heat[heat.length-1].minutes, 50);
  assert.equal(heat[heat.length-1].level, 2);
});

test('validation + import sanitising rejects junk, keeps good data', () => {
  assert.ok(L.validateSubject({ name:'' }).length);
  assert.ok(L.validateSubject({ name:'X', examDate:'nope' }).length);
  assert.equal(L.validateSubject({ name:'X', credits:3, confidence:3 }).length, 0);
  assert.ok(L.validateTopic({ title:'T' }).length); // no subject
  assert.equal(L.sanitizeImport(null), null);
  assert.equal(L.sanitizeImport({ subjects:'x' }), null);
  const clean = L.sanitizeImport({ subjects:[{id:'a',name:'QM',color:'red',credits:99,confidence:9}],
    topics:[{id:'t',subjectId:'a',title:'WKB'},{id:'x',subjectId:'ghost',title:'drop me'}],
    sessions:[{date:'2026-12-24',minutes:99999},{date:'bad',minutes:10}] });
  assert.equal(clean.subjects[0].color, '#2563eb');
  assert.equal(clean.subjects[0].credits, 6);
  assert.equal(clean.topics.length, 1);
  assert.equal(clean.sessions.length, 1);
  assert.equal(clean.sessions[0].minutes, 1440);
});

test('sample semester data is coherent & nearest exam works', () => {
  const d = L.sampleData(TODAY);
  assert.equal(d.subjects.length, 6);
  assert.ok(d.topics.length >= 12);
  const ids = new Set(d.subjects.map(s=>s.id));
  assert.ok(d.topics.every(t => ids.has(t.subjectId)));
  const near = L.nearestExam(d.subjects, TODAY);
  assert.equal(near.subject.name, 'Computational Physics');
  assert.equal(near.days, 11);
  assert.equal(L.currentStreak(d.sessions, TODAY), 7);
  assert.ok(L.subjectWeakness(d.subjects[0], d.topics, TODAY) >
            L.subjectWeakness(d.subjects[3], d.topics, TODAY));
});
