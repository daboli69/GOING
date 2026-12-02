import os, json, argparse, time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

def utc():
    return datetime.now(timezone.utc).isoformat()

def read_pages(path, query, key):
    pages = []
    params = {**query, "per_page": 100}
    for _ in range(100):
        url = "https://api.balldontlie.io" + path + "?" + urlencode(params, doseq=True)
        for attempt in range(4):
            try:
                time.sleep(0.25)
                with urlopen(Request(url, headers={"Authorization": key, "Accept": "application/json"}), timeout=20) as response:
                    result = json.load(response)
                    pages.append({"captured_at": utc(), "request": url, "response": result})
                break
            except HTTPError as exc:
                if exc.code in (401, 403, 404):
                    return pages, exc.code
                if exc.code != 429 and exc.code < 500 or attempt == 3:
                    return pages, exc.code
                time.sleep(2 ** (attempt+1))
            except (URLError, TimeoutError):
                if attempt == 3:
                    return pages, "timeout"
                time.sleep(2 ** (attempt+1))
        cursor = result.get("meta", {}).get("next_cursor")
        if cursor is None:
            return pages, 200
        if cursor == params.get("cursor"):
            raise RuntimeError("Pagination repeated a cursor")
        params["cursor"] = cursor
    raise RuntimeError("Pagination exceeded the audit limit")

def capture(output, first, last):
    key = os.environ.get("BALLDONTLIE_API_KEY")
    if not key:
        raise RuntimeError("BALLDONTLIE_API_KEY is required in the capture environment")
    data = {"window": [first, last], "started_at": utc(), "status": {}}
    data["games"], data["status"]["games"] = read_pages("/nba/v1/games",
        {"start_date":"2025-10-01", "end_date":last}, key)
    if data["status"]["games"] != 200:
        raise RuntimeError("Games capture unavailable, status " + str(data["status"]["games"]))
    ids = [g["id"] for page in data["games"] for g in page["response"]["data"]
           if first <= g["date"] <= last]
    for name, endpoint in (("latest", "/nba/v2/odds"), ("opening", "/nba/v2/odds/opening")):
        data[name] = []
        statuses = []
        for i in range(0, len(ids), 30):
            pages, status = read_pages(endpoint, {"game_ids[]": ids[i:i+30]}, key)
            data[name].extend(pages)
            statuses.append(status)
            if status in (401,403,404):
                break
        data["status"][name] = statuses
    data["finished_at"] = utc()
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(data, separators=(",", ":"))+"\n", encoding="utf-8")
    print(json.dumps({"statuses": data["status"], "games_in_window": len(ids),
        **{name: sum(len(p["response"]["data"]) for p in data[name]) for name in ("games","latest","opening")}}))

if __name__ == "__main__":
    cli = argparse.ArgumentParser(description="Capture NBA audit outcomes and market quotes")
    cli.add_argument("output", type=Path)
    cli.add_argument("--first", default="2026-10-23")
    cli.add_argument("--last", default="2026-11-30")
    args = cli.parse_args()
    capture(args.output, args.first, args.last)
