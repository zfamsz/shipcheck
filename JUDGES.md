# ShipCheck — judge guide

**Question it answers:** "Is this epic actually ready to ship?"

## Fastest proof (1 minute)

Live demo video, recorded in a real Jira site: https://youtu.be/sYbW83C58Nw

## How the score works (5 minutes)

`src/scoring.js` is the whole engine, pure and unit-tested (`npm test`):

| Check | Weight |
| --- | --- |
| Child issues Done (proportional credit) | 40 |
| No open blockers (inward "is blocked by" links only) | 25 |
| Linked Confluence spec / release-notes page | 20 |
| Linked Bitbucket pull requests | 15 |

A check with no data is skipped and its weight redistributed, so teams are
not punished for tools they do not use. The panel shows the score, a
READY / ALMOST / NOT READY verdict, the next steps, and the full checklist.

## Try it (15 minutes)

Install via the Developer Console sharing link in the submission, open an
epic, then click "Create release notes in Confluence" — ShipCheck creates
the page from completed child issues (Confluence REST API v2) and links it
back to the epic, so the checklist refreshes.

## Honest limits

- Bitbucket merge state is not read through an API; linked PRs count as
  present and the detail says so.
- Scores are only as good as the Jira data behind them.
- No data is stored outside Atlassian; see PRIVACY.md.
