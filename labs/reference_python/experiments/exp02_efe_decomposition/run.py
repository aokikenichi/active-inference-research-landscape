import numpy as np

from common.probability import efe, entropy, kl, vfe


def run(config):
    rows = []
    c = np.array(config["preference"])
    a = np.array(config["channel"])
    pref_s = np.array(config["preferred_state"])
    modified_a = np.array(config["preferred_channel"])
    for p in config["policy_state_r"]:
        q = np.array([1 - p, p])
        matched = efe(q, a, c)
        mismatch = efe(q, a, c, np.array(config["mismatched_posterior"]))
        out = a @ q
        joint = a * q
        conditional = joint / out[:, None]
        desired_marginal = modified_a @ pref_s
        biased_joint = modified_a * pref_s
        biased_conditional = biased_joint / desired_marginal[:, None]
        state_joint = a * pref_s
        state_outcome = a @ pref_s
        state_conditional = state_joint / state_outcome[:, None]
        feef = float(kl(joint, biased_joint))
        joint_efe = efe(q, a, desired_marginal, biased_conditional)["efe"]
        rho = np.array(config["gfe_transition_prior"])
        z = c @ a
        p_tilt = a * c[:, None] / z
        gfe_stage = float((joint * (np.log(out[:, None]) + np.log(q)
                                   - np.log(rho) - np.log(p_tilt))).sum())
        exact_future_vfe = float(sum(out[i] * vfe(conditional[i], q, a[i])["vfe"]
                                    for i in range(len(out))))
        rows.append({"policy_state_r": p, "matched": matched, "mismatch": mismatch,
                     "risk_with_state_preference": float(kl(q, pref_s)),
                     "state_preference_induced_outcomes": state_outcome.tolist(),
                     "induced_outcome_risk": float(kl(out, state_outcome)),
                     "state_to_outcome_gap": float(out @ kl(conditional, state_conditional, axis=1)),
                     "future_vfe_exact": exact_future_vfe,
                     "future_vfe_entropy": float(entropy(out)),
                     "gfe_future_stage": gfe_stage,
                     "gfe_state_cost": float(kl(q, rho)),
                     "gfe_preference_normalizer": float(q @ np.log(z)),
                     "feef_full_joint": feef,
                     "same_target_efe": joint_efe,
                     "feef_same_likelihood": float(kl(joint, state_joint)),
                     "feef_other_outcome_kl": float(kl(out, desired_marginal)),
                     "feef_other_posterior_kl": float(out @ kl(conditional, biased_conditional, axis=1)),
                     "feef_matched_posterior": float(kl(out, c))})
    return {"rows": rows}
