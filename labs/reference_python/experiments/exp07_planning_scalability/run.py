from time import perf_counter

import numpy as np

from common.probability import bernoulli_summary, efe, normalize, summary


def solve(horizon, action_n, trans, channel, preference, prior, width=None):
    frontier = [(0.0, prior, ())]
    evaluated = 0
    for _ in range(horizon):
        child = []
        for score, belief, prefix in frontier:
            for action in range(action_n):
                prediction = trans[action] @ belief
                stage = efe(prediction, channel, preference)["efe"]
                child.append((score + stage, prediction, prefix + (action,)))
        evaluated += len(child)
        frontier = child if width is None else sorted(child, key=lambda item: item[0])[:width]
    value, _, path = min(frontier, key=lambda item: item[0])
    return float(value), evaluated, path


def run(config):
    rng = np.random.default_rng(config["seed"])
    rows = []
    for action_n in config["action_counts"]:
        for horizon in config["horizons"]:
            stats = []
            for _ in range(config["instances"]):
                channel = normalize(rng.gamma(0.5, size=(3, 3)), axis=0)
                trans = normalize(rng.gamma(0.45, size=(action_n, 3, 3)), axis=1)
                prefer = normalize(rng.gamma(0.7, size=3))
                prior = normalize(rng.random(3))
                t = perf_counter()
                exact, count_exact, path_exact = solve(horizon, action_n, trans, channel, prefer, prior)
                exact_time = perf_counter() - t
                t = perf_counter()
                beam, count_beam, path_beam = solve(horizon, action_n, trans, channel, prefer, prior,
                                                    config["beam_width"])
                beam_time = perf_counter() - t
                stats.append((beam - exact, exact_time, beam_time, int(path_exact[0] == path_beam[0])))
            rows.append({"actions": action_n, "horizon": horizon, "candidates": action_n**horizon,
                         "eval_exact": count_exact, "eval_beam": count_beam,
                         "metrics": {k: (bernoulli_summary if k == "first_action_agreement" else summary)(v)
                                     for k, v in zip(("efe_regret", "exact_seconds",
                            "beam_seconds", "first_action_agreement"), np.asarray(stats).T)}})
    return {"rows": rows}
