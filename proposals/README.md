# Client pages

Each client has one folder: `proposals/<client-slug>/`.

| File | What it is |
| --- | --- |
| `index.html` | The project dashboard. A thin shell; do not put content in it. |
| `project.json` | All dashboard content: timeline, client to-do items, documents, costs, FAQ. |
| `blueprint.html`, `presentation.html`, `agreement.html` | The proposal documents. |

The dashboard code is shared: `proposals/shared/dashboard.css` and `dashboard.js`.

## Add a dashboard for a new client

1. Copy `more-money-more-music/index.html` into the new client folder.
2. In that file, change `data-project` to `/proposals/<client-slug>/project.json`.
3. Copy `more-money-more-music/project.json` and edit it.

## Update a project

Edit `project.json` only, then change `updated`.

- Step `status`: `done`, `active`, `waiting` (waiting on the client) or `upcoming`.
- A client item is received: set `"done": true` on that item in `needs`.
- `"first": true` on an item puts it in the short list at the top of the page.
- Open items of `upcoming` steps do not show in the top list.
- An approval item can show two pictures: add `"compare": {"before": {"src": "/proposals/<client>/approvals/a.jpg", "label": "..."}, "after": {...}}` to the item.
- `href` values must start with `https://`, `mailto:` or `/`.

## Rules

- These pages are `noindex`, but anyone with the link can open them, and this repo is public.
  Do not put signed documents, pay links, passwords or private client data in `project.json`.
- Write only what the signed agreement supports. Do not promise results or dates that it does not.

## Standalone tools

`shut-in-barrel-tracker/index.html` is one self-contained page (data, styles and code in one file), not a dashboard.
It has no server code, and everything that a visitor types stays in their browser. Edit that file directly.
Keep the "Independent test version" notice, the source links and the `noindex` tag. Use public data only.
