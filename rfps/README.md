# Daily RFP pipeline

Finds public bids Social Gear AI can deliver, scores them, tracks them, drafts responses and builds concept demos for the best fits.
Each run stops at **ready for Riz**.

## Hard rules

- **Nothing gets submitted automatically.** Submitting a bid, creating a vendor or portal account, accepting terms, signing, or sending email each need Riz's explicit yes for that RFP. Email may go into IONOS (riz@social-gear.com) as a **draft only**, never Gmail.
- Never log in, type a password, solve a CAPTCHA or get around bot detection. If a portal needs a login, note it and ask Riz to sign in himself.
- Never invent metrics, testimonials, past clients, references, certifications or prices. Anything we can't support goes in the RFP's `questions-for-riz.md`.
- This repo is public. No personal phone numbers or emails, no UEI or tax IDs, no pricing, no private client data. Stock photos are labelled as stock.
- Commit, push or merge only when Riz asks.

## Who we bid as

See [profile.md](profile.md): what Social Gear delivers, what it holds (registrations, insurance), and the targeting Riz chose.

## Each run

1. **Expire.** `node scripts/rfp-tracker.js expire` drops open RFPs past their due date.
2. **Find.** Search Google and public bid sources (state and county portals, Cal eProcure public events, city bid pages, school districts and colleges, chambers, DMOs, nonprofit RFP boards, RFPdb-type aggregators) for open RFPs, RFQs and RFIs in the categories in `profile.md`. Include private-sector RFPs. Use only pages that open without a login. Skip SAM.gov listings; everything else is in.
3. **Score.** Score each find with the rubric below. Record every dropped find with a `drop_reason`.
4. **Track.** Write the finds to a scratch JSON file and run `node scripts/rfp-tracker.js add <file>`. The script skips anything already tracked (same URL, or same issuer and title), so re-finding an RFP is safe.
5. **Draft.** For each kept RFP scoring 60+ with no blocker, create `rfps/<slug>/`:
   - `checklist.md` — every requirement pulled from the RFP: submission method, due dates, format, page limits, required forms, eligibility, evaluation criteria. Each line cites the RFP section.
   - `response.md` — the draft response in the issuer's required order and headings. Unknowns are marked `[RIZ: ...]`.
   - `questions-for-riz.md` — only what Riz can answer: pricing, references, insurance, signatures, registrations, go/no-go.
   Then set `status` to `drafting`, and to `ready for Riz` once all three files are done.
6. **Demo.** For the strongest fits (score 80+), build a small concept demo under `proposals/<slug>/` the way the Conejo Chamber concepts and receptionist demos were built, reusing `lib/receptionists/` where an AI receptionist fits. Pages are `noindex`. Use the design skills (impeccable, design-taste-frontend, web-design-guidelines). Run `node --test tests/*.test.js`.
7. **Report.** `node scripts/rfp-tracker.js digest` prints the digest. Add a line on any demo built and any blockers. Save the digest to `rfps/digests/<date>.md`.

## Scoring rubric (0–100)

| Factor | Points | How |
| --- | --- | --- |
| Fit | 0–35 | 35 = core work we do with AI tools (website, AI chat/receptionist, social, video, content, SEO, dashboards). 15 = part of the scope fits. 0 = not our work. |
| Time | 0–15 | 15 = 21+ days to due date. 10 = 14–20. 5 = 7–13. 0 = under 7 days (drop unless trivial). |
| Eligibility | 0–25 | 25 = nothing we lack. Subtract for each gap (professional liability/E&O we don't hold, local office, bonding, certifications, mandatory in-person meeting we can't make). Any hard blocker → drop. |
| Size | 0–10 | 10 = stated budget under $150k. 5 = not stated. 0 = over $150k (drop). |
| Effort | 0–15 | 15 = short proposal, few forms. 8 = standard. 0 = heavy (notarized forms, hard copies, long technical volumes). |

Hard blockers (drop and record why): expired; listed on SAM.gov; budget over $150k; local-vendor-only outside our area; required license or certification we don't hold and can't get by the due date; mandatory in-person event we can't attend; requires a bond.

Not blockers but flagged for Riz: professional liability / E&O / cyber insurance (we hold general liability only); workers comp; auto; references.

## Files

- `tracker.json` — source of truth. Edit with the script or by hand, then `node scripts/rfp-tracker.js render`.
- `tracker.md` — generated table.
- `<slug>/` — per-RFP checklist, draft response and questions.
- `digests/` — one digest per run.

Fields per RFP: `title`, `issuer`, `source_url`, `doc_url`, `location`, `service_category`, `due_date`, `questions_deadline`, `budget`, `score`, `score_notes`, `status` (new / drafting / ready for Riz / submitted / dropped), `drop_reason`, `next_action`, `folder`, `demo`, `first_seen`, `last_checked`.
