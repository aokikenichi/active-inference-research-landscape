import numpy as np
from scipy.special import digamma

from common.probability import entropy, information, posterior


def beta_ig(alpha, beta):
    """I(theta; next binary observation), with theta distributed Beta."""
    p = alpha / (alpha + beta)
    expected_h = digamma(alpha + beta + 1) - p * digamma(alpha + 1) - (1 - p) * digamma(beta + 1)
    return float(entropy(np.array([p, 1 - p])) - expected_h)


def run(config):
    rows = []
    rng = np.random.default_rng(config["seed"])
    prior = np.array([0.5, 0.5])
    for name, settings in config["sensors"].items():
        a = np.array(settings["state_channel"])
        b = np.array(settings["structure_channel"])
        alpha, beta = settings["beta"]
        p = alpha / (alpha + beta)
        state_obs = int(rng.choice(2, p=a[:, config["true_state"]]))
        param_obs = int(rng.random() < settings["true_parameter"])
        structure_obs = int(rng.choice(2, p=b[:, config["true_structure"]]))
        rows.append({"sensor": name, "state_ig": information(prior, a)[0],
                     "state_observation": state_obs,
                     "state_posterior": posterior(prior, a[state_obs]).tolist(),
                     "parameter_ig": beta_ig(alpha, beta), "parameter_pred_mean": p,
                     "parameter_observation": param_obs, "beta_prior": [alpha, beta],
                     "beta_posterior": [alpha + param_obs, beta + 1 - param_obs],
                     "structure_ig": information(prior, b)[0],
                     "structure_observation": structure_obs,
                     "structure_posterior": posterior(prior, b[structure_obs]).tolist()})
    return {"rows": rows, "choice_by_uncertainty": {
        column: max(rows, key=lambda row: row[column])["sensor"]
        for column in ("state_ig", "parameter_ig", "structure_ig")}}
