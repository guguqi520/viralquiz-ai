'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const content = require('../training-content.js');

const requiredLocales = ['en', 'zh-CN', 'es', 'pt-BR', 'ja', 'de', 'fr',...Object.keys(require('../localized-content-new-locales.js').training)];
const requiredTracks = ['logic', 'numbers', 'patterns', 'probability', 'planning', 'words'];
const selected = id => {
  const lesson = content.getLesson(id, 'en');
  return lesson.demo.options[lesson.demo.correctIndex];
};
const assertNonempty = (value, label) => {
  assert.equal(typeof value, 'string', label);
  assert.ok(value.trim().length > 0, label);
  assert.ok(!/\b(?:TODO|TBD|undefined)\b/.test(value), label);
};

test('six tracks contain nineteen complete public lessons in every complete authored locale', () => {
  assert.deepEqual(content.locales, requiredLocales);
  assert.deepEqual(content.tracks.map(track => track.id), requiredTracks);
  assert.equal(content.lessons.length, 19);
  assert.equal(new Set(content.lessons.map(lesson => lesson.id)).size, 19);
  const originalIds = ['logic-order', 'logic-exclusion', 'logic-case-table', 'logic-contradiction', 'numbers-split', 'numbers-compensation', 'numbers-cycle', 'patterns-gaps', 'patterns-alternate', 'probability-outcomes', 'probability-complement', 'planning-routes', 'planning-states', 'words-analogy', 'words-qualifiers'];
  for (const id of originalIds) assert(content.getLesson(id), `The original public lesson ${id} remains available`);
  const referencedIds = [];
  for (const track of content.tracks) {
    assert.equal(track.lessonIds.length, track.id === 'logic' ? 4 : 3);
    referencedIds.push(...track.lessonIds);
    assert.deepEqual(content.getLessons(track.id).map(lesson => lesson.id), track.lessonIds);
    if (track.id !== 'logic') assert.deepEqual(content.getLessons(track.id).map(lesson => lesson.level), ['foundation', 'building', 'building']);
    for (const locale of requiredLocales) {
      assert.ok(Object.hasOwn(track.copy, locale), `${track.id}: ${locale} must be authored, not fallback`);
      const localized = content.getTrack(track.id, locale);
      assertNonempty(localized.title, `${track.id}/${locale} title`);
      assertNonempty(localized.description, `${track.id}/${locale} description`);
    }
  }
  assert.equal(new Set(referencedIds).size, 19);
  for (const lesson of content.lessons) {
    assert.equal(lesson.publicPreview, true);
    assert.ok(requiredTracks.includes(lesson.trackId));
    assert.ok(referencedIds.includes(lesson.id));
    for (const locale of requiredLocales) {
      assert.ok(Object.hasOwn(lesson.copy, locale), `${lesson.id}: ${locale} must be authored, not fallback`);
      const localized = content.getLesson(lesson.id, locale);
      for (const key of ['title', 'method', 'example', 'commonMistake', 'takeaway']) {
        assertNonempty(localized[key], `${lesson.id}/${locale}/${key}`);
      }
      assert.equal(localized.steps.length, 3);
      localized.steps.forEach(step => assertNonempty(step, `${lesson.id}/${locale}/step`));
      assertNonempty(localized.demo.question, `${lesson.id}/${locale}/question`);
      assertNonempty(localized.demo.explanation, `${lesson.id}/${locale}/explanation`);
      assert.equal(localized.demo.options.length, 4);
      assert.equal(new Set(localized.demo.options).size, 4, `${lesson.id}/${locale} ambiguous duplicate options`);
      localized.demo.options.forEach(option => assertNonempty(option, `${lesson.id}/${locale}/option`));
      assert.ok(Number.isInteger(localized.demo.correctIndex));
      assert.ok(localized.demo.correctIndex >= 0 && localized.demo.correctIndex < 4);
      assert.equal(localized.demo.correctIndex, lesson.copy.en.demo.correctIndex);
      if (locale !== 'en') {
        for (const key of ['title', 'method', 'example', 'commonMistake', 'takeaway']) {
          assert.notEqual(localized[key], lesson.copy.en[key], `${lesson.id}/${locale}/${key} left in English`);
        }
      }
    }
  }
});

