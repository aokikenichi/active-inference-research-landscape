"""Compare the scratch reference rerun with immutable Step 4 expected values."""
import json
from math import isclose
from pathlib import Path
from sys import argv

root = Path("labs")
scratch = Path(argv[1])
fixtures = []
mismatches = []
comparisons = []
def compare(actual, expected, where, atol=1e-9, rtol=1e-8):
    if isinstance(expected, dict) and isinstance(actual, dict):
        assert set(expected) == set(actual), where
        for key, value in expected.items():
            if "seconds" not in key:
                compare(actual[key], value, f"{where}.{key}", atol, rtol)
    elif isinstance(expected, list) and isinstance(actual, list):
        assert len(expected) == len(actual), where
        for index, (a, b) in enumerate(zip(actual, expected)):
            compare(a, b, f"{where}[{index}]", atol, rtol)
    elif type(expected) is float:
        assert isclose(actual, expected, abs_tol=atol, rel_tol=rtol), (where,actual,expected)
    else:
        assert type(expected) is type(actual) and expected == actual, (where,actual,expected)

for path in sorted((root/"expected_outputs").glob("*.json")):
    stored = json.loads(path.read_text())
    regenerated = json.loads((scratch/"expected_outputs"/path.name).read_text())
    compare(regenerated, stored, path.name, stored["abs_tolerance"], stored["relative_tolerance"])
    fixtures += [f'{path.stem}/{case["name"]}' for case in stored["cases"]]
for path in sorted(root.glob("reference_python/experiments/exp*/results.json")):
    expected = json.loads(path.read_text())
    actual = json.loads((scratch/path.relative_to(root)).read_text())
    try:
        compare(actual, expected, path.parent.name)
        comparisons.append({"experiment":path.parent.name,"status":"Pass"})
    except AssertionError as issue:
        comparisons.append({"experiment":path.parent.name,"status":"Partial","difference":str(issue)})
        mismatches.append(path.parent.name)
result = {"fixture_count":len(fixtures),"reference_rerun_against_step4":comparisons,
    "environment":json.loads((scratch/"reference_python/experiments/environment.json").read_text()),
    "technical_checks":json.loads((scratch/"reference_python/validation/primary_source_checks.json").read_text())}
Path("reports/step5/python.json").write_text(json.dumps(result,indent=2)+"\n")
assert len(fixtures) == 40
print(f"Pass {len(fixtures)} regenerated Python fixtures. Reference experiment snapshots with differences: {mismatches}")
