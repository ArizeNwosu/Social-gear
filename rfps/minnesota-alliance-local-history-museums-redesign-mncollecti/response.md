# DRAFT: Proposal to the Minnesota Alliance of Local History Museums

**Redesign of MNCollections.org** · Social Gear AI · [RIZ: date]

> Draft for Riz. Not submitted. `[RIZ: ...]` marks facts only Riz can supply.

## Our understanding
MNCollections gathers about 70 museums' catalogues, more than 1.5 million objects, into one public portal. It was built in 2018 on CollectiveAccess Pawtucket. The redesign has to do four things at once: meet WCAG 2.2 AA (the University of Minnesota's requirement for the Veterinary History Museum made that urgent), make search and contributor pages work for visitors, get the collection pages found by search engines, and give MALHM's two-person team tools to see and fix data-sync problems without calling a developer.

## Approach and methodology
**Phase 1: Discovery and audit (June–July 2027)**
- Automated and manual WCAG 2.2 AA audit of the current portal (keyboard, screen reader, contrast, focus, reflow, target size), with every issue logged against a page template.
- Review of search logs and analytics, if available, plus short calls with 3–5 member museums.
- Technical review with Whirl-i-Gig: theme structure, the sync process, server stack.
- Output: audit report, prioritized fix list, sitemap and wireframes.

**Phase 2: Design (Aug–Sept 2027)**: Mockups for home, search results, advanced search (objects and entities), object page, contributor page and featured galleries. Three rounds of feedback with MALHM and its partners.

**Phase 3: Build (Oct 2027–Feb 2028)**
- A new accessible Pawtucket theme. All theme code is MALHM's under a non-exclusive, non-terminable license, and CollectiveAccess extensions are published under GPLv3.
- XML sitemaps for objects, entities and contributors; bot filtering tuned so search engines are let in while scrapers stay throttled.
- Sync dashboard: last sync per member site, failures, and a button to force a re-sync of selected records.
- The Veterinary History Museum's records checked and fixed as the model collection.

**Phase 4: Test, train, launch (Mar–May 2028)**: Full WCAG 2.2 AA re-audit; staff and volunteer training on SEO basics, the sync dashboard and handling issues, with written guides; launch on MALHM's servers; handover of all source, configuration and documentation by June 1, 2028.

**Ongoing accessibility audit plan:** an automated scan of key templates every quarter, a manual check on any template change, and an accessibility statement with a feedback route.

## What we need from MALHM and Whirl-i-Gig
- MALHM: one decision-maker for approvals, introductions to 3–5 member museums, analytics access, and a staging server or space on the current server.
- Whirl-i-Gig: repository and staging access, a walkthrough of the sync mechanism, and review of any change that touches Providence or core Pawtucket code. [RIZ: confirm teaming plan.]

## Team and experience
[RIZ: team. Nonprofit and museum experience. CollectiveAccess/PHP partner if teaming.]

## Budget
[RIZ: price by phase, plus support terms, written to fit MALHM's grant application.]

## References
[RIZ: 3 references, preferably nonprofits or museums.]
