import { binary, dot, efe, entropy, multiply, posterior, random } from './probability.mjs';

const tuples = digits => Array.from({length: 3 ** digits}, (_, index) =>
  Array.from({length: digits}, (_, spot) => Math.floor(index / 3 ** (digits - spot - 1)) % 3));
export const rules = tuples(3);
export const queries = tuples(4);
export const rulePrior = () => rules.map(() => 1 / rules.length);
function color(rule, query) {
  return query[rule[query[1]]];
}
function trueColor(trueRule, query) {
  if (trueRule !== 'outside') return color(rules[trueRule], query);
  const base = color(rules[7], query);
  return query[0] === 2 && query[1] === 1 && query[2] === 0 ? (base + 1) % 3 : base;
}
export function ruleModel(error) {
  return queries.map(query => rules.map(rule => color(rule, query) === query[3] ? 1-error : error));
}
export function ruleInformation(channel, belief, error) {
  const noiseEntropy = entropy(binary(error));
  return channel.map(row => entropy(binary(dot(row, belief))) - noiseEntropy);
}
export function ruleStep({channel, belief, error, true_rule, uniform, selection}) {
  const information = ruleInformation(channel, belief, error);
  const top = Math.max(...information);
  const index = selection === 'max_ig' ? information.findIndex(x => top - x <= 1e-12) : selection;
  const query = queries[index];
  const yes = uniform < (trueColor(true_rule, query) === query[3] ? 1-error : error);
  const updated = posterior(belief, yes ? channel[index] : channel[index].map(x => 1-x));
  return {query_id: index, query, yes, selected_ig: information[index], posterior: updated, entropy: entropy(updated)};
}
export function ruleResult(belief, trueRule, threshold) {
  const confidence = Math.max(...belief);
  const choice = belief.indexOf(confidence);
  const crossed = confidence >= threshold;
  return {confidence, choice, crossed, recovered: crossed && choice === trueRule,
    false_commit: crossed && choice !== trueRule};
}
export function ruleSession({error, true_rule, threshold, uniforms, selection = 'max_ig'}) {
  const channel = ruleModel(error);
  let belief = rulePrior();
  const trace = [];
  for (const [index, uniform] of uniforms.entries()) {
    const row = ruleStep({channel, belief, error, true_rule, uniform,
      selection: selection === 'max_ig' ? selection : selection[index]});
    trace.push(row);
    belief = row.posterior;
    if (ruleResult(belief, true_rule, threshold).crossed) break;
  }
  return {trace, ...ruleResult(belief, true_rule, threshold),
    outside_distinguishable_by_full_table: true_rule === 'outside' ?
      error !== 0.5 && rules.every(rule => queries.some(query => color(rule, query) !== trueColor(true_rule, query))) : null};
}

function solve({horizon, trans, channel, preference, prior}, width) {
  let frontier = [{score: 0, belief: prior, path: []}];
  let evaluated = 0;
  const levels = [];
  for (let depth = 0; depth < horizon; depth++) {
    const children = frontier.flatMap(node => trans.map((transition, action) => {
      const belief = multiply(transition, node.belief);
      return {belief, path: [...node.path, action], score: node.score + efe(belief, channel, preference).efe};
    }));
    evaluated += children.length;
    frontier = width === null ? children : children.sort((a, b) => a.score - b.score).slice(0, width);
    levels.push({evaluated: children.length, retained: frontier.length});
  }
  const best = frontier.reduce((a, b) => b.score < a.score ? b : a);
  return {score: best.score, evaluated, path: best.path, levels};
}
export function planning(input) {
  const exact = solve(input, null);
  const beam = solve(input, input.width);
  return {exact, beam, terminal_candidates: input.trans.length ** input.horizon, regret: beam.score - exact.score};
}
export function seededRuleStreams(seed) {
  return {observation: random(seed), selection: random(seed ^ 0x9E3779B9)};
}
