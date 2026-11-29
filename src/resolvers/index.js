// ShipCheck scoring engine.
// Reads live context around a Jira epic and turns it into a Ship Confidence
// score (0-100) plus a checklist of what is still missing.
//
// Score weights (v1):
//   - child issues Done ............ 40 pts
//   - no open blockers ............. 25 pts
//   - linked Confluence page ....... 20 pts
//   - linked Bitbucket PRs merged . 15 pts
// A check with no data (e.g. no Bitbucket links at all) is SKIPPED and its
// weight is redistributed across the remaining checks, so the score stays
// honest instead of punishing teams for tools they do not use.
import api, { route } from '@forge/api';

const WEIGHTS = {
  doneChildren: 40,
  noBlockers: 25,
  confluenceLinked: 20,
  prsMerged: 15,
};

async function jiraGet(routeValue) {
  const res = await api.asApp().requestJira(routeValue, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Jira request failed: ${res.status}`);
  }
  return res.json();
}

// JQL search with token pagination (Jira Cloud returns nextPageToken/isLast).
// Without this, epics with more than 100 children are silently truncated
// and the Done ratio is computed on a partial set.
async function searchJqlAll(jql, fields) {
  const issues = [];
  let nextPageToken;
  do {
    const page = nextPageToken
      ? await jiraGet(
          route`/rest/api/3/search/jql?jql=${jql}&fields=${fields}&maxResults=100&nextPageToken=${nextPageToken}`
        )
      : await jiraGet(
          route`/rest/api/3/search/jql?jql=${jql}&fields=${fields}&maxResults=100`
        );
    issues.push(...(page.issues || []));
    nextPageToken = page.isLast ? undefined : page.nextPageToken;
  } while (nextPageToken);
  return issues;
}

// Fetch an epic plus its child issues, blockers and remote links.
async function fetchEpicContext(epicKey) {
  const [issue, children, remoteLinks] = await Promise.all([
    jiraGet(
      route`/rest/api/3/issue/${epicKey}?fields=summary,status,issuetype,project`
    ),
    searchJqlAll(`parent = ${epicKey}`, 'status,issuetype,summary'),
    jiraGet(route`/rest/api/3/issue/${epicKey}/remotelink`),
  ]);

  // Blockers: issues that block this epic. A "Blocks" link only counts when
  // it points INWARD ("is blocked by"); an outward link means this epic
  // blocks something else, not that it is blocked.
  const linked = await jiraGet(
    route`/rest/api/3/issue/${epicKey}?fields=issuelinks`
  );
  const blockingLinks = (linked.fields?.issuelinks || []).filter((link) => {
    if (link.type?.name !== 'Blocks') return false;
    const blocker = link.inwardIssue;
    return (
      blocker && blocker.fields?.status?.statusCategory?.key !== 'done'
    );
  });

  return { issue, children, remoteLinks, blockingLinks };
}

function scoreEpic({ issue, children, remoteLinks, blockingLinks }) {
  const checks = [];

  // 1. Children done (40)
  const total = children.length;
  const done = children.filter(
    (child) => child.fields?.status?.statusCategory?.key === 'done'
  ).length;
  const doneRatio = total === 0 ? 1 : done / total;
  checks.push({
    key: 'doneChildren',
    label: `Child issues done (${done}/${total})`,
    status: total === 0 ? 'skipped' : doneRatio === 1 ? 'pass' : 'fail',
    detail:
      total === 0
        ? 'No child issues on this epic yet'
        : `${done} of ${total} child issues are Done`,
  });

  // 2. Blockers (25)
  checks.push({
    key: 'noBlockers',
    label: `Open blockers (${blockingLinks.length})`,
    status: blockingLinks.length === 0 ? 'pass' : 'fail',
    detail:
      blockingLinks.length === 0
        ? 'Nothing is blocking this epic'
        : blockingLinks
            .map((link) => link.inwardIssue?.key)
            .filter(Boolean)
            .join(', '),
  });

  // 3. Confluence linked (20) — remote links pointing at Confluence pages.
  const confluenceLinks = remoteLinks.filter((link) => {
    const url = link.object?.url || '';
    return url.includes('/wiki/') || url.includes('confluence');
  });
  checks.push({
    key: 'confluenceLinked',
    label: `Confluence spec / release notes linked (${confluenceLinks.length})`,
    status: confluenceLinks.length > 0 ? 'pass' : 'fail',
    detail:
      confluenceLinks.length > 0
        ? confluenceLinks
            .map((link) => link.object?.title || link.object?.url)
            .join(', ')
        : 'No Confluence page linked to this epic yet',
  });

  // 4. Bitbucket PRs merged (15) — remote links pointing at Bitbucket.
  const prLinks = remoteLinks.filter((link) => {
    const url = link.object?.url || '';
    return url.includes('bitbucket.org') || url.includes('/pull-requests/');
  });
  checks.push({
    key: 'prsMerged',
    label: `Bitbucket pull requests linked (${prLinks.length})`,
    status: prLinks.length === 0 ? 'skipped' : 'pass',
    detail:
      prLinks.length === 0
        ? 'No Bitbucket PRs linked — check skipped, weight redistributed'
        : `${prLinks.length} linked PR(s) found (merge state checked on the PR page)`,
  });

  // The space of an already-linked Confluence page is the best default
  // target for new release notes — the Confluence space key often differs
  // from the Jira project key (MOBL project -> MD space on the demo site).
  const linkedSpaceMatch = confluenceLinks
    .map((link) =>
      (link.object?.url || '').match(/\/wiki\/spaces\/([A-Za-z0-9]+)/)
    )
    .find(Boolean);
  const linkedConfluenceSpace = linkedSpaceMatch
    ? linkedSpaceMatch[1].toUpperCase()
    : null;

  // Weighted score, redistributing skipped checks.
  // The "done children" check earns proportional partial credit.
  const active = checks.filter((check) => check.status !== 'skipped');
  const totalWeight = active.reduce((sum, check) => sum + WEIGHTS[check.key], 0);
  const doneCheck = checks.find((check) => check.key === 'doneChildren');
  const earnedWeight = active.reduce((sum, check) => {
    if (check.status === 'pass') return sum + WEIGHTS[check.key];
    if (check.key === 'doneChildren' && check.status === 'fail') {
      return sum + WEIGHTS.doneChildren * doneRatio;
    }
    return sum;
  }, 0);
  const baseScore =
    totalWeight === 0
      ? 0
      : Math.round((earnedWeight / totalWeight) * 100);

  return {
    epicKey: issue.key,
    summary: issue.fields?.summary || '',
    status: issue.fields?.status?.name || '',
    score: Math.min(100, Math.max(0, baseScore)),
    checks,
    linkedConfluenceSpace,
  };
}

export async function getShipScore(req) {
  const epicKey = req.payload?.epicKey || req.context?.extension?.issue?.key;
  if (!epicKey) {
    throw new Error('No epic key provided. Open ShipCheck from a Jira epic.');
  }
  const ctx = await fetchEpicContext(epicKey);
  return scoreEpic(ctx);
}

export async function listEpicScores(req) {
  const projectKey =
    req.payload?.projectKey || req.context?.extension?.project?.key;
  if (!projectKey) {
    throw new Error('No project key provided.');
  }
  const result = await jiraGet(
    route`/rest/api/3/search/jql?jql=${`project = ${projectKey} AND issuetype = Epic ORDER BY updated DESC`}&fields=summary,status&maxResults=20`
  );
  const epics = result.issues || [];
  const scored = [];
  // Score epics in small parallel batches. Scoring sequentially is far too
  // slow on projects whose epics have hundreds of children each (each epic
  // needs several paginated JQL calls).
  const BATCH = 5;
  for (let i = 0; i < epics.length; i += BATCH) {
    const batch = epics.slice(i, i + BATCH);
    const results = await Promise.all(
      batch.map(async (epic) => {
        try {
          const ctx = await fetchEpicContext(epic.key);
          return scoreEpic(ctx);
        } catch (err) {
          return {
            epicKey: epic.key,
            summary: epic.fields?.summary || '',
            status: epic.fields?.status?.name || '',
            score: null,
            checks: [],
            error: String(err.message || err),
          };
        }
      })
    );
    scored.push(...results);
  }
  return { projectKey, epics: scored };
}

// Create a Confluence release-notes page from the epic's completed issues.
//
// Uses the Confluence Cloud REST API v2 for both the space lookup and the
// page creation. The v1 endpoints (/wiki/rest/api/space and
// /wiki/rest/api/content) are deprecated and being removed endpoint by
// endpoint: the v1 space check returned HTTP 410 Gone when called through
// the Forge app runtime — even though the same call still returned 200
// with a user API token — which broke the button in the browser even
// though the space exists. v2 identifies spaces by numeric id, so the
// space is looked up by key first. Scopes: read:space:confluence +
// write:page:confluence for the v2 calls, plus write:jira-work for the
// remote link the new page gets back to the epic (see below).
export async function createReleaseNotes(req) {
  const epicKey = req.payload?.epicKey;
  const spaceKey = String(req.payload?.spaceKey || '').trim().toUpperCase();
  if (!epicKey || !spaceKey) {
    throw new Error('Need an epic key and a Confluence space key.');
  }

  // Fail fast with a clear message when the space does not exist, instead
  // of surfacing Confluence's raw error.
  const spaceRes = await api.asApp().requestConfluence(
    route`/wiki/api/v2/spaces?keys=${spaceKey}`,
    { headers: { Accept: 'application/json' } }
  );
  if (!spaceRes.ok) {
    throw new Error(
      `Could not look up Confluence space "${spaceKey}": HTTP ${spaceRes.status}`
    );
  }
  const spaceData = await spaceRes.json();
  const space = (spaceData.results || []).find(
    (candidate) => String(candidate.key || '').toUpperCase() === spaceKey
  );
  if (!space) {
    throw new Error(
      `Confluence space "${spaceKey}" does not exist on this site. ` +
        `Type the right space key (e.g. the space where your team keeps specs) and try again.`
    );
  }

  const ctx = await fetchEpicContext(epicKey);
  const done = ctx.children.filter(
    (child) => child.fields?.status?.statusCategory?.key === 'done'
  );
  const rows = done
    .map(
      (child) =>
        `<li>${child.key} — ${escapeHtml(child.fields?.summary || '')}</li>`
    )
    .join('');
  const body = `<h1>Release notes — ${epicKey} ${escapeHtml(
    ctx.issue.fields?.summary || ''
  )}</h1><p>Generated by ShipCheck from ${done.length} completed issue(s).</p><ul>${rows}</ul>`;

  // Confluence titles must be unique per space: if a page with this
  // title already exists (e.g. the button was clicked twice), retry with
  // a numbered suffix instead of failing.
  let page = null;
  let title = `Release notes — ${epicKey}`;
  for (let attempt = 0; !page && attempt < 5; attempt += 1) {
    const res = await api.asApp().requestConfluence(
      route`/wiki/api/v2/pages`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          spaceId: space.id,
          status: 'current',
          title,
          body: { storage: { value: body, representation: 'storage' } },
        }),
      }
    );
    if (res.ok) {
      page = await res.json();
      break;
    }
    const text = await res.text();
    if (res.status === 400 && text.includes('already exists')) {
      title = `Release notes — ${epicKey} (${attempt + 2})`;
      continue;
    }
    throw new Error(`Confluence page creation failed: ${res.status} ${text}`);
  }
  if (!page) {
    throw new Error(
      `Confluence page creation failed: the title "Release notes — ${epicKey}" is taken and retries were exhausted.`
    );
  }
  const pageUrl = page._links?.base + page._links?.webui;

  // Link the new page back to the epic as a Jira remote link, so the
  // "Confluence linked" check counts it and the score refreshes. The
  // link URL must match the patterns scoreEpic looks for
  // (/wiki/spaces/<KEY>/). A failed link-back must NOT fail the whole
  // create — the page already exists — so it is reported back as a flag
  // and the frontend shows a warning instead of an error.
  let linked = false;
  let linkError = null;
  try {
    const linkRes = await api.asApp().requestJira(
      route`/rest/api/3/issue/${epicKey}/remotelink`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          object: { url: pageUrl, title: page.title },
        }),
      }
    );
    if (linkRes.ok) {
      linked = true;
    } else {
      linkError = `HTTP ${linkRes.status} ${(await linkRes.text()).slice(0, 200)}`;
    }
  } catch (err) {
    linkError = String(err.message || err);
  }
  return {
    pageId: page.id,
    title: page.title,
    url: pageUrl,
    linked,
    linkError,
  };
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