test('eighteen course units map to authored methods, retain recommended order and disclose member locales', () => {
  const expected = {
    logic: [['logic-ordering', 'logic-order'], ['logic-exclusion', 'logic-exclusion'], ['logic-case-table', 'logic-case-table']],
    numbers: [['numbers-decomposition', 'numbers-split'], ['numbers-compensation', 'numbers-compensation'], ['numbers-cycles', 'numbers-cycle']],
    patterns: [['patterns-differences', 'patterns-gaps'], ['patterns-interleaving', 'patterns-alternate'], ['patterns-rule-check', 'patterns-rules']],
    probability: [['probability-counting', 'probability-outcomes'], ['probability-complement', 'probability-complement'], ['probability-two-draws', 'probability-without-replacement']],
    planning: [['planning-routes', 'planning-routes'], ['planning-states', 'planning-states'], ['planning-scheduling', 'planning-scheduling']],
    words: [['words-relations', 'words-analogy'], ['words-quantifiers', 'words-qualifiers'], ['words-conditionals', 'words-conditionals']]
  };
  assert.equal(content.units.length, 18);
  assert.equal(Object.isFrozen(content.units), true);
  assert.equal(content.units.every(unit => Object.isFrozen(unit) && Object.isFrozen(unit.practiceLocales) && Object.isFrozen(unit.prerequisiteUnitIds)), true);
  for (const [trackId, mapping] of Object.entries(expected)) {
    for (const locale of requiredLocales) {
      const units = content.getUnits(trackId, locale);
      assert.deepEqual(units.map(unit => [unit.id, unit.lessonId]), mapping);
      units.forEach((unit, index) => {
        assert.equal(unit.trackId, trackId);
        assert.equal(unit.sequence, index + 1);
        assert.deepEqual(unit.prerequisiteUnitIds, index ? [mapping[index - 1][0]] : []);
        assert.deepEqual(unit.practiceLocales, ['en', 'zh-CN']);
        const lesson = content.getLesson(unit.lessonId, locale);
        assert.equal(lesson.trackId, trackId);
        assert.equal(unit.title, lesson.title);
        assert.equal(unit.description, lesson.method);
        assert.deepEqual(content.getUnit(unit.id, locale), unit);
      });
    }
  }
  assert.deepEqual(content.getUnits('missing', 'en'), []);
  assert.equal(content.getUnit('missing', 'en'), null);
  assert.equal(content.getUnit('logic-contradiction', 'en'), null, 'The original opposite-statements lesson remains mixed practice, not a new unit');
  const copy = content.getUnit('logic-exclusion', 'en');
  copy.practiceLocales.push('fr');copy.prerequisiteUnitIds[0] = 'missing';copy.title = 'Changed';
  const unchanged = content.getUnit('logic-exclusion', 'en');
  assert.deepEqual(unchanged.practiceLocales, ['en', 'zh-CN']);assert.deepEqual(unchanged.prerequisiteUnitIds, ['logic-ordering']);assert.notEqual(unchanged.title, 'Changed');
});

