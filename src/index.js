import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { createRuntimeVerdictEngine } from './verdict-engine/runtime-verdict-engine-factory.ts';
import { createAssessmentPresentationModel } from './domain/presentation-model.ts';

const resolver = new Resolver();

export async function evaluateIssueVerdict(issueKey) {
  if (typeof issueKey !== 'string' || issueKey.trim().length === 0) {
    throw new Error('A Jira issue key is required.');
  }

  const runtime = createRuntimeVerdictEngine(process.env);
  const assessment = await runtime.engine.evaluate(issueKey);
  return {
    ...createAssessmentPresentationModel(assessment),
    runtimeMode: runtime.mode,
  };
}

resolver.define('fetchLabels', async (req) => {
  const key = req.context.extension.issue.key;

  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${key}?fields=labels`);

  const data = await res.json();

  const label = data.fields.labels;
  if (label == undefined) {
    console.warn(`${key}: Failed to find labels`);
    return [];
  }

  return label;
});

resolver.define('evaluateVerdict', async (req) => {
  const issueKey =
    req.payload && typeof req.payload.issueKey === 'string'
      ? req.payload.issueKey
      : req.context.extension.issue.key;
  return evaluateIssueVerdict(issueKey);
});

export const handler = resolver.getDefinitions();
