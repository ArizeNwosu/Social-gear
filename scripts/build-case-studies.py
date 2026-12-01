#!/usr/bin/env python3
"""Generate narrative case study pages from case-studies/stories.json.

Each story becomes case-studies/<slug>.html, sharing the site's head, navigation and footer (taken from
case-studies/inbox-pulse.html) so the pages always match the rest of the site. Also adds each page to sitemap.xml.

Claim policy (see docs/superpowers/specs/2026-11-13-work-atlas-case-studies-design.md): every statement must be
traceable to the project's own docs or code; outcomes carry one of four labels and never include invented metrics.

Run: python3 scripts/build-case-studies.py
"""
import json
import re
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = 'https://www.social-gear.com'
OUTCOME_LABELS = {'verified': 'Verified result', 'reported': 'Reported outcome', 'capability': 'Working capability', 'designed': 'Designed outcome'}
OUTCOME_NOTES = {
    'verified': 'Measured result with supporting evidence.',
    'reported': 'Result reported by the team; analytics not yet published.',
    'capability': 'Describes what the working system does today. No business metrics are claimed.',
    'designed': 'Describes the result the system is designed to enable. No business metrics are claimed.',
}

e = lambda s: escape(str(s), quote=True)
STAFF_RATE = 35  # dollars an hour, used to value estimated hours saved


def estimate_block(est):
    """Labeled estimate (not a measured result): hours saved and their staff-time value, with the assumption shown."""
    if not est:
        return '<p class="cs-note">This system is not built to save staff hours, so no time or cost estimate is given.</p>'
    if est.get('figure'):
        return (f'<div class="cs-estimate"><span class="cs-estimate-tag">Estimate</span>'
                f'<p class="cs-estimate-figure">{e(est["figure"])}</p><p class="cs-estimate-basis"><b>Assumes:</b> {e(est["basis"])}</p></div>'
                '<p class="cs-note">Estimates are illustrations built from the stated assumptions, not measured client results. Your numbers will depend on your volume and costs.</p>')
    hours = est['hours']
    rate = est.get('rate', STAFF_RATE)
    dollars = int(hours * rate / 10 + 0.5) * 10
    shown = f'{hours:g}'
    return (f'<div class="cs-estimate"><span class="cs-estimate-tag">Estimate</span>'
            f'<p class="cs-estimate-figure">About {shown} hours and ${dollars:,} {e(est["per"])} in staff time</p>'
            f'<p class="cs-estimate-basis"><b>Assumes:</b> {e(est["basis"])} {e(est.get("role", "Staff")).capitalize()} time valued at ${rate} an hour.</p></div>'
            '<p class="cs-note">Estimates are illustrations built from the stated assumptions, not measured client results. Your numbers will depend on your volume and costs.</p>')


def shell_parts():
    """Head (stylesheets, fonts), body opening + nav, footer + scripts, from the existing detail page."""
    t = (ROOT / 'case-studies' / 'inbox-pulse.html').read_text()
    head = t[:t.index('<!-- SEO:START -->')]
    after_seo = t[t.index('<!-- SEO:END -->') + len('<!-- SEO:END -->'):t.index('</head>')]
    nav = t[t.index('<body'):t.index('</header>') + len('</header>')]
    nav = re.sub(r' aria-current="page"', '', nav)
    nav = nav.replace('href="../case-studies.html"', 'href="../case-studies.html" aria-current="page"', 1)
    footer = t[t.index('<footer'):t.index('</footer>') + len('</footer>')]
    scripts = '<script src="../site.js"></script><script src="../assessment.js"></script><script src="../ui.js"></script>'
    return head, after_seo, nav, footer, scripts


