import numpy as np

from common.maze import ACTIONS, OUTCOMES, POLICIES, STATES, AgentModel, GenerativeProcess


def run(config):
    sweeps = []
    for reliability in config["reliabilities"]:
        for cost in config["cue_costs"]:
            model = AgentModel(reliability, config["prior_r"], cost,
                               config["value_scale"], config["precision"])
            sweeps.append({"reliability": reliability, "cost": cost,
                           "policies": model.score(model.filter(model.d, 0))})
    model = AgentModel(config["model_reliability"], config["prior_r"], config["trace_cost"],
                       config["value_scale"], config["precision"])
    rng = np.random.default_rng(config["seed"])
    process = GenerativeProcess(config["process_reliability"])
    state = int(rng.choice(2, p=model.d[:2]))
    obs = process.observe(state, rng)
    belief = model.filter(model.d, obs)
    evaluated = model.score(belief)
    policy_id = int(rng.choice(len(POLICIES), p=[x["policy_posterior"] for x in evaluated]))
    name, act, decisions = POLICIES[policy_id]
    trace = [{"state": STATES[state], "observation": OUTCOMES[obs], "belief": belief.tolist()}]
    for _ in range(2):
        predicted, outcomes = model.branches(belief, act)
        state = process.transition(state, act, rng)
        obs = process.observe(state, rng)
        belief = model.filter(predicted, obs)
        trace.append({"action": ACTIONS[act], "state": STATES[state], "observation": OUTCOMES[obs],
                      "predictive_state": predicted.tolist(), "predictive_observation": outcomes.tolist(),
                      "belief": belief.tolist()})
        act = decisions[int(obs == 3)]
    return {"sweep": sweeps, "trace": trace, "selected_policy": name, "trace_policies": evaluated,
            "states": STATES, "observations": OUTCOMES, "actions": ACTIONS,
            "a": model.a.tolist(), "b": model.b.tolist(), "c_logits": model.c.tolist(),
            "c_probability": model.preference.tolist(), "d": model.d.tolist(), "e": model.e.tolist()}
