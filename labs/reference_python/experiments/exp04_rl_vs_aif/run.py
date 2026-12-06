import numpy as np

from common.maze import POLICIES, AgentModel, GenerativeProcess
from common.probability import summary

METHODS = ("random", "greedy_now", "epsilon_q", "bayes_reward", "bayes_info", "active_inference")


def run(config):
    tables = []
    for cost in config["cue_costs"]:
        model = AgentModel(config["cue_reliability"], config["prior_r"], cost,
                           config["value_scale"], config["precision"])
        process = GenerativeProcess(config["cue_reliability"])
        scores = model.score(model.d)
        best_aif = int(np.argmin([x["efe"] for x in scores]))
        best_bayes = int(np.argmax([x["reward"] for x in scores]))
        best_info = int(np.argmax([x["reward"] + config["information_weight"] * x["total_information"]
                                   for x in scores]))
        data = {method: [] for method in METHODS}
        for seed in np.random.SeedSequence(config["seed"]).spawn(config["runs"]):
            env_rng, action_rng = [np.random.default_rng(s) for s in seed.spawn(2)]
            q = np.zeros((4, 2))

            def epsilon_choice(values):
                if action_rng.random() < config["epsilon"]:
                    return int(action_rng.integers(2))
                return int(action_rng.choice(np.flatnonzero(values == values.max())))

            rollouts = [process.trial(config["prior_r"], env_rng) for _ in range(config["episodes"])]
            for side, cue in rollouts:
                first = epsilon_choice(q[0])
                cue_state = cue + 2 if first else 1
                action = epsilon_choice(q[cue_state])
                rate = config["learning_rate"]
                q[cue_state, action] += rate * (int(action == side) - q[cue_state, action])
                target = -cost * first + q[cue_state].max()
                q[0, first] += rate * (target - q[0, first])
                policy_map = {"random": int(action_rng.integers(len(POLICIES))),
                              "greedy_now": int(config["prior_r"] > 0.5),
                              "bayes_reward": best_bayes, "bayes_info": best_info,
                              "active_inference": best_aif}
                for method, index in policy_map.items():
                    _, sensed, choices = POLICIES[index]
                    hit = int(choices[cue] - 2 == side)
                    data[method].append((hit - cost * sensed, sensed, scores[index]["cue_information"], hit))
                hit = int(action == side)
                info = scores[2]["cue_information"] * first
                data["epsilon_q"].append((hit - cost * first, first, info, hit))
        metrics = {}
        for method, records in data.items():
            outcomes = np.array(records).reshape(config["runs"], config["episodes"], 4)
            total = outcomes.sum(axis=1)
            metrics[method] = {name: summary(values) for name, values in
                               zip(("return", "observations", "cue_information_nats", "success_rate"),
                                   (total[:, 0], total[:, 1], total[:, 2], total[:, 3] / config["episodes"]))}
        tables.append({"cue_cost": cost, "methods": metrics,
                       "optimal_reward_policy": POLICIES[best_bayes][0],
                       "info_policy": POLICIES[best_info][0], "aif_policy": POLICIES[best_aif][0]})
    return {"tables": tables}
