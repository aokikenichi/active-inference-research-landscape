from itertools import product

import numpy as np

from common.probability import bernoulli_summary, entropy, posterior, summary


def hypothesis_table(error):
    rules = np.array(list(product(range(3), repeat=3)))
    queries = np.array(list(product(range(3), repeat=4)))
    colors, guess = queries[:, :3], queries[:, 3]
    relevant = rules[:, colors[:, 1]].T
    target = np.take_along_axis(colors, relevant, axis=1)
    likelihood = np.where(target == guess[:, None], 1 - error, error)
    return rules, queries, likelihood


def trajectory(method, likelihood, noise_uniform, rng, true_rule, threshold, queries, prior, keep):
    belief = prior.copy()
    used = len(noise_uniform)
    trace = []
    confident = False
    conditional_h = entropy(np.stack((likelihood, 1-likelihood)), axis=0)
    for t, uniform in enumerate(noise_uniform, 1):
        expected = likelihood @ belief
        info = entropy(np.stack((expected, 1 - expected)), axis=0) - conditional_h @ belief
        options = np.flatnonzero(np.isclose(info, info.max(), atol=1e-12, rtol=0))
        query = int(rng.choice(options)) if method == "information_gain" else int(rng.integers(len(queries)))
        positive = bool(uniform < likelihood[query, true_rule])
        updated = posterior(belief, likelihood[query] if positive else 1 - likelihood[query])
        if keep:
            trace.append({"step": t, "prior": belief.tolist(), "yes_likelihood": likelihood[query].tolist(),
                          "predicted_yes": float(expected[query]), "query_id": query,
                          "information_by_query": info.tolist(), "feedback": int(positive),
                          "posterior": updated.tolist(), "entropy": float(entropy(updated))})
        belief = updated
        if belief.max() >= threshold:
            used = t
            confident = True
            break
    return {"steps_capped": used, "confidence_crossed": int(confident),
            "success": int(confident and true_rule == belief.argmax()),
            "false_commit": int(confident and true_rule != belief.argmax()),
            "terminal_entropy": float(entropy(belief)), "trace": trace}


def run(config):
    rules, queries, likelihood = hypothesis_table(config["feedback_error"])
    prior = np.full(len(rules), 1 / len(rules))
    methods = ("random", "information_gain")
    samples = {name: [] for name in methods}
    trace = {}
    for i, seed in enumerate(np.random.SeedSequence(config["seed"]).spawn(config["runs"])):
        env, *selectors = [np.random.default_rng(s) for s in seed.spawn(3)]
        true = int(env.integers(len(rules)))
        uniforms = env.random(config["max_steps"])
        for method, rng in zip(methods, selectors):
            record = trajectory(method, likelihood, uniforms, rng, true, config["threshold"],
                                queries, prior, i == 0)
            if i == 0:
                trace[method] = record.pop("trace")
                trace["true_rule"] = true
            else:
                record.pop("trace")
            samples[method].append(record)
    return {"rules": rules.tolist(), "queries": queries.tolist(), "likelihood_yes": likelihood.tolist(),
            "prior": prior.tolist(), "example": trace,
            "paired_query_savings": summary([a["steps_capped"]-b["steps_capped"] for a, b in zip(samples["random"], samples["information_gain"])]),
            "metrics": {m: {key: (bernoulli_summary if key in {"confidence_crossed", "success", "false_commit"} else summary)(
                            [r[key] for r in samples[m]]) for key in samples[m][0]}
                        for m in methods}}
