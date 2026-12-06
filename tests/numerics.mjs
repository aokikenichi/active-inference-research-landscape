import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {bayesianView, betaDensity, freeEnergyView, uncertainty} from '../src/scripts/labs/inference.mjs';
import {advanceMaze, compareTrials, replayEpisode, rlPolicies, scoreMaze, startMaze} from '../src/scripts/labs/maze.mjs';
import {planning, ruleSession} from '../src/scripts/labs/search-models.mjs';
import {random} from '../src/scripts/labs/probability.mjs';

const fixtureDirectory = new URL('../labs/expected_outputs/', import.meta.url);
const operations = [bayesianView, x => 'observation' in x ? bayesianView(x) : freeEnergyView(x),
  scoreMaze, x => 'q' in x ? replayEpisode(x) : rlPolicies(x), uncertainty, ruleSession, planning];
const integerFields = new Set(['query_id','choice','evaluated','terminal_candidates','query','path']);
function compare(actual, expected, tolerance, path = '', field = '') {
  if (typeof expected === 'number' && !integerFields.has(field)) {
    assert.ok(Number.isFinite(actual), path);
    const error = Math.abs(actual - expected);
    assert.ok(error <= tolerance[0] + tolerance[1] * Math.abs(expected), `${path}: ${actual} != ${expected}`);
    return;
  }
  if (Array.isArray(expected)) {
    assert.ok(Array.isArray(actual), path);
    assert.equal(actual.length, expected.length, path);
    expected.forEach((item, i) => compare(actual[i], item, tolerance, `${path}[${i}]`, field));
    return;
  }
  if (expected !== null && typeof expected === 'object') {
    for (const [key, value] of Object.entries(expected)) {
      assert.ok(Object.hasOwn(actual, key), `${path}.${key}`);
      compare(actual[key], value, tolerance, `${path}.${key}`, key);
    }
    return;
  }
  assert.equal(actual, expected, path);
}
const results = [];
for (const file of readdirSync(fixtureDirectory).sort()) {
  const payload = JSON.parse(readFileSync(new URL(file, fixtureDirectory)));
  const op = operations[Number(payload.lab_id.slice(-2)) - 1];
  for (const test of payload.cases) {
    try {
      compare(op(test.input), test.expected, [payload.abs_tolerance, payload.relative_tolerance]);
      results.push({lab: payload.lab_id, name: test.name, result: 'Pass'});
    } catch (error) {
      results.push({lab: payload.lab_id, name: test.name, result: 'Fail', error: error.message});
    }
  }
}
assert.equal(results.length, 40);
const failures = results.filter(row => row.result === 'Fail');
for (const row of results) console.log(row.result, row.lab, row.name, row.error ?? '');
assert.equal(failures.length, 0, 'fixed numerical fixtures');
const rng = random(42);
assert.equal(rng(), 11355432 / 2**32);
assert.equal(rng(), 2836018348 / 2**32);
assert.ok(random(0)() > 0);
const input = {reliability: .88, prior_r: .65, cost: .1, preference_scale: 3, precision: 5,
  process_reliability: .9, seed: 42, epsilon: .12, alpha: .14, info_weight: .5, runs: 3, episodes: 20};
const runMaze = () => advanceMaze(input, advanceMaze(input, startMaze(input, scoreMaze(input), 'sample')));
assert.deepEqual(runMaze(), runMaze());
assert.deepEqual(compareTrials(input), compareTrials(input));
const uncertain = scoreMaze({...input, reliability: .5});
const uniform = scoreMaze({...input, precision: 0});
assert.ok(uncertain.every(x => Math.abs(x.cue_information) < 1e-12));
assert.ok(uniform.every(x => x.policy_posterior === 1/6));
const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-10,`${a} != ${b}`);
close(betaDensity(1,1)(.5),1);
close(betaDensity(2,2)(.5),1.5);
const efeInput = JSON.parse(readFileSync(new URL('LAB-02.json',fixtureDirectory))).cases[2].input;
const energy = freeEnergyView(efeInput);
close(energy.matched.efe,energy.matched.risk+energy.matched.ambiguity);
close(energy.matched.efe,-energy.matched.epistemic-energy.matched.pragmatic);
close(energy.mismatch.efe-energy.matched.efe,energy.mismatch.posterior_gap);
close(energy.future_vfe_exact,energy.future_vfe_entropy);
const bayes = bayesianView({prior_r:.5,noise:.2,observation:'R',q_right:.5});
close(bayes.exact.vfe,-Math.log(.5));
close(bayes.trial_vfe-bayes.exact.vfe,.5*Math.log(.5/.2)+.5*Math.log(.5/.8));
console.log('Pass independent VFE and EFE identities and Beta density checkpoints');
console.log('Pass 40 fixed cases, xorshift32 vectors, seeded maze and Q replay, independent precision and reliability');
