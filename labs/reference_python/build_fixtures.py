"""Generate deterministic browser handoff fixtures from the Python models."""
import json
import math
from pathlib import Path
import sys

import numpy as np

ROOT = Path(__file__).resolve().parent
OUT = ROOT.parent / "expected_outputs"
sys.path.insert(0, str(ROOT / "experiments"))

from common.maze import AgentModel, POLICIES
from common.probability import efe, entropy, information, posterior, vfe
from exp02_efe_decomposition.run import run as exp02
from exp05_uncertainty.run import beta_ig
from exp06_artificial_reasoning.run import hypothesis_table
from exp07_planning_scalability.run import solve


def bayesian_view(prior_r, noise, observation, q_right=None):
    prior = np.array([1 - prior_r, prior_r])
    likelihood = np.array([noise, 1 - noise] if observation == "R" else [1 - noise, noise])
    if prior @ likelihood == 0:
        return {"error": "impossible_observation"}
    q = posterior(prior, likelihood)
    trial = prior if q_right is None else np.array([1-q_right, q_right])
    terms = vfe(q, prior, likelihood)
    # A divergent free energy has a tagged representation in strict JSON.
    trial_f = vfe(trial, prior, likelihood)["vfe"]
    return {
        "posterior": q.tolist(), "likelihood": likelihood.tolist(),
        "entropy_prior": float(entropy(prior)), "entropy_posterior": float(entropy(q)),
        "exact": terms, "trial_vfe": float(trial_f) if math.isfinite(trial_f) else None,
        "trial_vfe_status": "finite" if math.isfinite(trial_f) else "infinite",
    }


def score_maze(reliability, prior_r, cost, preference_scale, precision):
    model = AgentModel(reliability, prior_r, cost, preference_scale, precision)
    scores = model.score(model.d)
    return [{k: s[k] for k in ("policy", "efe", "reward", "cue_information", "total_information",
                               "policy_posterior", "branches")} for s in scores]


def rl_policies(reliability, prior_r, cost, preference_scale, info_weight):
    scores = score_maze(reliability, prior_r, cost, preference_scale, precision=0)
    def select(fn):
        values = [fn(s) for s in scores]
        top = max(values)
        return next(s["policy"] for s, value in zip(scores, values) if top-value <= 1e-12)

    # Match EXP04 for bayes_info. The cue-only baseline is a separate classroom comparison.
    return {
        "bayes_reward": select(lambda s: s["reward"]),
        "bayes_info": select(lambda s: s["reward"] + info_weight*s["total_information"]),
        "aif": select(lambda s: -s["efe"]),
        "info_bonus_cue_only": select(lambda s: s["reward"] + info_weight*s["cue_information"]),
        "policies": [{"id": s["policy"], "return": s["reward"],
                      "cue_ig": s["cue_information"], "total_ig": s["total_information"],
                      "efe": s["efe"]} for s in scores],
    }


def replay_episode(inputs):
    """Replay one paired episode. See LAB-04 for the exact JS state contract."""
    side, cue = inputs["side"], inputs["cue"]
    choices = inputs["actions"]
    sensed, direction = int(choices[0] == "cue"), int(choices[1] == "R")
    state = cue + 2 if sensed else 1
    q = np.array(inputs["q"], dtype=float)
    hit, cost, rate = int(side == direction), inputs["cost"], inputs["alpha"]
    q[state, direction] += rate*(hit-q[state, direction])
    q[0, sensed] += rate*(-cost*sensed+q[state].max()-q[0, sensed])
    return {"reward": hit-cost*sensed, "q": q.tolist(), "cue_exposed": bool(sensed)}


def read_config(prefix):
    path = next((ROOT / "experiments").glob(f"{prefix}*/config.json"))
    return json.loads(path.read_text())


def uncertainty(reliability, alpha, beta, observation):
    prior = np.array([0.5, 0.5])
    channel = np.array([[reliability, 1-reliability], [1-reliability, reliability]])
    return {
        "categorical_posterior": posterior(prior, channel[observation]).tolist(),
        "categorical_information_nats": information(prior, channel)[0],
        "beta_information_nats": beta_ig(alpha, beta),
        "beta_predictive_mean": alpha/(alpha+beta),
        "beta_posterior": [alpha+observation, beta+1-observation],
    }


