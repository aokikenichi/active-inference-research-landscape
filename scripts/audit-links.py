"""Check public external URLs with GET/redirect handling. HTTP reachability is separate from scientific review."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from subprocess import run
from threading import BoundedSemaphore, Lock
from urllib.parse import urldefrag, urlsplit, urlunsplit
import json

ROOT = Path("reports/step5")
entries = set(json.loads((ROOT / "external-urls.json").read_text()))
entries.add("https://aokikenichi.github.io/active-inference-research-landscape/")
by_url = {}
for value in sorted(entries):
    by_url.setdefault(urldefrag(value).url, []).append(value)
locks = {}
guard = Lock()
def check(url):
    with guard:
        gate = locks.setdefault(urlsplit(url).netloc, BoundedSemaphore(2))
    with gate:
        result = run(["curl","-sS","-L","--max-redirs","6","--connect-timeout","7","--max-time","12",
                      "--max-filesize","3000000","--proto","=https,http","--proto-redir","=https,http","-o","/dev/null",
                      "-w","%{http_code}\t%{url_effective}\t%{num_redirects}\t%{content_type}",url],
                     text=True,capture_output=True,check=False)
    code, final, redirects, content = result.stdout.split("\t")
    status = int(code)
    if 200 <= status < 300:
        category = "http_2xx" if result.returncode in {0,63} else "transfer_error"
    elif status in {404,410}:
        category = "http_not_found"
    elif status in {401,403,429,503}:
        category = "restricted_or_unavailable"
    elif status:
        category = "other_http"
    else:
        category = "network_error"
    resolved = urlsplit(final)
    # Strip redirect session parameters before storing the diagnostic.
    final_path = urlunsplit((resolved.scheme, resolved.netloc, resolved.path, "", ""))
    return {"url":url,"anchors":by_url[url],"status":status,"final_url":final_path,"redirects":int(redirects),
            "content_type":content,"curl_exit":result.returncode,"classification":category}

with ThreadPoolExecutor(max_workers=14) as executor:
    observed = list(executor.map(check,sorted(by_url)))
summary = dict(Counter(row["classification"] for row in observed))
(ROOT/"external-http.json").write_text(json.dumps({"summary":summary,"results":observed},ensure_ascii=False,indent=2)+"\n")
print(f"{len(entries)} source links, {len(observed)} distinct HTTP targets: {summary}")
