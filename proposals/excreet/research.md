# Excreet: site research and overhaul notes

Read on December 27, 2026, from excreet.com (WordPress + Divi, WooCommerce, Paid Memberships Pro style checkout via Stripe).
Every fact below lists the page it came from. Nothing here is from outside the site unless marked.

## What the business is

| Fact | Source |
| --- | --- |
| Tagline: "A Pre-Clinical Warning System". Meta description: "Your body warns every day. Excreet translates that warning." | https://excreet.com/ |
| Hero copy: "Excreet translates that warning with — just your phone. Your bathroom becomes your laboratory." | https://excreet.com/ |
| Describes itself as "Daily body signal tracking, AI pattern recognition, and a cellular support supplement". | https://excreet.com/explore/ |
| "Is this a medical product? No. Excreet is an educational wellness tool. It reads body signal patterns and helps you ask better questions. It does not diagnose, treat, or replace medical care." | https://excreet.com/membership-options/ |
| Terms describe "a members-only digital wellness intelligence platform that generates personalized health trend insights and naturopathic protocol suggestions based on information voluntarily submitted by members." | https://excreet.com/terms-waiver-agreement/ |
| Articles are signed "Excreet Naturopathy" ("Cellular Voltage Series"). Author shown only as "admin". | https://excreet.com/author/admin/ |
| A Spanish version exists at /es/. | https://excreet.com/es/ |

## Owner and contact

