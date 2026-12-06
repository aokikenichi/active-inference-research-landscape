"""Two-step T-maze. Cue/skip then left/right. A and B columns normalize."""
from dataclasses import dataclass

import numpy as np

from common.probability import efe, information, normalize, posterior, softmax

ACTIONS = ("skip", "cue", "left", "right")
STATES = ("start-L", "start-R", "neutral-L", "neutral-R", "cue-L", "cue-R",
          "hit-L", "hit-R", "miss-L", "miss-R")
OUTCOMES = ("start", "neutral", "cue-L", "cue-R", "hit", "miss")
POLICIES = (
    ("direct-L", 0, (2, 2)), ("direct-R", 0, (3, 3)),
    ("cue-follow", 1, (2, 3)), ("cue-invert", 1, (3, 2)),
    ("cue-always-L", 1, (2, 2)), ("cue-always-R", 1, (3, 3)),
)


def tensors(reliability):
    a = np.zeros((len(OUTCOMES), len(STATES)))
    a[0, :2] = 1
    a[1, 2:4] = 1
    a[2:4, 4:6] = [[reliability, 1 - reliability], [1 - reliability, reliability]]
    a[4, 6:8] = 1
    a[5, 8:10] = 1
    b = np.zeros((len(ACTIONS), len(STATES), len(STATES)))
    for action in range(len(ACTIONS)):
        for state in range(len(STATES)):
            side = state % 2
            if state < 2 and action < 2:
                target = 2 + 2 * action + side
            elif 2 <= state < 6 and action >= 2:
                target = (6 if side == action - 2 else 8) + side
            else:
                target = state
            b[action, target, state] = 1
    return a, b


@dataclass
class GenerativeProcess:
    true_reliability: float

    def trial(self, right_prior, rng):
        side = int(rng.random() < right_prior)
        cue = side if rng.random() < self.true_reliability else 1 - side
        return side, cue

    def transition(self, state, action, rng):
        _, b = tensors(self.true_reliability)
        return int(rng.choice(len(STATES), p=b[action, :, state]))

    def observe(self, state, rng):
        a, _ = tensors(self.true_reliability)
        return int(rng.choice(len(OUTCOMES), p=a[:, state]))


class AgentModel:
    def __init__(self, reliability, right_prior, cue_cost, value_scale, precision):
        self.a, self.b = tensors(reliability)
        self.d = np.zeros(len(STATES))
        self.d[:2] = [1 - right_prior, right_prior]
        self.c = np.array([0, 0, -value_scale * cue_cost, -value_scale * cue_cost, value_scale, 0])
        self.preference = softmax(self.c)
        self.e = np.full(len(POLICIES), 1 / len(POLICIES))
        self.precision = precision
        self.cue_cost = cue_cost

    def branches(self, belief, action):
        prediction = self.b[action] @ belief
        return prediction, self.a @ prediction

    def filter(self, prediction, outcome):
        return posterior(prediction, self.a[outcome])

    def score(self, belief):
        results = []
        for name, first, decisions in POLICIES:
            predicted, outcomes = self.branches(belief, first)
            first_terms = efe(predicted, self.a, self.preference)
            total = first_terms["efe"]
            utility = -self.cue_cost * int(first == 1)
            total_information = first_terms["epistemic"]
            branches = []
            for o, weight in enumerate(outcomes):
                if weight == 0:
                    continue
                action = decisions[int(o == 3)]
                updated = self.filter(predicted, o)
                next_state, next_outcome = self.branches(updated, action)
                terms = efe(next_state, self.a, self.preference)
                total += weight * terms["efe"]
                utility += weight * next_outcome[4]
                total_information += weight * terms["epistemic"]
                branches.append({"outcome": OUTCOMES[o], "probability": float(weight),
                                 "posterior": updated.tolist(), "next_action": ACTIONS[action],
                                 "next_state": next_state.tolist(), "efe_terms": terms})
            results.append({"policy": name, "first": ACTIONS[first], "efe": float(total),
                            "reward": float(utility), "total_information": float(total_information),
                            "cue_information": first_terms["epistemic"],
                            "first_prediction": predicted.tolist(), "stage_one": first_terms,
                            "branches": branches})
        policy = softmax(np.log(self.e) - self.precision * np.array([r["efe"] for r in results]))
        for r, p in zip(results, policy):
            r["policy_posterior"] = float(p)
        return results