test('language aliases, missing IDs and browser export work without mutating the source catalog', () => {
  assert.equal(content.resolveLocale('zh'), 'zh-CN');
  assert.equal(content.resolveLocale('zh-Hans'), 'zh-CN');
  assert.equal(content.resolveLocale('pt'), 'pt-BR');
  assert.equal(content.resolveLocale('pt_BR'), 'pt-BR');
  assert.equal(content.resolveLocale('es-MX'), 'es');
  assert.equal(content.resolveLocale('en-AU'), 'en');
  assert.equal(content.resolveLocale('unsupported'), 'en');
  assert.equal(content.getLesson('missing'), null);
  assert.equal(content.getTrack('missing'), null);
  assert.deepEqual(content.getLessons('missing'), []);
  const localized = content.getLesson('logic-order', 'en');
  localized.steps[0] = 'changed';
  localized.demo.options[0] = 'changed';
  assert.notEqual(content.getLesson('logic-order', 'en').steps[0], 'changed');
  assert.notEqual(content.getLesson('logic-order', 'en').demo.options[0], 'changed');
  const sandbox = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../training-content.js'), 'utf8'), sandbox);
  assert.equal(sandbox.VQTrainingContent.getTracks('fr').length, 6);
  assert.equal(sandbox.VQTrainingContent.getLesson('numbers-split', 'ja').demo.correctIndex, 1);
});

test('order and contradiction checks have exactly one logically forced answer', () => {
  const order = content.getLesson('logic-order').demo;
  const validOptions = order.options.map(text => text.split(', ')).map(order => order.indexOf('F') < order.indexOf('D') && order.indexOf('D') < order.indexOf('E'));
  assert.equal(validOptions.filter(Boolean).length, 1);
  assert.equal(validOptions.indexOf(true), order.correctIndex);
  const states = [false, true].flatMap(x => [false, true].map(y => ({ x, y })));
  const exactlyTwo = states.filter(({ x, y }) => Number(x) + Number(y) + Number(!x) === 2);
  const universal = [s => s.x, s => !s.x, s => !s.y, s => s.y].map(predicate => exactlyTwo.every(predicate));
  assert.equal(universal.filter(Boolean).length, 1);
  assert.equal(universal.indexOf(true), content.getLesson('logic-contradiction').demo.correctIndex);
});

test('arithmetic, cyclic and explicitly specified pattern answers are valid', () => {
  assert.equal(Number(selected('numbers-split')), 59 + 26);
  assert.equal(48 + 20 + 7, 75);
  assert.equal(Number(selected('numbers-compensation')), 302 - 98);
  assert.equal(200 + 46 - 1, 199 + 46);
  assert.equal(302 - 100 + 2, 302 - 98);
  assert.equal(selected('numbers-cycle'), 'ABCD'.repeat(5)[18]);
  assert.equal('ABCD'.repeat(4)[13], 'B');
  const terms = [3, 8, 15, 24];
  const gaps = terms.slice(1).map((value, index) => value - terms[index]);
  assert.deepEqual(gaps, [5, 7, 9]);
  assert.equal(Number(selected('patterns-gaps')), terms.at(-1) + gaps.at(-1) + 2);
  const alternating = Array.from({ length: 8 }, (_, index) => (index % 2 === 0 ? 3 : 12) * (Math.floor(index / 2) + 1));
  assert.deepEqual(alternating.slice(0, 6), [3, 12, 6, 24, 9, 36]);
  assert.equal(Number(selected('patterns-alternate')), alternating[6]);
});

test('exclusion and case-table checks have one forced answer without guessing a remaining case', () => {
  const fruits = ['Apple', 'Pear', 'Plum'];
  const permutations = fruits.flatMap(p => fruits.filter(q => q !== p).flatMap(q => fruits.filter(r => r !== p && r !== q).map(r => ({ p, q, r }))));
  assert.equal(permutations.length, 6);
  const valid = permutations.filter(state => state.p === 'Pear' && state.r !== 'Plum');
  assert.equal(valid.length, 1);
  assert.equal(valid[0].q, selected('logic-exclusion'));
  const worked = permutations.filter(state => state.p === 'Apple' && state.q !== 'Pear');
  assert.equal(worked.length, 1);assert.equal(worked[0].q, 'Plum');assert.equal(worked[0].r, 'Pear');

  const states = [false, true].flatMap(red => [false, true].map(blue => ({ red, blue })));
  const remaining = states.filter(({ red, blue }) => (!red || blue) && (red || blue));
  assert.equal(remaining.length, 2, 'The example must distinguish a possible red state from a forced blue state');
  const conclusions = [state => state.red, state => !state.red, state => !state.blue, state => state.blue].map(predicate => remaining.every(predicate));
  assert.equal(conclusions.filter(Boolean).length, 1);
  assert.equal(conclusions.indexOf(true), content.getLesson('logic-case-table').demo.correctIndex);
  const workedCases = states.filter(({ red: a, blue: b }) => (!a || b) && !b);
  assert.deepEqual(workedCases, [{ red: false, blue: false }]);
});

