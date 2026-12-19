# ShipCheck — Release Confidence for Jira

A Forge app that answers one question for software teams:
**"Is this epic actually ready to ship?"**

Built for **Codegeist 2026** (Atlassian + Devpost), category **Apps for
Software Teams**.

ShipCheck reads the live context around a Jira epic — child issues,
blockers, linked Confluence pages, linked Bitbucket pull requests — and
turns it into a single **Ship Confidence score (0–100)** plus a checklist
of exactly what is still missing. One click creates the missing Confluence
release-notes page from the epic's finished work and links it back to the
epic.

## Judge path

- **1 minute:** watch the live demo video — https://youtu.be/sYbW83C58Nw
  (recorded in a real Jira site, not slides).
- **5 minutes:** read the gallery below, then `src/scoring.js` — the whole
  scoring engine is one pure, unit-tested module.
- **15 minutes:** install via the Developer Console sharing link from the
  submission, open any epic, and click "Create release notes in
  Confluence". Or run the tests yourself:

```bash
npm test
```

## Gallery

![ShipCheck panel on a Jira epic: score, verdict and per-check checklist](docs/gallery/panel.png)

*Issue panel: Ship Confidence score with the pass/fail checklist behind it.*

![ShipCheck project page listing every epic with its score](docs/gallery/project-page.png)

*Project page: every epic in the project, scored the same way.*

![Release notes page created in Confluence from the epic](docs/gallery/release-notes.jpg)

*One click creates the Confluence release-notes page and links it back.*

## Features

- **Jira issue panel** on epics: score, READY / ALMOST / NOT READY verdict,
  next steps, per-check pass/fail list, and a
  "Create release notes" button.
- **Jira project page**: every epic in the project with its score.
- **Live scoring** (no hardcoded demo data):
  - % of child issues Done (weight 40)
  - Open blockers (weight 25)
  - Linked Confluence spec / release-notes page exists (weight 20)
  - Linked Bitbucket PRs all merged (weight 15)
- **Real write action**: creates a Confluence release-notes page from the
  epic's completed issues (Confluence REST API v2) and links it back to
  the epic as a Jira remote link.

## Tech

- Atlassian Forge, UI Kit 2 (React-style JSX), runtime `nodejs24.x`
- Jira REST API + Confluence REST API v2 (via `api.asApp()`)
- No paid service, no external API key, no Forge LLM, no data stored
  outside Atlassian — see [PRIVACY.md](PRIVACY.md)

## Install

For judges and testers: use the installation link from the Developer
Console (Distribution → Sharing) for the production environment. The app
is distributed via installation link, not via the Atlassian Marketplace.

## Develop

```bash
# Inside this folder — the Forge CLI needs these env vars every time:
export FORGE_DISABLE_ANALYTICS=1
./node_modules/.bin/forge lint
./node_modules/.bin/forge deploy -e development
./node_modules/.bin/forge deploy -e production
```

Requires a free Atlassian account and `forge login`. A demo site can be
provisioned with `forge install --demo-site`.

## Project layout

```
├── manifest.yml            # app definition, modules, permissions, scopes
├── package.json            # @forge/ui, @forge/api, @forge/resolver
├── PRIVACY.md              # privacy policy
└── src/
    ├── index.js            # backend entry: resolver registration
    ├── resolvers/
    │   └── index.js        # score computation + Confluence page creation
    └── frontend/
        └── index.jsx       # UI Kit issue panel + project page
```

## Status

- Production: **v2.0.0** (deployed 29 Nov 2026, Runs on Atlassian eligible)
- Development: v4.0.0 (verified end-to-end on a seeded demo site:
  panel renders, scores match live data, release-notes creation +
  auto-link-back work from the browser)

## License

All rights reserved — BitMandiri ([zfamsz](https://github.com/zfamsz)).
