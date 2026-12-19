// Pure ShipCheck scoring engine (no Forge imports, unit-testable).
// Weights: children done 40, no blockers 25, Confluence linked 20, PRs 15.
// Skipped checks redistribute their weight across the remaining checks.

const WEIGHTS = {
  doneChildren: 40,
  noBlockers: 25,
  confluenceLinked: 20,
  prsMerged: 15,
};

export function scoreEpic({ issue, children, remoteLinks, blockingLinks }) {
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

  const score = Math.min(100, Math.max(0, baseScore));
  const verdict =
    score >= 80 ? 'READY' : score >= 50 ? 'ALMOST' : 'NOT READY';
  const nextSteps = checks
    .filter((check) => check.status === 'fail')
    .map((check) => check.detail);
  return {
    verdict,
    nextSteps,
    epicKey: issue.key,
    summary: issue.fields?.summary || '',
    status: issue.fields?.status?.name || '',
    score,
    checks,
    linkedConfluenceSpace,
  };
}

