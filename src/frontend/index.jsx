// ShipCheck frontend — UI Kit 2 (@forge/react).
// Renders inside a Jira issue panel (single epic) or a Jira project page
// (all epics with their scores). All data comes from the Forge resolvers,
// so this file contains no hardcoded demo data.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Heading,
  Link,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Stack,
  Strong,
  Text,
  Textfield,
  useProductContext,
} from '@forge/react';
import { invoke } from '@forge/bridge';

function scoreTone(score) {
  if (score === null || score === undefined) return 'default';
  if (score >= 80) return 'success';
  if (score >= 50) return 'inprogress';
  return 'removed';
}

function checkTone(status) {
  if (status === 'pass') return 'success';
  if (status === 'fail') return 'removed';
  return 'default';
}

function CheckRow({ check }) {
  return (
    <Box>
      <Stack space="space.050">
        <Text>
          <Lozenge appearance={checkTone(check.status)}>{check.status.toUpperCase()}</Lozenge>{' '}
          {check.label}
        </Text>
        <Text>{check.detail}</Text>
      </Stack>
    </Box>
  );
}

function EpicPanel({ epicKey, onCreated }) {
  const [data, setData] = useState(null);
  // Load errors replace the panel (nothing to show without the score);
  // create errors are shown INLINE so a failed button click never wipes
  // the panel — and the space key the user typed stays put.
  const [loadError, setLoadError] = useState(null);
  const [createError, setCreateError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [createdPage, setCreatedPage] = useState(null);
  // Default target space is the space of a Confluence page already linked
  // to this epic (the Confluence space key often differs from the Jira
  // project key, e.g. MOBL project -> MD space). Empty when nothing is
  // linked yet — the user types the key; never default to the project key.
  const [spaceKey, setSpaceKey] = useState('');

  useEffect(() => {
    invoke('getShipScore', { epicKey })
      .then((result) => {
        setData(result);
        if (result.linkedConfluenceSpace) {
          setSpaceKey(result.linkedConfluenceSpace);
        }
      })
      .catch((err) => setLoadError(String(err.message || err)));
  }, [epicKey]);

  async function handleCreateNotes() {
    const key = spaceKey.trim();
    if (!key) {
      setCreateError('Type a Confluence space key first (e.g. MD).');
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const page = await invoke('createReleaseNotes', { epicKey, spaceKey: key });
      setCreatedPage(page);
      if (onCreated) onCreated(page);
      // Refresh the score so the checklist picks up the new page.
      const refreshed = await invoke('getShipScore', { epicKey });
      setData(refreshed);
    } catch (err) {
      setCreateError(String(err.message || err));
    } finally {
      setCreating(false);
    }
  }

  if (loadError) {
    return (
      <SectionMessage appearance="error" title="ShipCheck could not load">
        <Text>{loadError}</Text>
      </SectionMessage>
    );
  }
  if (!data) {
    return <Text>Loading ship confidence…</Text>;
  }

  return (
    <Stack space="space.150">
      <Heading as="h3">
        ShipCheck — {data.epicKey}: {data.summary}
      </Heading>
      <Text>
        Ship confidence: <Strong>{data.score}/100</Strong> ({data.status}){' '}
        <Lozenge appearance={scoreTone(data.score)}>{data.verdict || ''}</Lozenge>
      </Text>
      <ProgressBar value={data.score / 100} appearance={scoreTone(data.score)} />
      {data.nextSteps && data.nextSteps.length > 0 && (
        <Text>Next: {data.nextSteps.join(' · ')}</Text>
      )}
      {data.checks.map((check) => (
        <CheckRow key={check.key} check={check} />
      ))}
      <Textfield
        label="Confluence space key for release notes"
        value={spaceKey}
        onChange={(e) => setSpaceKey(e.target.value)}
      />
      <Text>
        The Confluence space key often differs from the Jira project key
        (e.g. MOBL project → MD space).
      </Text>
      <Button
        onClick={handleCreateNotes}
        isDisabled={creating || spaceKey.trim() === ''}
      >
        {creating ? 'Creating page…' : 'Create release notes in Confluence'}
      </Button>
      {createError && (
        <SectionMessage appearance="error" title="Could not create release notes">
          <Text>{createError}</Text>
        </SectionMessage>
      )}
      {createdPage && (
        <SectionMessage appearance="confirmation" title="Release notes created">
          <Text>{createdPage.title}</Text>
          {createdPage.url && createdPage.url.startsWith('http') ? (
            <Link href={createdPage.url}>{createdPage.url}</Link>
          ) : (
            <Text>{createdPage.url}</Text>
          )}
        </SectionMessage>
      )}
      {createdPage && createdPage.linked === false && (
        <SectionMessage appearance="warning" title="Page created but not linked back">
          <Text>
            The page exists, but ShipCheck could not link it to this epic
            {createdPage.linkError ? `: ${createdPage.linkError}` : '.'} The
            checklist will not count it until it is linked manually.
          </Text>
        </SectionMessage>
      )}
    </Stack>
  );
}

function ProjectPage({ projectKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    invoke('listEpicScores', { projectKey })
      .then(setData)
      .catch((err) => setError(String(err.message || err)));
  }, [projectKey]);

  if (error) {
    return (
      <SectionMessage appearance="error" title="ShipCheck could not load">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }
  if (!data) {
    return <Text>Loading epic scores…</Text>;
  }
  if (data.epics.length === 0) {
    return <Text>No epics in this project yet.</Text>;
  }

  return (
    <Stack space="space.150">
      <Heading as="h2">ShipCheck — Release confidence ({projectKey})</Heading>
      {data.epics.map((epic) => (
        <Box key={epic.epicKey}>
          <Stack space="space.050">
            <Text>
              <Strong>
                {epic.epicKey}: {epic.summary}
              </Strong>{' '}
              — {epic.score === null ? 'could not score' : `${epic.score}/100`}
            </Text>
            {epic.score !== null && (
              <ProgressBar value={epic.score / 100} appearance={scoreTone(epic.score)} />
            )}
            {epic.error && <Text>{epic.error}</Text>}
          </Stack>
        </Box>
      ))}
    </Stack>
  );
}

function App() {
  const context = useProductContext();
  const issueKey = context?.extension?.issue?.key;
  const projectKey =
    context?.extension?.project?.key ||
    context?.extension?.issue?.fields?.project?.key;

  if (issueKey) {
    return <EpicPanel epicKey={issueKey} />;
  }
  if (projectKey) {
    return <ProjectPage projectKey={projectKey} />;
  }
  return (
    <SectionMessage appearance="warning" title="ShipCheck">
      <Text>Open ShipCheck from a Jira epic or a Jira project page.</Text>
    </SectionMessage>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
