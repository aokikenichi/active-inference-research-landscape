import { binary, efe, multiply, posterior, random, sample, softmax, sum } from './probability.mjs';

const actions = ['skip', 'cue', 'left', 'right'];
const outcomes = ['start', 'neutral', 'cue-L', 'cue-R', 'hit', 'miss'];
export const policies = [
  ['direct-L', 0, [2, 2]], ['direct-R', 0, [3, 3]],
  ['cue-follow', 1, [2, 3]], ['cue-invert', 1, [3, 2]],
  ['cue-always-L', 1, [2, 2]], ['cue-always-R', 1, [3, 3]],
];
export function tensors(reliability) {
  const channel = [
    [1, 1, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 1, 1, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, reliability, 1-reliability, 0, 0, 0, 0],
    [0, 0, 0, 0, 1-reliability, reliability, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 1, 1, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 1, 1],
  ];
  const transitions = actions.map((_, action) => Array.from({length: 10}, (_, target) =>
    Array.from({length: 10}, (_, state) => {
      const side = state % 2;
      if (state < 2 && action < 2) return Number(target === 2 + 2 * action + side);
      if (state >= 2 && state < 6 && action >= 2) return Number(target === (side === action - 2 ? 6 : 8) + side);
      return Number(target === state);
    })));
  return {channel, transitions};
}
export function scoreMaze({reliability, prior_r, cost, preference_scale, precision = 0}) {
  const {channel, transitions} = tensors(reliability);
  const prior = [...binary(prior_r), ...Array(8).fill(0)];
  const scale = preference_scale;
  const preference = softmax([0, 0, -scale * cost, -scale * cost, scale, 0]);
  const scores = policies.map(([policy, first, decisions]) => {
    const prediction = multiply(transitions[first], prior);
    const terms = efe(prediction, channel, preference);
    let total = terms.efe;
    let reward = -cost * first;
    let totalInformation = terms.epistemic;
    const branches = [];
    for (const [o, probability] of terms.outcome.entries()) {
      if (probability === 0) continue;
      const action = decisions[Number(o === 3)];
      const updated = posterior(prediction, channel[o]);
      const next_state = multiply(transitions[action], updated);
      const next = efe(next_state, channel, preference);
      total += probability * next.efe;
      reward += probability * next.outcome[4];
      totalInformation += probability * next.epistemic;
      branches.push({outcome: outcomes[o], probability, posterior: updated,
        next_action: actions[action], next_state, efe_terms: next});
    }
    return {policy, efe: total, reward, cue_information: terms.epistemic,
      total_information: totalInformation, branches};
  });
  const probabilities = softmax(scores.map(x => -precision * x.efe));
  return scores.map((x, i) => ({...x, policy_posterior: probabilities[i]}));
}

export function startMaze(input, scores, policyName) {
  const environment = random(input.seed);
  const choice = random(input.seed ^ 0x9E3779B9);
  const side = Number(environment() < input.prior_r);
  const cue = environment() < input.process_reliability ? side : 1 - side;
  const policyIndex = policyName === 'sample' ? sample(scores.map(s => s.policy_posterior), choice()) :
    policies.findIndex(policy => policy[0] === policyName);
  return {side, cue, policyIndex, step: 0, trace: []};
}
export function advanceMaze(input, state) {
  const [name, sense, decisions] = policies[state.policyIndex];
  if (state.step === 0) {
    const prior = binary(input.prior_r);
    const likelihood = state.cue === 0 ? [input.reliability, 1-input.reliability] : [1-input.reliability, input.reliability];
    const belief = sense ? posterior(prior, likelihood) : prior;
    const seen = sense ? 'cue-' + ['L', 'R'][state.cue] : 'neutral';
    return {...state, name, step: 1, belief, trace: [seen]};
  }
  if (state.step === 1) {
    const choice = decisions[sense ? state.cue : 0] - 2;
    const hit = Number(choice === state.side);
    const finalBelief = posterior(state.belief, [0, 1].map(side => Number(Number(choice === side) === hit)));
    return {...state, step: 2, belief: finalBelief, choice, hit,
      reward: hit - input.cost * sense, trace: [...state.trace, hit ? 'hit' : 'miss']};
  }
  return state;
}

