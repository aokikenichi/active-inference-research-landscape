// Categorical probabilities use natural logarithms and the 0 log 0 convention.
export const sum = values => values.reduce((a, b) => a + b, 0);
export const dot = (a, b) => sum(a.map((value, index) => value * b[index]));
export const multiply = (matrix, vector) => matrix.map(row => dot(row, vector));
export const xlog = (x, y) => x === 0 ? 0 : x * Math.log(y);
export const entropy = p => -sum(p.map(value => xlog(value, value)));
export const kl = (p, q) => sum(p.map((value, index) => value === 0 ? 0 : value * Math.log(value / q[index])));
export function normalize(weights) {
  const total = sum(weights);
  if (!(total > 0) || weights.some(x => !Number.isFinite(x) || x < 0)) {
    throw new RangeError('観測の予測確率が0か、入力が無効です。現在の設定を確認してください。');
  }
  return weights.map(value => value / total);
}
export const posterior = (prior, likelihood) => normalize(prior.map((value, index) => value * likelihood[index]));
export const softmax = logits => normalize(logits.map(x => Math.exp(x - Math.max(...logits))));
export const binary = p => [1 - p, p];
export const symmetricChannel = p => [[p, 1 - p], [1 - p, p]];
export function information(prior, channel) {
  const outcome = multiply(channel, prior);
  const ambiguity = dot(prior, prior.map((_, s) => entropy(channel.map(row => row[s]))));
  return { outcome, ambiguity, epistemic: entropy(outcome) - ambiguity };
}
export function efe(prior, channel, preference, target) {
  const { outcome, ambiguity, epistemic } = information(prior, channel);
  let direct = 0;
  let gap = 0;
  for (const [o, weight] of outcome.entries()) {
    if (weight === 0) continue;
    const joint = prior.map((p, s) => p * channel[o][s]);
    const conditional = joint.map(x => x / weight);
    const desired = target?.[o] ?? conditional;
    gap += weight * kl(conditional, desired);
    direct += sum(joint.map((x, s) => xlog(x, prior[s]) - xlog(x, preference[o] * desired[s])));
  }
  const pragmatic = sum(outcome.map((x, o) => xlog(x, preference[o])));
  return { efe: direct, epistemic, pragmatic, risk: kl(outcome, preference), ambiguity, posterior_gap: gap, outcome };
}
export function vfe(q, prior, likelihood) {
  const joint = prior.map((p, s) => p * likelihood[s]);
  const elbo = sum(q.map((p, s) => xlog(p, joint[s]) - xlog(p, p)));
  return {
    vfe: kl(q, joint), negative_elbo: -elbo, elbo,
    negative_log_evidence: -Math.log(sum(joint)), posterior_gap: kl(q, normalize(joint)),
    complexity: kl(q, prior), negative_accuracy: -sum(q.map((p, s) => xlog(p, likelihood[s]))),
  };
}
export function random(seed) {
  let state = (seed >>> 0) || 0x6D2B79F5;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}
export function sample(probabilities, uniform) {
  let cumulative = 0;
  for (const [index, probability] of probabilities.entries()) {
    cumulative += probability;
    if (uniform < cumulative) return index;
  }
  return probabilities.findLastIndex(value => value > 0);
}
