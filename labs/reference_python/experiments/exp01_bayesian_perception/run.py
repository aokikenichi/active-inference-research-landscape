import numpy as np

from common.probability import entropy, posterior, vfe


def run(config):
    rows = []
    for p in config["prior_side_r"]:
        prior = np.array([1 - p, p])
        for noise in config["noise"]:
            likelihood = np.array([noise, 1 - noise])
            q = posterior(prior, likelihood)
            exact = vfe(q, prior, likelihood)
            approx = vfe(prior, prior, likelihood)
            rows.append({"prior_r": p, "noise": noise, "likelihood": likelihood.tolist(),
                         "posterior": q.tolist(), "entropy_prior": float(entropy(prior)),
                         "entropy_posterior": float(entropy(q)), "exact": exact, "approx": approx})
    return {"rows": rows}
