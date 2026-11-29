# Privacy Policy — ShipCheck

**Last updated: 29 November 2026**
**App:** ShipCheck — Release Confidence for Jira (Atlassian Forge app)
**Developer:** BitMandiri ([zfamsz](https://github.com/zfamsz))
**Support contact:** zfamsz.id@gmail.com

## What ShipCheck does

ShipCheck answers one question for software teams: *"Is this Jira epic
actually ready to ship?"* It reads the live context around a Jira epic —
child issues, blockers, linked Confluence pages and linked Bitbucket pull
requests — and turns it into a single Ship Confidence score (0–100) plus a
checklist of what is still missing. On request, it creates a Confluence
release-notes page from the epic's finished work and links that page back
to the epic.

## Data ShipCheck accesses

ShipCheck runs entirely inside Atlassian Cloud (Forge, "Runs on Atlassian")
and accesses only the data needed to compute the score, using these
Atlassian permission scopes:

- `read:jira-work` — read Jira issues: epic details, child issues and
  their status, issue links (blockers, "Blocks" / "is blocked by").
- `write:jira-work` — add the newly created Confluence release-notes page
  as a remote link on the epic, so the checklist counts it.
- `read:jira-user` — read basic Jira user information shown in the app.
- `read:space:confluence` — verify that a Confluence space exists before
  creating a page in it.
- `write:page:confluence` — create a Confluence release-notes page, only
  when the user clicks "Create release notes" in the Jira issue panel.

ShipCheck does **not** call the Bitbucket API directly. Bitbucket pull
requests are only read as remote links already attached to the Jira issue.

## Data ShipCheck stores

**ShipCheck stores nothing outside Atlassian.** There is no external
database, no external server, and no analytics. Scores are computed in
memory at request time and are not persisted by the app. The only data the
app writes is the Confluence release-notes page the user explicitly asked
for, and the remote link pointing at it on the Jira epic — both stay
inside the user's own Atlassian site.

## Data sharing

ShipCheck does **not** share, sell, or send any data to any third party.
No data leaves the user's Atlassian Cloud site. No cookies or trackers are
used.

## Data retention and deletion

Because ShipCheck stores nothing outside Atlassian, there is nothing to
retain or delete on our side. Uninstalling the app removes its access to
the site. Pages the app created in Confluence remain in the user's site
until the user deletes them, like any other Confluence page.

## Contact

Questions about this policy: **zfamsz.id@gmail.com**