def rule_session(error, true_rule, threshold, uniforms, selection="max_ig"):
    rules, queries, channel = hypothesis_table(error)
    prior = np.full(len(rules), 1 / len(rules))
    inside = true_rule != "outside"
    base_positions = rules[7, queries[:, 1]]
    base_color = queries[np.arange(len(queries)), base_positions]
    exceptional = np.all(queries[:, :3] == [2, 1, 0], axis=1)
    outside_color = np.where(exceptional, (base_color + 1) % 3, base_color)
    true_yes = channel[:, true_rule] if inside else np.where(outside_color == queries[:, 3], 1-error, error)
    conditional = entropy(np.stack((channel, 1-channel)), axis=0)
    trace = []
    for step, u in enumerate(uniforms, 1):
        predictive = channel @ prior
        ig = entropy(np.stack((predictive, 1-predictive)), axis=0) - conditional @ prior
        candidates = np.flatnonzero(np.isclose(ig, max(ig), atol=1e-12, rtol=0))
        index = int(candidates[0]) if selection == "max_ig" else int(selection[step-1])
        yes = u < true_yes[index]
        prior = posterior(prior, channel[index] if yes else 1-channel[index])
        trace.append({"query_id": index, "query": queries[index].tolist(), "yes": bool(yes),
                      "selected_ig": float(ig[index]), "posterior": prior.tolist(),
                      "entropy": float(entropy(prior))})
        if max(prior) >= threshold:
            break
    confidence = float(max(prior))
    chosen = int(np.argmax(prior))
    crossed = confidence >= threshold
    return {"trace": trace, "confidence": confidence, "choice": chosen, "crossed": crossed,
            "recovered": bool(crossed and inside and chosen == true_rule),
            "false_commit": bool(crossed and (not inside or chosen != true_rule)),
            "outside_distinguishable_by_full_table": bool(np.all(np.any(channel != true_yes[:, None], axis=0))) if not inside else None}


def planning(horizon, width, trans, channel, preference, prior):
    m = len(trans)
    exact = solve(horizon, m, np.array(trans), np.array(channel), np.array(preference), np.array(prior))
    beam = solve(horizon, m, np.array(trans), np.array(channel), np.array(preference), np.array(prior), width)
    def detail(sol):
        return {"score": sol[0], "evaluated": sol[1], "path": list(sol[2])}
    return {"exact": detail(exact), "beam": detail(beam), "terminal_candidates": m**horizon,
            "regret": beam[0]-exact[0]}


def case(name, input, output):
    return {"name": name, "input": input, "expected": output}