def page(story, prev_story, next_story, parts):
    head, after_seo, nav, footer, scripts = parts
    slug, name = story['slug'], story['name']
    url = f'{SITE}/case-studies/{slug}.html'
    title = f'{name} case study · Social Gear AI'
    description = story['meta_description']
    head = re.sub(r'<title>.*?</title>', f'<title>{e(title)}</title>', head, flags=re.S)
    head = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{e(description)}">', head)
    ld = json.dumps({'@context': 'https://schema.org', '@type': 'Article', 'headline': f'{name}: {story["lede"]}', 'description': description, 'url': url,
                     'author': {'@type': 'Organization', 'name': 'Social Gear AI', 'url': SITE + '/'}, 'about': {'@type': 'SoftwareApplication', 'name': name, 'applicationCategory': story['system_type']}})
    seo = (f'<!-- SEO:START -->\n<link rel="canonical" href="{url}">\n<meta name="robots" content="index, follow, max-image-preview:large">\n'
           f'<meta property="og:type" content="article">\n<meta property="og:site_name" content="Social Gear AI">\n<meta property="og:title" content="{e(title)}">\n'
           f'<meta property="og:description" content="{e(description)}">\n<meta property="og:url" content="{url}">\n<meta name="twitter:card" content="summary">\n'
           f'<script type="application/ld+json">{ld}</script>\n<!-- SEO:END -->')
    kind = story['outcome_kind']
    facts = ''.join(f'<div><dt>{e(k)}</dt><dd>{v}</dd></div>' for k, v in [
        ('Built for', e(story['built_for'])), ('System', e(story['system_type'])),
        ('Status', f'<span class="cs-outcome-badge" data-kind="{kind}">{OUTCOME_LABELS[kind]}</span>')])
    problem = ''.join(f'<p>{e(p)}</p>' for p in story['problem'])
    sv = story['savings']
    savings = (f'<div class="cs-savings"><div><h3>Time saved</h3><p>{e(sv["time"])}</p></div><div><h3>Money saved</h3><p>{e(sv["money"])}</p></div></div>'
               + estimate_block(story.get('estimate')))
    steps = ''.join(f'<li><span><b>{e(s["title"])}</b>{e(s["text"])}</span></li>' for s in story['steps'])
    caps = ''.join(f'<li>{e(c)}</li>' for c in story['capabilities'])
    stack = ''.join(f'<div><h3>{e(label)}</h3><ul class="cs-chips">{"".join(f"<li>{e(x)}</li>" for x in items)}</ul></div>'
                    for label, items in [('AI', story.get('ai', [])), ('Connects to', story.get('integrations', [])), ('Built with', story.get('stack', []))] if items)
    evidence = ''.join(f'<li>{e(x)}</li>' for x in story.get('evidence', []))
    pager = (f'<nav class="shell cs-pager" aria-label="More case studies">'
             f'<a href="{prev_story["slug"]}.html"><small>← Previous</small><b>{e(prev_story["name"])}</b></a>'
             f'<a class="next" href="{next_story["slug"]}.html"><small>Next →</small><b>{e(next_story["name"])}</b></a></nav>')
    main = f'''<main id="main">
<div class="shell"><a class="cs-back" href="../case-studies.html">← All work</a></div>
<section class="shell cs-hero" aria-labelledby="cs-title"><div><p class="cs-kicker">{e(story["kicker"])}</p><h1 id="cs-title">{e(name)}</h1><p class="cs-lede">{e(story["lede"])}</p></div><dl class="cs-facts">{facts}</dl></section>
<section class="shell cs-section" aria-labelledby="cs-problem"><h2 id="cs-problem">The business problem</h2><div>{problem}</div></section>
<section class="shell cs-section" aria-labelledby="cs-saves"><h2 id="cs-saves">What it saves</h2><div>{savings}</div></section>
<section class="shell cs-section" aria-labelledby="cs-how"><h2 id="cs-how">How it works</h2><ol class="cs-steps">{steps}</ol></section>
<section class="shell cs-section" aria-labelledby="cs-does"><h2 id="cs-does">What it does</h2><ul class="cs-list">{caps}</ul></section>
<section class="shell cs-section" aria-labelledby="cs-under"><h2 id="cs-under">Under the hood</h2><div class="cs-stack">{stack}</div></section>
<section class="shell cs-section cs-outcome" aria-labelledby="cs-stands"><h2 id="cs-stands">Where it stands</h2><div><span class="cs-outcome-badge" data-kind="{kind}">{OUTCOME_LABELS[kind]}</span><p class="cs-outcome-text">{e(story["outcome_text"])}</p>{f'<ul class="cs-list">{evidence}</ul>' if evidence else ''}<p class="cs-note">{OUTCOME_NOTES[kind]}</p></div></section>
{pager}
</main>
<section class="shell final-cta"><p class="eyebrow">YOUR WORK, NEXT</p><h2>Have a workflow like this<br>that still runs by hand?</h2><a class="button" href="../audit.html">Get a free AI audit ↗</a></section>'''
    head = head.replace('</head>', '')
    return f'{head}{seo}{after_seo}<link rel="stylesheet" href="../case-study.css"></head>{nav}\n{main}\n{footer}{scripts}</body></html>\n'


def update_sitemap(slugs):
    path = ROOT / 'sitemap.xml'
    xml = path.read_text()
    for slug in slugs:
        url = f'{SITE}/case-studies/{slug}.html'
        if url not in xml:
            xml = xml.replace('</urlset>', f'  <url><loc>{url}</loc></url>\n</urlset>')
    path.write_text(xml)


def main():
    stories = json.loads((ROOT / 'case-studies' / 'stories.json').read_text())
    parts = shell_parts()
    for i, story in enumerate(stories):
        out = page(story, stories[i - 1], stories[(i + 1) % len(stories)], parts)
        (ROOT / 'case-studies' / f'{story["slug"]}.html').write_text(out)
    update_sitemap([s['slug'] for s in stories])
    print(f'Generated {len(stories)} case study pages.')


if __name__ == '__main__':
    main()