test('probability checks agree with exhaustive equally likely outcome enumeration', () => {
  const fraction = text => text.split('/').map(Number).reduce((a, b) => a / b);
  const dice = Array.from({ length: 6 }, (_, index) => index + 1);
  const outcomes = dice.flatMap(first => dice.map(second => [first, second]));
  const totalThree = outcomes.filter(([first, second]) => first + second === 3).length / outcomes.length;
  assert.equal(fraction(selected('probability-outcomes')), totalThree);
  assert.equal(content.getLesson('probability-outcomes').demo.options.filter(option => fraction(option) === totalThree).length, 1);
  const triples = [0, 1].flatMap(a => [0, 1].flatMap(b => [0, 1].map(c => [a, b, c])));
  const atLeastOne = triples.filter(tosses => tosses.some(Boolean)).length / triples.length;
  assert.equal(fraction(selected('probability-complement')), atLeastOne);
  assert.equal(content.getLesson('probability-complement').demo.options.filter(option => fraction(option) === atLeastOne).length, 1);
  const pairs = [0, 1].flatMap(a => [0, 1].map(b => [a, b]));
  assert.equal(pairs.filter(([a, b]) => a + b === 1).length / pairs.length, 1 / 2);
  assert.equal(pairs.filter(tosses => tosses.some(Boolean)).length / pairs.length, 3 / 4);
});

test('planning examples minimise whole-route cost and coin count, not the first move', () => {
  const routeTotals = [[1, 8], [3, 4]].map(costs => costs.reduce((sum, cost) => sum + cost, 0));
  assert.equal(routeTotals.indexOf(Math.min(...routeTotals)), content.getLesson('planning-routes').demo.correctIndex);
  assert.ok(4 + 3 < 2 + 9);
  const exhaustiveMinimum = target => {
    const counts = [];
    for (let ones = 0; ones <= target; ones++) {
      for (let threes = 0; threes <= target; threes++) {
        for (let fours = 0; fours <= target; fours++) {
          if (ones + 3 * threes + 4 * fours === target) counts.push(ones + threes + fours);
        }
      }
    }
    return Math.min(...counts);
  };
  assert.deepEqual([2, 3, 5, 6, 8].map(exhaustiveMinimum), [2, 1, 2, 2, 2]);
  assert.equal(Number(selected('planning-states')), exhaustiveMinimum(8));
});

test('the all-qualifier lesson allows the implication but does not reverse it', () => {
  const values = [false, true];
  const worlds = values.flatMap(badge0 => values.flatMap(round0 => values.flatMap(badge1 => values.map(round1 => [
    { badge: badge0, round: round0 }, { badge: badge1, round: round1 }
  ]))));
  const legalWorlds = worlds.filter(world => world[0].badge && world.every(item => !item.badge || item.round));
  const assertions = [world => world[0].round, world => world.every(item => !item.round || item.badge), world => !world[0].round, world => world.every(item => !item.badge)];
  const alwaysTrue = assertions.map(assertion => legalWorlds.every(assertion));
  assert.equal(alwaysTrue.filter(Boolean).length, 1);
  assert.equal(alwaysTrue.indexOf(true), content.getLesson('words-qualifiers').demo.correctIndex);
});