def get_fixtures():
    cases = {}
    a = [{"prior_r": .5, "noise": .2, "observation": "R"},
         {"prior_r": .8, "noise": .2, "observation": "L"},
         {"prior_r": .3, "noise": .5, "observation": "R"},
         {"prior_r": .5, "noise": 0., "observation": "R", "q_right": .5},
         {"prior_r": 0., "noise": 0., "observation": "R"},
         {"prior_r": .5, "noise": 1., "observation": "R"},
         {"prior_r": 1., "noise": .2, "observation": "L", "q_right": 0.}]
    cases[1] = [case(name, x, bayesian_view(**x)) for name,x in zip(
        ["default","opposing_prior","uninformative","exact_observation","impossible","inverted","degenerate_prior"], a)]
    config = read_config("exp02")
    cases[2] = [case(f"efe_at_{p}",cfg,exp02(cfg)["rows"][0])
                for p in (.01,.05,.5,.95,.99) for cfg in [dict(config,policy_state_r=[p])]]
    cases[2].append(case("vfe_gap",a[0],bayesian_view(**a[0])))
    a = [dict(reliability=r,prior_r=p,cost=c,preference_scale=s,precision=g)
         for r,p,c,s,g in [(.88,.65,.1,3,5),(.5,.65,.1,3,5),(1,.65,.1,3,5),(.88,.65,.1,3,0),(.88,.65,.1,3,30),(.9,1,1,8,30)]]
    cases[3] = [case(name,x,score_maze(**x)) for name,x in zip(
        ["default","uninformative","perfect","uniform_policy","sharp_policy","degenerate_prior"],a)]
    cases[4] = []
    for name, r,p,c,w in [("default",.85,.6,.2,.5),("free_and_informative",1.,.5,0.,0.),
                          ("no_information",.5,.6,.2,2.),("expensive",.85,.6,.6,1.5)]:
        x=dict(reliability=r,prior_r=p,cost=c,preference_scale=3.,info_weight=w)
        cases[4].append(case(name,x,rl_policies(**x)))
    for name,action,side,cue in [("q_after_cue",["cue","R"],1,1),("q_after_skip",["skip","L"],1,1)]:
        x=dict(q=[[0.,0.],[0.,0.],[0.,0.],[0.,0.]],actions=action,side=side,cue=cue,cost=.2,alpha=.14)
        cases[4].append(case(name,x,replay_episode(x)))
    a=[dict(reliability=r,alpha=alpha,beta=beta,observation=o)
       for r,alpha,beta,o in [(.96,25,25,1),(.5,.5,.5,0),(1.,.1,50,1),(.5,50,50,1),(.94,10,10,0)]]
    cases[5]=[case(f"sensor_{i}",x,uncertainty(**x)) for i,x in enumerate(a)]
    a=[dict(error=.04,true_rule=rule,threshold=th,uniforms=u,selection=s) for rule,th,u,s in [
        (7,.95,[.5]*48,"max_ig"),("outside",.95,[.5]*48,"max_ig"),("outside",.8,[.5]*8,"max_ig"),
        (7,.99,[.07],"max_ig"),(7,.95,[.5]*8,[0]*8)]]
    cases[6]=[case(n,x,rule_session(**x)) for n,x in zip(
        ["known_rule","outside_rule","outside_low_threshold","query_budget","uninformative_manual_query"],a)]
    trans=[[[.94,.18],[.06,.82]],[[.2,.65],[.8,.35]],[[.62,.37],[.38,.63]],[[.07,.87],[.93,.13]]]
    cases[7]=[]
    for name,m,h,w in [("first_step",2,1,1),("default",3,4,3),("beam_full",2,3,8),
                       ("limit",4,6,1)]:
        x=dict(horizon=h,width=w,trans=trans[:m],channel=[[.92,.14],[.08,.86]],
               preference=[.24,.76],prior=[.41,.59])
        cases[7].append(case(name,x,planning(**x)))
    # Find a fixed, easily inspectable example with nonzero approximation regret.
    rng=np.random.default_rng(125)
    for _ in range(100):
        t=rng.dirichlet([.45]*3,size=(3,3)).transpose(0,2,1).tolist()
        a=rng.dirichlet([.5]*3,size=3).T.tolist()
        preference=rng.dirichlet([.7]*3).tolist()
        x=dict(horizon=4,width=1,trans=t,channel=a,preference=preference,prior=[.24,.36,.4])
        result=planning(**x)
        if result["regret"]>1e-6:
            cases[7].append(case("positive_regret",x,result))
            break
    return cases


def main():
    cases = get_fixtures()
    assert cases[6][1]["expected"]["false_commit"], "outside-rule scenario must show false commitment"
    assert cases[6][1]["expected"]["outside_distinguishable_by_full_table"]
    assert cases[6][0]["expected"]["recovered"]
    assert cases[7][-1]["name"]=="positive_regret"
    for lab, examples in cases.items():
        path = OUT / f"LAB-{lab:02}.json"
        payload = dict(lab_id=f"LAB-{lab:02}",abs_tolerance=1e-9,relative_tolerance=1e-8,cases=examples)
        path.write_text(json.dumps(payload,ensure_ascii=False,indent=2,allow_nan=False)+"\n",encoding="utf-8")
        print(f"LAB-{lab:02} {len(examples)} deterministic fixtures")


if __name__=="__main__":
    main()