export function rlPolicies(input) {
  const scores = scoreMaze(input);
  const select = fn => {
    const values = scores.map(fn);
    const top = Math.max(...values);
    return scores[values.findIndex(value => top - value <= 1e-12)].policy;
  };
  return {
    bayes_reward: select(s => s.reward),
    bayes_info: select(s => s.reward + input.info_weight * s.total_information),
    aif: select(s => -s.efe),
    info_bonus_cue_only: select(s => s.reward + input.info_weight * s.cue_information),
    policies: scores.map(s => ({id: s.policy, return: s.reward, cue_ig: s.cue_information,
      total_ig: s.total_information, efe: s.efe})),
  };
}
export function replayEpisode({q, actions: chosen, side, cue, cost, alpha}) {
  const sensed = Number(chosen[0] === 'cue');
  const direction = Number(chosen[1] === 'R');
  const state = sensed ? cue + 2 : 1;
  const hit = Number(side === direction);
  const updated = q.map(row => row.slice());
  updated[state][direction] += alpha * (hit - updated[state][direction]);
  updated[0][sensed] += alpha * (-cost * sensed + Math.max(...updated[state]) - updated[0][sensed]);
  return {reward: hit - cost * sensed, q: updated, cue_exposed: Boolean(sensed)};
}

function intervals(data) {
  const mean = sum(data) / data.length;
  const interval = data.length < 2 ? null : 1.96 * Math.sqrt(sum(data.map(x => (x-mean)**2)) / (data.length-1) / data.length);
  return {mean, interval};
}
export function compareTrials(input) {
  const chosen = rlPolicies(input);
  const models = ['Random', 'Greedy', 'ε-greedy Q', 'Bayes reward', 'Bayes information', 'Active Inference', 'Cue-only bonus'];
  const planned = [chosen.bayes_reward, chosen.bayes_info, chosen.aif, chosen.info_bonus_cue_only]
    .map(name => policies.find(policy => policy[0] === name));
  const environment = random(input.seed);
  const actionRandom = random(input.seed ^ 0x9E3779B9);
  const stats = models.map(() => []);
  let q;
  for (let run = 0; run < input.runs; run++) {
    q = Array.from({length: 4}, () => [0, 0]);
    const totals = models.map(() => [0, 0, 0]);
    const pick = row => actionRandom() < input.epsilon ? Number(actionRandom() < 0.5) : Number(row[1] > row[0]);
    for (let i = 0; i < input.episodes; i++) {
      const side = Number(environment() < input.prior_r);
      const cue = environment() < input.reliability ? side : 1 - side;
      const qSense = pick(q[0]);
      const qDirection = pick(q[qSense ? cue + 2 : 1]);
      const learned = replayEpisode({q, side, cue, cost: input.cost, alpha: input.alpha,
        actions: [qSense ? 'cue' : 'skip', qDirection ? 'R' : 'L']});
      q = learned.q;
      const choices = [[Number(actionRandom() < 0.5), Number(actionRandom() < 0.5)],
        [0, Number(input.prior_r > 0.5)], [qSense, qDirection],
        ...planned.map(([, sense, decisions]) => [sense, decisions[sense ? cue : 0] - 2])];
      choices.forEach(([sense, direction], index) => {
        const hit = Number(side === direction);
        totals[index][0] += hit - input.cost * sense;
        totals[index][1] += hit;
        totals[index][2] += sense;
      });
    }
    totals.forEach((values, index) => stats[index].push(values.map(value => value / input.episodes)));
  }
  return {rows: models.map((model, index) => ({model, metrics: [0, 1, 2].map(j => intervals(stats[index].map(row => row[j])))})), q};
}