test('finite candidate rules are checked against every transition, not just the first', () => {
  const sequence = [2, 7, 22, 67];
  const candidates = [n => n + 5, n => n * 3, n => n * 3 + 1, n => n * 3 - 1];
  const matches = candidates.map(rule => sequence.slice(1).every((next, index) => rule(sequence[index]) === next));
  assert.equal(matches.filter(Boolean).length, 1);
  assert.equal(matches.indexOf(true), content.getLesson('patterns-rules').demo.correctIndex);
  assert.equal(candidates[0](sequence[0]), sequence[1], 'The tempting addition rule really matches the first transition');
  assert.notEqual(candidates[0](sequence[1]), sequence[2], 'Later evidence must rule that candidate out');
  const worked = [4, 9, 19, 39];
  assert.deepEqual([n => n + 5, n => n * 2, n => n * 2 + 1, n => n * n]
    .map(rule => worked.slice(1).every((next, index) => rule(worked[index]) === next)), [false, false, true, false]);
});

test('without-replacement preview counts distinct ordered draws and both allowed colour orders', () => {
  const fraction = text => text.split('/').map(Number).reduce((a, b) => a / b);
  const balls = ['R1', 'R2', 'R3', 'G1', 'G2'];
  const ordered = balls.flatMap(first => balls.filter(second => first !== second).map(second => [first, second]));
  assert.equal(ordered.length, 20);
  const differentColours = ordered.filter(([first, second]) => first[0] !== second[0]).length / ordered.length;
  assert.equal(differentColours, 3 / 5);
  assert.equal(fraction(selected('probability-without-replacement')), differentColours);
  assert.equal(content.getLesson('probability-without-replacement').demo.options.filter(option => fraction(option) === differentColours).length, 1);
  const workedBalls = ['B1', 'B2', 'B3', 'B4', 'Y1', 'Y2'];
  const workedPairs = workedBalls.flatMap(first => workedBalls.filter(second => first !== second).map(second => [first, second]));
  assert.equal(workedPairs.filter(([first, second]) => first[0] === 'B' && second[0] === 'Y').length / workedPairs.length, 4 / 15);
});

test('parallel scheduling preview agrees with all feasible small start-time assignments', () => {
  const earliest = (a, b, c, d) => {
    const finishes = [];
    for (let startB = 0; startB <= 16; startB++) {
      for (let startC = 0; startC <= 16; startC++) {
        for (let startD = 0; startD <= 16; startD++) {
          if (startB >= a && startC >= a && startD >= startB + b && startD >= startC + c) finishes.push(startD + d);
        }
      }
    }
    return Math.min(...finishes);
  };
  assert.equal(earliest(3, 4, 6, 2), 11);
  const answer = earliest(2, 5, 4, 2);
  assert.equal(answer, 9);
  assert.equal(Number(selected('planning-scheduling').match(/\d+/)[0]), answer);
  assert.notEqual(answer, 2 + 5 + 4 + 2, 'Parallel branches are not forced into a sequential sum');
});

test('conditional preview preserves marking semantics and rejects reversal in a complete small model', () => {
  const values = [false, true];
  const worlds = values.flatMap(marked0 => values.flatMap(red0 => values.flatMap(marked1 => values.map(red1 => [
    { marked: marked0, red: red0 }, { marked: marked1, red: red1 }
  ]))));
  const legal = worlds.filter(world => !world[0].red && world.every(parcel => !parcel.marked || parcel.red));
  assert(legal.length > 0);
  const claims = [
    legal.every(world => world[0].marked),
    legal.every(world => !world[0].marked),
    legal.every(world => world.every(parcel => !parcel.red || parcel.marked)),
    legal.some(world => world[0].marked) && legal.some(world => !world[0].marked)
  ];
  assert.deepEqual(claims, [false, true, false, false]);
  assert.equal(claims.indexOf(true), content.getLesson('words-conditionals').demo.correctIndex);
  const states = values.flatMap(lit => values.map(active => ({ lit, active }))).filter(({ lit, active }) => !lit || active);
  assert(states.filter(state => state.lit).every(state => state.active));
  assert(states.some(state => state.active && !state.lit), 'Only-if does not make the converse necessary');
});
