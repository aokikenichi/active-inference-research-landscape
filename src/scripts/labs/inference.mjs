import { binary, dot, efe, entropy, information, kl, multiply, posterior, sum, symmetricChannel, vfe } from './probability.mjs';

export function bayesianView({prior_r, noise, observation, q_right = prior_r}) {
  const prior = binary(prior_r);
  const likelihood = observation === 'R' ? [noise, 1 - noise] : [1 - noise, noise];
  if (dot(prior, likelihood) === 0) return {error: 'impossible_observation'};
  const exact = posterior(prior, likelihood);
  const trial = vfe(binary(q_right), prior, likelihood).vfe;
  return {
    posterior: exact, likelihood, entropy_prior: entropy(prior), entropy_posterior: entropy(exact),
    exact: vfe(exact, prior, likelihood), trial_vfe: Number.isFinite(trial) ? trial : null,
    trial_vfe_status: Number.isFinite(trial) ? 'finite' : 'infinite',
  };
}

export function freeEnergyView(config) {
  const {channel, preference, preferred_state: preferred, preferred_channel: changed,
    gfe_transition_prior: rho, mismatched_posterior: mismatchTarget} = config;
  const p = Array.isArray(config.policy_state_r) ? config.policy_state_r[0] : config.policy_state_r;
  const q = binary(p);
  const matched = efe(q, channel, preference);
  const mismatch = efe(q, channel, preference, mismatchTarget);
  const out = matched.outcome;
  const joint = channel.map(row => row.map((x, s) => x * q[s]));
  const conditional = joint.map((row, o) => row.map(x => x / out[o]));
  const stateOut = multiply(channel, preferred);
  const changedOut = multiply(changed, preferred);
  const stateJoint = channel.map(row => row.map((x, s) => x * preferred[s]));
  const changedJoint = changed.map(row => row.map((x, s) => x * preferred[s]));
  const stateTarget = stateJoint.map((row, o) => row.map(x => x / stateOut[o]));
  const changedTarget = changedJoint.map((row, o) => row.map(x => x / changedOut[o]));
  const z = q.map((_, s) => dot(preference, channel.map(row => row[s])));
  const tilted = channel.map((row, o) => row.map((x, s) => x * preference[o] / z[s]));
  const gfe = sum(joint.map((row, o) => sum(row.map((x, s) =>
    x * (Math.log(out[o]) + Math.log(q[s]) - Math.log(rho[s]) - Math.log(tilted[o][s]))))));
  return {
    policy_state_r: p, matched, mismatch,
    risk_with_state_preference: kl(q, preferred), state_preference_induced_outcomes: stateOut,
    induced_outcome_risk: kl(out, stateOut),
    state_to_outcome_gap: dot(out, conditional.map((x, o) => kl(x, stateTarget[o]))),
    future_vfe_exact: dot(out, conditional.map((x, o) => vfe(x, q, channel[o]).vfe)),
    future_vfe_entropy: entropy(out), gfe_future_stage: gfe, gfe_state_cost: kl(q, rho),
    gfe_preference_normalizer: dot(q, z.map(Math.log)), feef_full_joint: kl(joint.flat(), changedJoint.flat()),
    same_target_efe: efe(q, channel, changedOut, changedTarget).efe,
    feef_same_likelihood: kl(joint.flat(), stateJoint.flat()), feef_other_outcome_kl: kl(out, changedOut),
    feef_other_posterior_kl: dot(out, conditional.map((x, o) => kl(x, changedTarget[o]))),
    feef_matched_posterior: kl(out, preference),
  };
}

function digamma(x) {
  let shift = 0;
  while (x < 16) {
    shift -= 1 / x;
    x += 1;
  }
  const t = 1 / (x * x);
  return shift + Math.log(x) - 1 / (2 * x) + t * (-1/12 + t * (1/120 + t * (-1/252 + t * (1/240 - t/132))));
}
export function uncertainty({reliability, alpha, beta, observation}) {
  const prior = [0.5, 0.5];
  const channel = symmetricChannel(reliability);
  const p = alpha / (alpha + beta);
  const expectedEntropy = digamma(alpha + beta + 1) - p * digamma(alpha + 1) - (1 - p) * digamma(beta + 1);
  return {
    categorical_posterior: posterior(prior, channel[observation]),
    categorical_information_nats: information(prior, channel).epistemic,
    beta_information_nats: entropy(binary(p)) - expectedEntropy,
    beta_predictive_mean: p, beta_posterior: [alpha + observation, beta + 1 - observation],
  };
}

// Stirling with recurrence is accurate across the supported Beta parameters.
function logGamma(x) {
  let correction = 0;
  while (x < 16) {
    correction -= Math.log(x);
    x += 1;
  }
  const t = 1 / (x * x);
  return correction + (x - .5)*Math.log(x) - x + .5*Math.log(2*Math.PI) +
    (1/12 + t*(-1/360 + t*(1/1260 + t*(-1/1680 + t/1188))))/x;
}
export function betaDensity(alpha,beta) {
  const logNormalizer = logGamma(alpha + beta) - logGamma(alpha) - logGamma(beta);
  return x => Math.exp(logNormalizer + (alpha - 1)*Math.log(x) + (beta - 1)*Math.log1p(-x));
}
