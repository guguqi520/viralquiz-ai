"""Probe public, unparameterized seller URLs. No SDK or Google requests."""
from http.client import HTTPConnection, HTTPSConnection, HTTPException
from urllib.robotparser import RobotFileParser
from urllib.parse import urljoin

HOST = "playviralquiz.com"
SELLERS = {"/ads.txt": "5562307363801558", "/app-ads.txt": "5375565155568595"}
LIMIT = 16384


def read(scheme, path):
    conn = (HTTPSConnection if scheme == "https" else HTTPConnection)(HOST, timeout=10)
    try:
        conn.request("GET", path, headers={"User-Agent": "ViralQuiz-site-check/1.0"})
        response = conn.getresponse()
        return response.status, response.headers, response.read(LIMIT + 1)
    finally:
        conn.close()


def check(scheme, path, fetch=read):
    url = f"{scheme}://{HOST}{path}"
    status, headers, body = fetch(scheme, path)
    trace = str(status)
    if scheme == "http" and status in (301, 302, 303, 307, 308):
        if urljoin(url, headers.get("Location", "")) != f"https://{HOST}{path}":
            raise ValueError("unexpected redirect destination")
        status, headers, body = fetch("https", path)
        trace += f" -> {status}"
    if status != 200 or len(body) > LIMIT:
        raise ValueError(f"HTTP {trace}, {len(body)} bytes")
    if headers.get("Content-Type", "").split(";")[0].strip().lower() != "text/plain":
        raise ValueError("expected text/plain")
    content = body.decode("utf-8-sig").strip()
    if path == "/robots.txt":
        robots = RobotFileParser()
        robots.parse(content.splitlines())
        for agent in ("Googlebot", "Mediapartners-Google", "Google-adstxt", "Google-AdMob-AdsTxt"):
            for name in SELLERS:
                if not robots.can_fetch(agent, urljoin(url, name)):
                    raise ValueError(f"{agent} blocked for {name}")
    elif content != f"google.com, pub-{SELLERS[path]}, DIRECT, f08c47fec0942fa0":
        raise ValueError("seller record mismatch")
    return trace


if __name__ == "__main__":
    failed = False
    print("Public file reachability only. Google crawl and approval are separate.")
    for path in (*SELLERS, "/robots.txt"):
        for scheme in ("https", "http"):
            try:
                print(f"{scheme}://{HOST}{path}", check(scheme, path), "OK")
            except (HTTPException, OSError, ValueError) as error:
                failed = True
                print(f"::error::{scheme}://{HOST}{path} {error}")
    raise SystemExit(int(failed))
