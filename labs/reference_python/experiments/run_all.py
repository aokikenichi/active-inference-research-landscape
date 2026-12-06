"""Run from any directory with the pinned requirements installed."""
import argparse
from importlib import import_module, metadata
import csv
import json
import platform
from pathlib import Path
from time import perf_counter

import matplotlib
matplotlib.use("Agg")
from matplotlib import pyplot as plt
import numpy as np

ROOT = Path(__file__).resolve().parent
FIGURES = ROOT.parent / "figures"


def put(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")


def plot(number, result):
    fig, ax = plt.subplots(figsize=(7.5, 4), layout="constrained")
    if number == 1:
        for p in sorted({row["prior_r"] for row in result["rows"]}):
            rows = [r for r in result["rows"] if r["prior_r"] == p]
            ax.plot([r["noise"] for r in rows], [r["posterior"][1] for r in rows], "o-", label=f"prior={p}")
        ax.set(xlabel="Observation error", ylabel="Posterior probability: right")
    elif number == 2:
        rows = result["rows"]
        for y, label in [([r["matched"]["efe"] for r in rows], "Matched EFE"),
                         ([r["mismatch"]["efe"] for r in rows], "Mismatched target EFE"),
                         ([r["future_vfe_exact"] for r in rows], "Expected future exact VFE"),
                         ([r["feef_full_joint"] for r in rows], "FEEF (specified biased joint)")]:
            ax.plot([r["policy_state_r"] for r in rows], y, "o-", label=label)
        ax.set(xlabel="Predictive probability: right", ylabel="nats")
    elif number == 3:
        for cost in sorted({r["cost"] for r in result["sweep"]}):
            rows = [r for r in result["sweep"] if r["cost"] == cost]
            ax.plot([r["reliability"] for r in rows],
                    [sum(p["policy_posterior"] for p in r["policies"] if p["first"] == "cue") for r in rows],
                    "o-", label=f"cost={cost}")
        ax.set(xlabel="Cue reliability", ylabel="P(cue)", ylim=(0, 1))
    elif number == 4:
        for method in result["tables"][0]["methods"]:
            costs = [r["cue_cost"] for r in result["tables"]]
            means = [r["methods"][method]["return"]["mean"] for r in result["tables"]]
            sds = [r["methods"][method]["return"]["sd"] for r in result["tables"]]
            n = result["tables"][0]["methods"][method]["return"]["n"]
            ax.errorbar(costs, means, yerr=1.96 * np.array(sds) / np.sqrt(n), marker="o", label=method)
        ax.set(xlabel="Cue cost", ylabel="Return summed over episodes")
    elif number == 5:
        rows = result["rows"]
        x = np.arange(len(rows))
        for i, name in enumerate(("state_ig", "parameter_ig", "structure_ig")):
            ax.bar(x + (i-1) * 0.24, [r[name] for r in rows], width=0.22, label=name)
        ax.set(xticks=x, xticklabels=[r["sensor"] for r in rows], ylabel="Expected gain (nats)")
    elif number == 6:
        for method, trace in result["example"].items():
            if isinstance(trace, list):
                ax.plot([0] + [x["step"] for x in trace],
                        [np.log(len(result["rules"]))] + [x["entropy"] for x in trace],
                        "o-", markersize=2, label=method)
        ax.set(xlabel="Query (one paired example)", ylabel="Model entropy (nats)")
    else:
        for action_n in sorted({r["actions"] for r in result["rows"]}):
            rows = [r for r in result["rows"] if r["actions"] == action_n]
            for kind, style in (("exact", "-"), ("beam", "--")):
                ax.semilogy([r["horizon"] for r in rows], [r[f"eval_{kind}"] for r in rows],
                            style, marker="o", label=f"A={action_n}, {kind}")
        ax.set(xlabel="Horizon", ylabel="Stage evaluations (log scale)")
    ax.legend(fontsize=8)
    ax.grid(alpha=0.2)
    fig.savefig(FIGURES / f"exp{number:02}.png", dpi=160)
    plt.close(fig)


def plot_rule_trace(result):
    trace = result["example"]["information_gain"]
    steps = np.arange(1, len(trace) + 1)
    fig, axes = plt.subplots(1, 3, figsize=(13.4, 5.6), layout="constrained",
                             gridspec_kw={"width_ratios": [1, 1, 1.3]})
    post = np.array([result["prior"]] + [r["posterior"] for r in trace]).T
    likes = np.array([r["yes_likelihood"] for r in trace]).T
    ig = np.array([r["information_by_query"] for r in trace]).T
    labels = ["".join("LCR"[value] for value in rule) for rule in result["rules"]]
    for ax, matrix, name, start in zip(axes, (post, likes, ig),
                                        ("Hypothesis probability", "P(yes | selected query, hypothesis)",
                                         "Expected information gain (nats)"), (0, 1, 1)):
        end = start + matrix.shape[1] - 0.5
        art = ax.imshow(matrix, aspect="auto", cmap="viridis", origin="lower",
                        extent=[start-0.5, end, -0.5, matrix.shape[0]-0.5])
        fig.colorbar(art, ax=ax, shrink=0.8, location="bottom", pad=0.15)
        ax.set(title=name, xlabel="Query step")
    ticks = np.arange(0, len(labels), 3)
    for ax in axes[:2]:
        ax.set(yticks=ticks, yticklabels=[labels[i] for i in ticks], ylabel="Rule: target for R/G/B")
        ax.axhline(result["example"]["true_rule"], color="white", ls=":", lw=0.9)
    axes[0].set_xticks(np.arange(len(trace)+1))
    axes[0].set_xlabel("Query step (0 = prior)")
    axes[1].set_xticks(steps, labels=["yes" if r["feedback"] else "no" for r in trace], rotation=38)
    axes[1].set_xlabel("Observed feedback by query step")
    axes[2].scatter(steps, [r["query_id"] for r in trace], marker="x", color="#ff6b6b",
                    label="Selected query")
    axes[2].set_ylabel("Candidate query index")
    axes[2].legend(loc="upper right")
    fig.suptitle(f"One information-seeking trial: {len(trace)} queries", x=.5)
    fig.savefig(FIGURES / "exp06_rule_trace.png", dpi=160)
    plt.close(fig)


def tabulate(number, result, folder):
    if number == 1:
        rows = [{"prior_r": r["prior_r"], "noise": r["noise"], "posterior_r": r["posterior"][1],
                 "entropy": r["entropy_posterior"], "vfe_exact": r["exact"]["vfe"],
                 "vfe_prior_as_q": r["approx"]["vfe"]} for r in result["rows"]]
    elif number == 2:
        rows = [{"policy_state_r": r["policy_state_r"], **{k: v for k, v in r["matched"].items() if k != "outcome"},
                 "mismatch_efe": r["mismatch"]["efe"], "mismatch_gap": r["mismatch"]["posterior_gap"],
                 "future_vfe": r["future_vfe_exact"], "feef": r["feef_full_joint"]} for r in result["rows"]]
    elif number == 3:
        rows = [{"reliability": r["reliability"], "cost": r["cost"],
                 **{k: p[k] for k in ("policy", "first", "efe", "reward", "cue_information", "policy_posterior")}}
                 for r in result["sweep"] for p in r["policies"]]
    elif number == 4:
        rows = [{"cost": r["cue_cost"], "method": m, "metric": k, **sample}
                for r in result["tables"] for m, stats in r["methods"].items() for k, sample in stats.items()]
    elif number == 5:
        rows = [{k: r[k] for k in ("sensor", "state_ig", "parameter_ig", "structure_ig")}
                for r in result["rows"]]
    elif number == 6:
        rows = [{"method": m, "metric": k, **sample} for m, stats in result["metrics"].items()
                for k, sample in stats.items()]
    else:
        rows = [{**{k: r[k] for k in ("actions", "horizon", "candidates", "eval_exact", "eval_beam")},
                 "metric": k, **sample} for r in result["rows"] for k, sample in r["metrics"].items()]
    with (folder / "summary.csv").open("w", encoding="utf-8", newline="") as handle:
        fields = list(dict.fromkeys(key for row in rows for key in row))
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", type=int, choices=range(1, 8),
                        help="rerun one experiment by number")
    args = parser.parse_args()
    FIGURES.mkdir(exist_ok=True)
    packages = ("numpy", "scipy", "matplotlib", "jsonschema")
    environment = {"python": platform.python_version(), "platform": platform.platform(),
                   "dependencies": {p: metadata.version(p) for p in packages}}
    put(ROOT / "environment.json", environment)
    print(environment, flush=True)
    for folder in sorted(ROOT.glob("exp[0-9][0-9]_*")):
        num = int(folder.name[3:5])
        if args.only is not None and args.only != num:
            continue
        config = json.loads((folder / "config.json").read_text(encoding="utf-8"))
        now = perf_counter()
        result = import_module(f"{folder.name}.run").run(config)
        put(folder / "results.json", result)
        plot(num, result)
        if num == 6:
            plot_rule_trace(result)
        tabulate(num, result, folder)
        print(f"PASS {folder.name} {perf_counter()-now:.3f}s", flush=True)


if __name__ == "__main__":
    main()
