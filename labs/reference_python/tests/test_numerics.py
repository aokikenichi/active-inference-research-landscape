from itertools import product
import json
from pathlib import Path
import sys
import unittest

import numpy as np
from scipy.special import betaln

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "experiments"))
sys.path.insert(0, str(ROOT / "validation"))

from common.maze import AgentModel, tensors
from common.probability import efe, entropy, information, kl, normalize, posterior, softmax, vfe
from exp05_uncertainty.run import beta_ig
from exp06_artificial_reasoning.run import hypothesis_table, run as rule_run
from exp07_planning_scalability.run import solve
from primary_source_checks import coverage, feedback_mapping_counts


def experiment(number, file="results.json"):
    folder = next((ROOT / "experiments").glob(f"exp{number:02}_*"))
    return json.loads((folder / file).read_text(encoding="utf-8"))


class ProbabilityTests(unittest.TestCase):
    def test_distributions_normalize(self):
        a, b = tensors(.87)
        np.testing.assert_allclose(a.sum(axis=0), 1)
        np.testing.assert_allclose(b.sum(axis=1), 1)
        np.testing.assert_allclose(normalize([[4, 0], [4, 2]], axis=0), [[.5, 0], [.5, 1]])
        with self.assertRaises(ValueError):
            normalize([0, 0])

    def test_kl_properties(self):
        rng = np.random.default_rng(51)
        for _ in range(100):
            p, q = normalize(rng.random((2, 6)), axis=1)
            self.assertGreaterEqual(kl(q, p), -1e-14)
            self.assertAlmostEqual(kl(q, q), 0)
        self.assertEqual(kl(np.array([0., 1.]), np.array([0., 1.])), 0)

    def test_bayes_update_and_extremes(self):
        np.testing.assert_allclose(posterior([.65,.35], [.12,.88]), [.078/.386,.308/.386])
        np.testing.assert_allclose(posterior([.65,.35], [.5,.5]), [.65,.35])
        np.testing.assert_allclose(posterior([.65,.35], [0,1]), [0,1])
        with self.assertRaises(ValueError):
            posterior([1,0], [0,1])

    def test_vfe_from_independent_terms(self):
        prior = np.array([.6,.4])
        a = np.array([.15,.8])
        q = np.array([.7,.3])
        x = vfe(q, prior, a)
        elbo = q @ np.log(prior * a) - q @ np.log(q)
        self.assertAlmostEqual(x["vfe"], -elbo)
        self.assertAlmostEqual(x["elbo"], elbo)
        self.assertAlmostEqual(x["vfe"], x["complexity"] + x["negative_accuracy"])
        self.assertAlmostEqual(x["vfe"], x["negative_log_evidence"] + x["posterior_gap"])
        y = vfe(posterior(prior, a), prior, a)
        self.assertAlmostEqual(y["vfe"], y["negative_log_evidence"])

    def test_information_via_posterior_kl(self):
        p = np.array([.2,.8])
        a = np.array([[.8,.1],[.2,.9]])
        ig, pred = information(p, a)
        self.assertAlmostEqual(ig, sum(w * kl(posterior(p, l), p) for w, l in zip(pred, a)))
        self.assertAlmostEqual(information(p, np.eye(2))[0], entropy(p))
        self.assertAlmostEqual(information(p, np.full((2,2),.5))[0], 0)

    def test_efe_matched_and_mismatched(self):
        for row in experiment(2)["rows"]:
            matched, other = row["matched"], row["mismatch"]
            self.assertAlmostEqual(matched["efe"], matched["risk"] + matched["ambiguity"])
            self.assertAlmostEqual(matched["efe"], -matched["epistemic"] - matched["pragmatic"])
            self.assertAlmostEqual(other["efe"], matched["efe"] + other["posterior_gap"])
            self.assertGreater(other["posterior_gap"], 0)
            self.assertAlmostEqual(row["risk_with_state_preference"] - row["induced_outcome_risk"],
                                   row["state_to_outcome_gap"])

    def test_gfe_feef_and_future_vfe(self):
        for row in experiment(2)["rows"]:
            self.assertAlmostEqual(row["future_vfe_exact"], row["future_vfe_entropy"])
            self.assertAlmostEqual(row["feef_full_joint"], row["same_target_efe"] - row["matched"]["ambiguity"])
            self.assertAlmostEqual(row["feef_full_joint"], row["feef_other_outcome_kl"] + row["feef_other_posterior_kl"])
            self.assertAlmostEqual(row["feef_same_likelihood"], row["risk_with_state_preference"])
            self.assertAlmostEqual(row["feef_matched_posterior"], row["matched"]["risk"])
            self.assertAlmostEqual(row["gfe_future_stage"], row["matched"]["efe"] +
                                   row["gfe_state_cost"] + row["gfe_preference_normalizer"])

    def test_policy_normalization_and_precision(self):
        agent = AgentModel(.9, .6, .2, 3, 0)
        rows = agent.score(agent.d)
        np.testing.assert_allclose([r["policy_posterior"] for r in rows], agent.e)
        agent.precision = 500
        rows = agent.score(agent.d)
        self.assertAlmostEqual(sum(r["policy_posterior"] for r in rows), 1)
        self.assertEqual(np.argmin([r["efe"] for r in rows]), np.argmax([r["policy_posterior"] for r in rows]))
        np.testing.assert_allclose(softmax([0, 10000]), [0, 1])

    def test_terminal_feedback_information_chain(self):
        agent = AgentModel(.85, .60, .18, 3, 5)
        h = entropy(np.array([.4,.6]))
        for row in agent.score(agent.d):
            self.assertAlmostEqual(row["total_information"], h)

    def test_beta_information_against_beta_kl(self):
        a, b = .5, .5
        from scipy.special import digamma
        actual = 0
        for success, weight in ((0, b/(a+b)), (1, a/(a+b))):
            ap, bp = a+success, b+1-success
            actual += weight * (betaln(a,b)-betaln(ap,bp) + (ap-a)*(digamma(ap)-digamma(ap+bp))
                                + (bp-b)*(digamma(bp)-digamma(ap+bp)))
        self.assertAlmostEqual(beta_ig(a,b), actual)
        self.assertGreater(beta_ig(.5,.5), beta_ig(20,20))

    def test_bmr_beta_model_evidence(self):
        a, b, ar, br, successes, failures = 2, 3, 6, 2, 4, 1
        ratio = np.exp(betaln(ar+successes,br+failures)-betaln(a+successes,b+failures) +
                       betaln(a,b)-betaln(ar,br))
        full = np.exp(betaln(a+successes,b+failures)-betaln(a,b))
        reduced = np.exp(betaln(ar+successes,br+failures)-betaln(ar,br))
        self.assertAlmostEqual(ratio, reduced/full)
        from scipy.integrate import quad
        from scipy.stats import beta
        posterior_density = beta(a+successes,b+failures)
        prior_full, prior_reduced = beta(a,b), beta(ar,br)
        integral, _ = quad(lambda x: posterior_density.pdf(x)*prior_reduced.pdf(x)/prior_full.pdf(x),
                           0, 1)
        self.assertAlmostEqual(ratio, integral)

    def test_rule_table_uses_distinct_candidates(self):
        rules, queries, table = hypothesis_table(.04)
        self.assertEqual(table.shape, (81,27))
        self.assertEqual(np.unique(table, axis=1).shape[1], 27)
        np.testing.assert_allclose(table[:, 0],
                                   np.where(queries[:,0]==queries[:,3], .96, .04))

    def test_rule_reproducibility(self):
        config = experiment(6, "config.json")
        observed = rule_run(config)
        self.assertEqual(observed, experiment(6))

    def test_tree_exact_against_cartesian(self):
        a = np.eye(2)
        b = np.array([[[.8,.3],[.2,.7]], [[.4,.1],[.6,.9]]])
        c = np.array([.7,.3])
        p = np.array([.25,.75])
        costs = []
        for actions in product(range(2), repeat=3):
            q = p
            score = 0
            for action in actions:
                q = b[action] @ q
                score += efe(q,a,c)["efe"]
            costs.append(score)
        value, count, _ = solve(3,2,b,a,c,p)
        self.assertEqual(count, 14)
        self.assertAlmostEqual(value, min(costs))

    def test_source_coverage(self):
        self.assertAlmostEqual(coverage(2, 3), .75)
        self.assertAlmostEqual(coverage(108, 500), .346372669024584)

    def test_source_rule_count(self):
        self.assertEqual(feedback_mapping_counts(), (81,75))


if __name__ == "__main__":
    unittest.main()
