export function getBlockerCount(cards) {
  return cards.filter((card) => card.blocking).length;
}

export function getWhyThisVerdict(status, blockerCount) {
  if (status === 'BLOCKED') {
    return blockerCount === 1
      ? '1 blocking item prevented approval under the Verdict rules.'
      : `${blockerCount} blocking items prevented approval under the Verdict rules.`;
  }

  if (status === 'NEEDS_REVIEW') {
    return 'Evidence exists, but no blocking rule was triggered, so human review is needed.';
  }

  return 'No evidence is blocking or requiring review; the demo rules return READY.';
}

export function getSourceBadge(source) {
  const normalizedSource = String(source).toUpperCase();
  const colors = {
    CONFLUENCE: { background: '#deebff', color: '#0747a6' },
    JIRA: { background: '#dfe1e6', color: '#172b4d' },
    JSM: { background: '#eae6ff', color: '#403294' },
    TEAMWORK_GRAPH: { background: '#dffaf0', color: '#006644' },
  };

  return {
    label: normalizedSource.replaceAll('_', ' '),
    colors: colors[normalizedSource] || {
      background: '#dfe1e6',
      color: '#42526e',
    },
  };
}

export function getBlockerBadgeLabel(blockerCount) {
  if (blockerCount === 0) {
    return '0 blockers';
  }
  return `${blockerCount} ${blockerCount === 1 ? 'blocker' : 'blockers'}`;
}

export const DEMO_SCENARIOS = [
  'KAN-4',
  'KAN-5',
  'KAN-6',
  'KAN-7',
];

export function isDemoScenario(issueKey) {
  return DEMO_SCENARIOS.includes(issueKey);
}
