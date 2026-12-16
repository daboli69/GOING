# Permitted network capture

`network_capture.py` opens each configured page in a headless browser, listens to the page's own Fetch and XHR
responses (`page.on("response")`), keeps those with a JSON content type or a URL containing one of the site's
`api_keywords`, saves every payload unchanged (with URL, capture time and SHA-256), and normalizes the records it finds
into `compiled_records.json` (fields: source_domain, captured_at, request_url, record_type, event, start_time, team,
player, market, side, line, price, probability, projection, units, result, posted_at, plus `extra` for anything
unmapped; absent fields are null). New records are appended; repeats are dropped.

**Permission gate.** A site runs only when its `permission` entry has `granted_by`, `granted_on` and `scope` ("public
pages" or "members pages"). Paste the key line of the permission email into `evidence`. A saved login
(`storage_state`) is refused unless the scope covers members pages. Without a record the site is skipped and the
reason is written to `run_summary.json`.

**Configuration (`sites.config.json`), per site:** `urls`; `api_keywords`; `record_paths` (dotted paths to record
lists, otherwise found automatically); `field_aliases` (that site's labels mapped to target fields, on top of the
built-in ones); `wait` (`until`: networkidle, load, domcontentloaded or selector; `selector`; `response_keyword`;
`extra_ms`; `timeout_ms`); `delay_ms` between pages.

**Errors.** Each page and each site has its own error handling: a timeout or failure is recorded and the run moves on.

**Run:** `CHROMIUM_PATH=/path/to/chrome python3 network_capture.py sites.config.json OUT_DIR [--only DOMAIN]`
(`CHROMIUM_PATH` is optional; by default Playwright's own browser is used.) Python 3.10+, `pip install playwright`.
