"""Finite categorical probability. Logs are natural. Zero mass contributes zero."""
import numpy as np
from scipy.special import xlogy, rel_entr


def normalize(weights, axis=None):
    weights = np.asarray(weights, dtype=float)
    total = weights.sum(axis=axis, keepdims=True)
    if np.any(weights < 0) or not np.isfinite(weights).all() or np.any(total <= 0):
        raise ValueError("expected finite nonnegative weights with positive total")
    return weights / total


def softmax(logits):
    logits = np.asarray(logits, dtype=float)
    return normalize(np.exp(logits - logits.max()))


def entropy(p, axis=None):
    return -xlogy(p, p).sum(axis=axis)


def kl(q, p, axis=None):
    return rel_entr(q, p).sum(axis=axis)


def posterior(prior, likelihood):
    return normalize(np.asarray(prior) * likelihood)


def information(prior, channel):
    """channel[o, z] = P(o|z). Return MI and predictive P(o)."""
    outcome = channel @ prior
    mi = entropy(outcome) - prior @ entropy(channel, axis=0)
    return float(mi), outcome


def vfe(q, prior, likelihood):
    joint = prior * likelihood
    elbo = float((xlogy(q, joint) - xlogy(q, q)).sum())
    return {
        "vfe": float(kl(q, joint)),
        "negative_elbo": -elbo,
        "elbo": elbo,
        "negative_log_evidence": float(-np.log(joint.sum())),
        "posterior_gap": float(kl(q, normalize(joint))),
        "complexity": float(kl(q, prior)),
        "negative_accuracy": float(-xlogy(q, likelihood).sum()),
    }


def efe(prior, channel, preference, target_posterior=None):
    """Exact outcome-risk identity plus optional target posterior mismatch.

    The matched target joint is preference[o] * q(z|o); an alternative positive
    target posterior changes the direct EFE by an expected posterior KL.
    """
    mi, outcome = information(prior, channel)
    joint = channel * prior
    active = outcome > 0
    conditional = joint[active] / outcome[active, None]
    target = conditional if target_posterior is None else target_posterior[active]
    pragmatic = float(xlogy(outcome, preference).sum())
    target_joint = preference[active, None] * target
    direct = float((xlogy(joint[active], prior) - xlogy(joint[active], target_joint)).sum())
    gap = float(outcome[active] @ kl(conditional, target, axis=1))
    return {"efe": direct, "epistemic": mi, "pragmatic": pragmatic,
            "risk": float(kl(outcome, preference)),
            "ambiguity": float(prior @ entropy(channel, axis=0)),
            "posterior_gap": gap, "outcome": outcome.tolist()}


def summary(values):
    values = np.asarray(values, dtype=float)
    sd = values.std(ddof=1) if len(values) > 1 else 0
    half = 1.96 * sd / np.sqrt(len(values))
    return {"n": len(values), "mean": float(values.mean()), "sd": float(sd),
            "normal_95_ci": [float(values.mean() - half), float(values.mean() + half)]}


def bernoulli_summary(values):
    """Wilson interval for proportions, including zero or full success."""
    values = np.asarray(values, dtype=float)
    n = len(values)
    p = float(values.mean())
    z = 1.96
    scale = 1 + z*z/n
    center = (p + z*z/(2*n)) / scale
    half = z * np.sqrt(p*(1-p)/n + z*z/(4*n*n)) / scale
    return {"n": n, "mean": p, "sd": float(values.std(ddof=1)) if n > 1 else 0,
            "wilson_95_ci": [max(0.0, float(center-half)), min(1.0, float(center+half))]}
