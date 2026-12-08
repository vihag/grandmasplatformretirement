# Grandma’s Platform Retirement

An interactive Factory field lab that follows a daily sales report from Grandma’s Teradata warehouse to Grandson’s Databricks lakehouse. The SQL parity check runs locally. The Factory and GitHub controls teach the workflow without creating anything outside the browser.

## Run it

Requires Python 3.10+ with SQLite 3.25+ (for window functions) and a modern browser. No packages, credentials, or network connection are needed to run the demo. Documentation links are optional and open separately.

From the extracted project folder:

```sh
python3 server.py --port 8765
```

Open <http://127.0.0.1:8765/>. If that port is in use, choose another with `--port`. Press `Ctrl+C` in the terminal to stop the server. The server listens only on loopback. Refreshing the page resets demo progress.

## What to try

| Route | What it teaches | Try this |
| --- | --- | --- |
| Session | Fix one specific issue in a Droid conversation. | Run the original Databricks candidate, inspect the West-region discrepancy, apply the fix, and rerun. |
| Mission | Ship a bounded outcome with a plan and acceptance checks. | Approve the plan, capture the baseline, verify the corrected candidate, and mark the slice delivered. |
| Workstream | Coordinate owners and ongoing work. | Inspect the owners’ tasks. Open PR #24, run its failing check, apply the patch, rerun, approve as reviewer, and merge in the demo. Then compare manual and scheduled automation runs. |
| Guided run | Carry evidence and context without confusing the product boundaries. | Attach the Session results to a new Mission manually. Deliver the slice, then use the documented **Continue as workstream** action in the demo. Inspect the carried evidence and the regular worker sessions in the Workstream. |

The sample branch rules require passing CI and human approval before the demo merge. No PR is sent to GitHub and no scheduled job is created. **Run standalone check now** models a separate standalone automation. A simulated scheduled tick can instead send its result to the demo Workstream feed. In Factory, workstream-bound runs usually deliver to the orchestrator or an agent’s session. The delivery configuration, not whether someone clicked **Run now**, determines the destination.

## SQL and tests

```sh
python3 -m unittest discover -s tests -v
python3 migration.py broken  # expected exit 1 and a West-region mismatch
python3 migration.py fixed   # expected exit 0 and matching results
```

`sql/teradata_daily_sales.sql` illustrates the source `QUALIFY` query without running it. SQLite runs the same portable window-function SQL shown for each Databricks candidate (`sql/databricks_broken.sql` and `sql/databricks_fixed.sql`). The original excludes void events too early, so an older posted event can survive. The corrected query selects the latest event before testing its status. This is not validation on either vendor’s runtime.

`fixtures/order_events.json` contains deterministic synthetic orders. `fixtures/expected_daily_sales.json` holds hand-reconciled legacy totals. The tests compare groups by date and region, checking both distinct latest-order counts and net integer cents instead of only counting result rows. In West, the hand-reconciled and corrected result is 3 orders and 2,099 cents. The original yields 4 orders and 14,599 cents.

The browser uses `GET /api/catalog` to display the SQL and its unified diff, and `POST /api/parity` with `{"candidate":"broken"}` or `{"candidate":"fixed"}` to run the same checks used by the CLI. `server.py` serves both the API and `static/`.
