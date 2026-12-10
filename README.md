# Cannabis Laws by State

An interactive, color-coded map of recreational and medical marijuana laws in all 50 U.S. states and Washington, DC.
Click any state for a plain-language summary of its laws, links to the official statutes, and a history of how legalization happened (or is happening) there.

> **Not legal advice.** Laws change often. Every state page shows the date it was last checked; always confirm with the official sources linked on the page.

## Features

- **Two map views:** a real geographic map, and an equal-size tile grid that makes small states easy to tap on phones.
- **Color-coded status:** Recreational + medical · Medical only · Limited medical (low-THC/CBD) · No medical program. A striped overlay marks states where small amounts are **decriminalized**. Click a legend item to filter the map.
- **State pages** with an at-a-glance summary, detailed rules (possession, home growing, where to buy, where you can use it, penalties, record clearing), and official law citations with links.
- **History tab** for each state, with a timeline and a "What's next" note.
- **Federal law page** covering rescheduling and the federal hemp changes.
- Searchable list of all states, mobile friendly, dark mode, keyboard accessible.
- No build step and no framework: plain HTML, CSS and JavaScript.

## Publish it with GitHub Pages

1. In this repository, go to **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
3. After a minute, the site will be live at `https://<your-username>.github.io/Legality-by-state/`.

The geographic map outline is loaded from the [us-atlas](https://github.com/topojson/us-atlas) package on cdn.jsdelivr.net. If that can't load, the site automatically shows the tile view instead.

## Run it on your computer

The site loads its data with `fetch`, so open it through a local web server rather than double-clicking `index.html`:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Updating the laws

All content lives in JSON files, one per state:

```
data/
  index.json          # generated summary used by the map (don't edit by hand)
  federal.json        # federal law page
  states/
    AL.json  AK.json  ...  DC.json  ...  WY.json
```

To update a state:

1. Edit `data/states/XX.json`. Update `lastVerified` to the date you checked the law (`YYYY-MM-DD`).
2. Run `node scripts/build-index.mjs` to validate all files and rebuild `data/index.json`.
3. Commit both files.

A GitHub Action runs the same validation on every push and pull request.

### State file fields

| Field | What it is |
|---|---|
| `status` | `recreational`, `medical`, `limited`, or `illegal` – sets the map color |
| `decriminalized` | `true` if small amounts are a fine rather than a crime (only for states where cannabis is not legal) |
| `headline` | One-line summary shown in tooltips and the list |
| `summary` | Two or three plain-language sentences at the top of the page |
| `glance` | Short answers for the at-a-glance boxes |
| `sections` | Detailed rules: `{ "title": "...", "items": ["...", "..."] }` |
| `laws` | Official citations: `{ "name", "citation", "url", "note"? }` |
| `agency` | The state agency that runs the program (optional) |
| `history` | Timeline entries: `{ "date": "YYYY[-MM[-DD]]", "title", "text"?, "type"? }` where `type` is `setback` or `pending` |
| `outlook` | "What's next" paragraph |

## National picture and THC page

- **Where the country stands** (home page): share of states and of the U.S. population by legal status, plus line charts of how that grew since 1996. Built from `data/national.json` (approximate 2024 Census population and the year each law was approved) and `data/index.json`.
- **THC & concentrates** (`#/thc`): plain-language definitions (concentrates, delta-9, THCA, delta-8, synthetics, total THC), the federal hemp changes, and a filterable table of every state's concentrate limits and hemp-THC rules. Each state page also has a "Concentrates & THC products" box. Data lives in the optional `thc` field of each state file: `{ "concentrates": "...", "hemp": { "status": "banned | licensed | regulated | unclear | none", "text": "..." } }`.

## Sources and accuracy

Content was compiled in December 2026 from state legislature websites, state regulatory agencies, and reporting on 2025–2026 legislative sessions and the November 2026 election. Some statute links point to a state's code search page because that state doesn't offer stable links to individual sections; the citation tells you exactly what to look up. Corrections are welcome as issues or pull requests.

Fact-check logs:

- [FACT-CHECK.md](FACT-CHECK.md): second pass, with corrections from new sources.
- [FACT-CHECK-3.md](FACT-CHECK-3.md): third pass. Each state was checked against two more independent sources, which are also listed on that state's page under "Independently cross-checked."

A **Federal updates** ribbon runs across the top of every page, and a collapsible **Federal rulings** panel (tap to open) sits on the home page and each state page. It tracks federal changes that are in effect, coming up, or still pending, such as the April 2026 move of state-licensed medical marijuana to Schedule III and the December 11, 2026 hemp THC limits.
