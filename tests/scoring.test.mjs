import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreEpic } from '../src/scoring.js';

const child = (done) => ({
  key: 'X-1',
  fields: {
    summary: 'child',
    status: { statusCategory: { key: done ? 'done' : 'indeterminate' } },
  },
});
const base = {
  issue: { key: 'MOBL-4', fields: { summary: 'Epic', status: { name: 'In Progress' } } },
  children: [],
  remoteLinks: [],
  blockingLinks: [],
};

test('all checks pass scores 100 READY', () => {
  const r = scoreEpic({
    ...base,
    children: [child(true), child(true)],
    remoteLinks: [
      { object: { url: 'https://x.atlassian.net/wiki/spaces/MD/pages/1', title: 'Spec' } },
      { object: { url: 'https://bitbucket.org/x/y/pull-requests/1' } },
    ],
  });
  assert.equal(r.score, 100);
  assert.equal(r.verdict, 'READY');
  assert.deepEqual(r.nextSteps, []);
  assert.equal(r.linkedConfluenceSpace, 'MD');
});

test('half children done, no Confluence, blocker open scores low', () => {
  const r = scoreEpic({
    ...base,
    children: [child(true), child(false)],
    blockingLinks: [{ inwardIssue: { key: 'MOBL-9' } }],
  });
  // active weights 40+25+20=85 (PR skipped), earned 20
  assert.equal(r.score, 24);
  assert.equal(r.verdict, 'NOT READY');
  assert.ok(r.nextSteps.length >= 2);
});

test('no children and no PRs redistributes skipped weight', () => {
  const r = scoreEpic({
    ...base,
    remoteLinks: [{ object: { url: 'https://x/wiki/spaces/MD/pages/2', title: 'Notes' } }],
  });
  assert.equal(r.score, 100);
  assert.equal(r.checks.find((c) => c.key === 'doneChildren').status, 'skipped');
});
