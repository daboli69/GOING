# Market Watch

Sportsbook and exchange prices side by side.

**Market Watch.** Available in GOING UP, LONG, GOAL, YARD, CBB, CWB and FBS. Compare sportsbook moneylines, spreads and totals from ESPN with winner prices from Kalshi, Polymarket and Polymarket US. The NBA and NFL pages also show their published ensemble forecasts where available. The college pages use GOING’s published matchup forecasts, and GOING YARD uses its game winner forecast when it matches the matchup and first pitch. GOING FIGHTS has its own bout-level Fight Lines and ensemble pages. Sportsbook win chances remove the vig. Exchange prices are listed by venue. The scheduled Pages workflow runs the pinned Sports Leader MCP server over local stdio in a read-only job. The browser reads the published JSON and shows when each source was captured. Delayed sportsbook snapshots stop contributing to the forecast comparison after 45 minutes. Started games drop off the board at kickoff. No keys, VPS, or AI subscription are needed.

To capture Market Watch locally, clone [Sports Leader MCP](https://github.com/WalrusQuant/sports-leader-mcp) at the commit in `deploy.yml`, run `npm ci --ignore-scripts` and `npm run build` there, then point `SPORTS_LEADER_MCP` at its checkout and run `node scripts/market-watch.mjs` from GOING. The captured files go in `site/data/market-watch/`.