- **No owner, founder or team member is named anywhere on the site.** Terms mention "its founders, operators" without names. (https://excreet.com/terms-waiver-agreement/)
- **No phone number, street address or business hours are published.**
- Published emails (Cloudflare-obfuscated on the page):
  - support@excreet.com — shipping problems, returns (https://excreet.com/product/excreet-signature-formula/, https://excreet.com/refund_returns/)
  - billing@excreet.com — digital-service refunds and billing disputes (https://excreet.com/refund_returns/)
  - partnerships@excreet.com — partner applications (https://excreet.com/contact/)
  - privacy@excreet.com, compliance@excreet.com (https://excreet.com/privacy-policy/, https://excreet.com/terms-waiver-agreement/)
- The "Contact" page is actually a partner application form (name, company, email, program choice) and says "Do not submit health information, payment details, or identity documents." (https://excreet.com/contact/)
- Social profiles: none linked on the pages read.
- Reviews: none. Member Stories says "Member videos are on their way — our first contributors are recording now." Product page shows "Reviews (0)". (https://excreet.com/member-stories/, https://excreet.com/product/my-healing-system-dashboard/)

Outreach note: there is a published business email (support@excreet.com) but no owner's email or name.

## Products and published prices

| Item | Price / terms | Source |
| --- | --- | --- |
| Starter membership | $15/mo, billed monthly, cancel anytime. Daily Body Check (unlimited), 10 Ministry of Healing sessions/mo, Vitality Score + pattern reading, Doctor Visit Summary, Excreet Store access, SMS reminders (US numbers only), automatic affiliate enrollment | https://excreet.com/membership-options/ |
| Premium membership | $25/mo. Same as Starter with 20 Ministry of Healing sessions/mo; higher referral earnings | https://excreet.com/membership-options/ |
| Explore page version of Premium | Adds "Deeper pattern analysis & trend alerts" and "Priority member support"; says affiliate payout is Premium-only ("only available at the Premium tier") | https://excreet.com/explore/ |
| Protocol Session | $29 one-time, 30-day access to an AI-generated personalized protocol | https://excreet.com/membership-levels/, https://excreet.com/refund_returns/ |
| Excreet Signature Formula ("Internal Body Wash — Cell Ready Minerals") | $65, 32 fl oz, 30-day supply; free shipping, US only, ships within 3 business days | https://excreet.com/product/excreet-signature-formula/, https://excreet.com/shop/ |
| Partner picks (Amazon Associate links) | 10 products from $14.99 to $24.99 (flax oil, olive oil, vitamin C, niacin, enzymes, urine test strips, iodine, coconut oil); "prices shown are approximate" | https://excreet.com/shop/ |

What a member needs: "Just pH test strips (available on Amazon for ~$8) and your phone camera … The whole check-in takes under 5 minutes." (https://excreet.com/membership-options/)

"Ministry of Healing" is described as "Your private AI health intelligence companion. It knows your check-in history and can guide you through what your body signals mean, what to do about them, and what to bring to a doctor visit." (https://excreet.com/membership-options/)

Members-only "Clinical Pattern Report" lists "Pharmaceutical drug interaction analysis", red-flag triage tiers and "Lab marker triggers — exactly what to ask your doctor to test". (https://excreet.com/intake-processing/)

## Policies

- Cancel anytime from Membership Account → Cancel; access continues to end of paid period; no cancellation fees. (https://excreet.com/membership-options/, https://excreet.com/refund_returns/)
- Full refund of first month only within 48 hours of sign-up and only if no AI report or Ministry session was used; renewals non-refundable. Billing errors: email within 30 days, response within 5 business days. Refund requests answered in 3–5 business days. (https://excreet.com/refund_returns/)
- Formula returns: unopened within 30 days, buyer pays return shipping; damaged or wrong items reported within 7 days are replaced free. (https://excreet.com/product/excreet-signature-formula/)
- Privacy: "Health intake data and daily wellness logs are submitted to AI models operated by Anthropic (Claude) and/or OpenAI." SMS via Twilio. (https://excreet.com/privacy-policy/)

## Affiliate and partner programs

- Membership referrals: Starter member earns $5/mo per referral; Premium member earns $5/mo per Starter referral and $10/mo per Premium referral, while both stay active. $50 minimum, paid every 2 weeks. (https://excreet.com/affiliate-area/, https://excreet.com/membership-options/)
- Product Affiliate (Formula): 13% = $8.45 per bottle; requires active membership, 30 days of personal use, US residence, W-9, FTC disclosures; PayPal payouts. (https://excreet.com/affiliates/)
- Corporate Wellness: US companies with 25–75 employees; 14-day pilot $35/employee (min 25), then $52/employee/month, 3-month minimum, 30-day notice. (https://excreet.com/affiliates/)
- Also B2B Wholesale and Import/Export programs (details on the affiliates page). (https://excreet.com/affiliates/)

## The current "booking" or conversion flow

There is no consultation, call or booking step. The flow is:
Home (one screen, 4 buttons) → "What is Excreet?" (/explore/, explainer video + two plans) → membership checkout (Stripe) → members-only Getting Started (login wall). (https://excreet.com/, https://excreet.com/explore/, https://excreet.com/getting-started/)

So a "pre-consultation intake" does not map to anything on the site today. The closest real moment is **before someone buys a membership**: they have questions (is it medical, what do I need, can I cancel, is it US only, how does the affiliate part work), and right now the only written channel is a partner form that tells them not to share health information.

## Robots / content signals

robots.txt sets `Content-Signal: search=yes,ai-train=no,use=reference` and blocks AI crawlers including ClaudeBot and GPTBot. Pages were read once by a normal request for this research; nothing was used for training. Worth mentioning to the owner if a receptionist is pitched, since it would answer from site text.

## What to overhaul

### Messaging (highest risk)
- **Health claims contradict the site's own disclaimer.** The site says it "does not diagnose, treat, or replace medical care", yet Explore/Learn/blog copy ties the product to cancer, Alzheimer's ("a voltage crisis in the brain"), "drain your cellular voltage", and the Formula to "reduce systemic inflammation". The members-only page promises "drug interaction analysis". For a supplement + AI health product sold by subscription, this is the biggest liability on the site (FTC substantiation, FDA structure/function rules). The rebuild should lead with what it actually is: a daily habit tracker with a pH strip and a phone, plus an AI companion for preparing doctor visits.
- Name collisions: "Internal Body Wash" (product title) vs "Signature Formula" vs "Cell Ready Formula" for the same $65 bottle.
- Plans contradict each other: Explore says affiliate payouts are Premium-only; Membership Options and Affiliate Area say both tiers earn.
- The affiliate pitch ("your membership pays for itself") sits beside a health decision, which undercuts trust.

### Structure
- Homepage is a single image with four buttons and four pill links. No explanation of how it works, no pricing, no FAQ, no footer, no policy links.
- "Contact" is a partner form; customers have no obvious way to ask a question before buying.
- Duplicate pricing blocks on Membership Options (two comparison tables). "Hello world!" default post still live. "Getting Started" and "Know the Signals" are empty behind a login.
- Member Stories has a consent gate in front of zero videos.

### Conversion path
- No "how it works in 3 steps" before the price. No answer to "what do I need" (pH strips + phone) on the homepage.
- No reviews, no named people behind the company, no address or phone: nothing that tells a cautious buyer who they are paying.
- One clear primary CTA (Start with Starter) is missing; the hero offers four equal buttons including "Members Only" and "Shop".

### Mobile
- Homepage stacks 5 pill buttons over the logo and bottle; hero text sits on a busy photo. Gold-on-pink text fails contrast. (Seen at 375 px.)

### Speed
- Homepage HTML alone is ~687 KB (inline styles/markup from Divi) for one screen of content. Server response is fast (~0.12 s TTFB); weight is the problem, not the host.
- Explore autoloads an MP4 explainer.

### Accessibility
- Gold/yellow text over a photograph, pink on purple buttons: low contrast.
- Emoji used as list bullets (🧔, 💋, 👩‍⚕) on pricing, read aloud by screen readers.
- Email addresses hidden behind Cloudflare obfuscation (need JS).

### SEO basics
- One H1 on the homepage, but almost no indexable text (meta description is a single line).
- No Organization or Product structured data seen; no reviews to mark up.
- Category/product pages like "My Healing System Dashboard" are empty "Uncategorized" WooCommerce stubs.
- robots.txt blocks Google-Extended and GoogleOther (fine), but also blocks AI assistants that could cite the brand.

## Recommendation

1. Rebuild the homepage as one honest scroll: what it is (a 5-minute daily check with a pH strip and your phone), how it works, both plans side by side with one corrected feature list, the Formula, the "not a medical product" statement up front, FAQ, and a real contact path. Drop disease claims from public pages.
2. Add a pre-membership intake receptionist ("Before you join"): answers only from the published plan, policy and shipping facts, never interprets symptoms or gives health advice, collects no health information (matching their own form's rule), and notes the person's name, email, which plan they're weighing, US or not, and their questions for the team.

## Sources for lines used in the draft

| Draft line | Source wording | Source |
| --- | --- | --- |
| "Billed monthly … No contracts, no cancellation fees" | "Billed monthly · Cancel anytime · No contracts"; "Cancel anytime, no fees" | https://excreet.com/membership-options/ |
| "Upgrade from your dashboard at any time" | "You can upgrade from Starter to Premium at any time from your member dashboard." | https://excreet.com/explore/ |
| Plan subtitles | "Best way to start reading your body." / "Double the healing sessions. Double the insight." | https://excreet.com/membership-options/ |
| SMS reminders are opt-in | "If you provide a phone number and opt in to SMS wellness reminders" | https://excreet.com/privacy-policy/ |
| Formula: ionic minerals, Cassia and Aloe, no fillers or artificial colours | "Cell-ready ionic minerals…", "Soothing Cassia and Aloe…", "Zero fillers or artificial colours", "bioavailable minerals and botanicals" | https://excreet.com/product/excreet-signature-formula/ |
| Refund email "from your account email" | "Email billing@excreet.com from the email address associated with your account." | https://excreet.com/refund_returns/ |
| Phone numbers "stored encrypted" | "Phone numbers are stored encrypted and are never shared with third parties except Twilio" | https://excreet.com/privacy-policy/ |

The receptionist in the "Ask before you join" section is a Social Gear proposal, not an existing Excreet service; the draft says so.

## Images used in the draft (all Excreet's own, loaded from excreet.com)

- Bathroom hero photo: /wp-content/uploads/excreet-home-mobile-20261109/bathroom.webp (homepage)
- Bottle and phone cut-outs: /wp-content/uploads/excreet-home-mobile-20261109/bottle.png, phone.png (homepage)
- Logo: /wp-content/uploads/2026/06/excreet-pwa-icon.png
- Formula "Preparation Guide" artwork: /wp-content/uploads/2026/05/excreet-formula-bottle.png (Signature Formula page)
- Explainer video: /wp-content/uploads/2026/04/Excreet_SaaS_Explainer_Video_16x9.mp4 (Explore page)

Not used: healer-bg-12.jpg (crosswalk crowd) and member-stories-library-clear-20261111.jpg (library). Both look like stock photography, and their source isn't stated.

## Member app concept (proposals/excreet/draft/app/)

Excreet's member app is a web app on excreet.com (manifest at /manifest.json: name "Excreet", start_url "/?pwa=1", display "standalone"). It sits behind a WordPress login, so nothing inside it was seen. The concept builds only on the features Excreet publishes: Daily Body Check, Vitality Score and pattern reading, Ministry of Healing sessions (10 or 20 a month), Doctor Visit Summary, SMS reminders, referrals and the Formula. Everything else is marked "Proposed". Every name and number is sample data, and the app never interprets a reading or gives health advice.
