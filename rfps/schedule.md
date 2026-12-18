# Daily run schedule (on since 2026-12-08)

- **Tool:** the Claude desktop app's local scheduled tasks, so each run works in this repo with the browser.
- **When:** every day at 7:00 AM Pacific (`0 7 * * *`). Runs only while the app is open and the Mac is awake; a missed run happens at next launch.
- **Task id:** `social-gear-daily-rfps`

## Prompt each run gets

```
You are running the Social Gear AI daily RFP pipeline in /Users/riz/Social-gear.

1. Read rfps/README.md (the runbook) and rfps/profile.md (targeting, what we hold) and follow them exactly.
2. Today's run: expire, find, score, track, draft, demo, report — as the runbook says.
   - Search Ventura + LA counties, the rest of California, and nationwide public or private bids where remote delivery is allowed. Skip only SAM.gov listings. Under $150k or budget not stated.
   - Use only public pages that open without a login. Never log in, create accounts, accept terms, solve CAPTCHAs, or submit anything.
   - Add finds through `node scripts/rfp-tracker.js add <file>`; it skips anything already tracked.
   - Draft folders for kept RFPs scoring 60+; concept demos only for 80+ (at most one new demo per run).
   - Never invent metrics, references, past clients, certifications or prices; mark them [RIZ: ...] and list them in questions-for-riz.md.
   - Repo is public: no personal phone numbers or emails, no IDs, no pricing.
3. Run `node --test tests/*.test.js`. Do not commit, push or merge.
4. Save the digest to rfps/digests/<YYYY-MM-DD>.md and end with it as your final message:
   new finds, drafts ready for Riz, deadlines in the next 14 days, and any blockers or logins Riz must do himself.

Nothing is ever submitted, signed or sent. Email, if useful, goes to IONOS (riz@social-gear.com) as a draft only, never Gmail.
```
