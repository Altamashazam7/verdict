import React, { useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';
import {
  getBlockerBadgeLabel,
  getBlockerCount,
  getSourceBadge,
  DEMO_SCENARIOS,
  isDemoScenario,
} from './presentation-helpers';

const cardStyle = {
  border: '1px solid #dfe1e6',
  borderRadius: '6px',
  padding: '10px 12px',
  marginBottom: '8px',
  backgroundColor: '#ffffff',
};

const bannerColors = {
  success: '#00875a',
  warning: '#ff991f',
  danger: '#de350b',
  neutral: '#5e6c84',
};

function EvidenceCard({ card }) {
  const sourceBadge = getSourceBadge(card.source);

  return (
    <div
      style={{
        ...cardStyle,
        borderLeft: card.blocking
          ? '4px solid #de350b'
          : '4px solid #ff991f',
        padding: '8px 10px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <strong style={{ color: '#172b4d', fontSize: '14px', lineHeight: '20px' }}>
          {card.title}
        </strong>
        <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
          <span
            style={{
              borderRadius: '3px',
              padding: '2px 6px',
              color: sourceBadge.colors.color,
              backgroundColor: sourceBadge.colors.background,
              fontSize: '11px',
              fontWeight: 700,
              letterSpacing: '0.25px',
            }}
          >
            {sourceBadge.label}
          </span>
          <span
            style={{
              borderRadius: '3px',
              padding: '2px 6px',
              color: card.tone === 'danger' ? '#bf2600' : '#974f0c',
              backgroundColor:
                card.tone === 'danger' ? '#ffebe6' : '#fffae6',
              fontSize: '11px',
              fontWeight: 700,
            }}
          >
            {card.badgeLabel}
          </span>
        </div>
      </div>
      <div
        style={{
          marginTop: '4px',
          color: '#42526e',
          fontSize: '11px',
          fontWeight: 700,
        }}
      >
        {card.sourceId}
      </div>
      <div style={{ marginTop: '5px', color: '#172b4d', fontSize: '13px', lineHeight: '18px' }}>
        {card.description}
      </div>
    </div>
  );
}

function RemediationCard({ card }) {
  return (
    <div
      style={{
        ...cardStyle,
        display: 'flex',
        alignItems: 'flex-start',
        gap: '10px',
        padding: '9px 12px',
      }}
    >
      <span
        style={{
          width: '18px',
          height: '18px',
          border: '2px solid #0052cc',
          borderRadius: '3px',
          flexShrink: 0,
          marginTop: '1px',
        }}
      />
      <div>
        <strong style={{ color: '#172b4d', fontSize: '14px' }}>{card.title}</strong>
        <div style={{ marginTop: '3px', color: '#42526e', fontSize: '13px', lineHeight: '18px' }}>
          {card.description}
        </div>
      </div>
    </div>
  );
}

function App() {
  const [presentation, setPresentation] = useState(null);
  const [error, setError] = useState(null);
  const [selectedScenario, setSelectedScenario] = useState('');
  const [loadingScenario, setLoadingScenario] = useState(false);

  const evaluateScenario = (issueKey, keepCurrentSelection = false) => {
    if (!isDemoScenario(issueKey)) {
      setError('Choose a configured demo scenario.');
      return;
    }

    setLoadingScenario(true);
    setError(null);
    invoke('evaluateVerdict', { issueKey })
      .then((model) => {
        setPresentation(model);
        if (!keepCurrentSelection) {
          setSelectedScenario(issueKey);
        }
      })
      .catch((invokeError) => {
        setError(
          invokeError instanceof Error
            ? invokeError.message
            : 'Unable to evaluate the demo verdict.',
        );
      })
      .finally(() => {
        setLoadingScenario(false);
      });
  };

  useEffect(() => {
    let active = true;

    invoke('evaluateVerdict')
      .then((model) => {
        if (active) {
          setPresentation(model);
          if (isDemoScenario(model.statusBanner.issueKey)) {
            setSelectedScenario(model.statusBanner.issueKey);
          }
        }
      })
      .catch((invokeError) => {
        if (active) {
          setError(
            invokeError instanceof Error
              ? invokeError.message
              : 'Unable to evaluate the demo verdict.',
          );
        }
      });

    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return <div style={{ padding: '16px', color: '#de350b' }}>{error}</div>;
  }

  if (!presentation) {
    return <div style={{ padding: '16px', color: '#5e6c84' }}>Evaluating verdict...</div>;
  }

  const {
    statusBanner,
    evidenceCards,
    remediationCards,
    decisionTrace,
    whyThisVerdict,
    demoStory,
  } = presentation;
  const blockerCount = getBlockerCount(evidenceCards);

  return (
    <div
      style={{
        padding: '12px',
        backgroundColor: '#f4f5f7',
        minHeight: '100vh',
        fontFamily:
          '-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif',
        color: '#172b4d',
        fontSize: '14px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          marginBottom: '8px',
        }}
      >
        <label
          htmlFor="demo-scenario"
          style={{ fontSize: '12px', fontWeight: 700, color: '#42526e' }}
        >
          Demo scenario
        </label>
        <select
          id="demo-scenario"
          value={selectedScenario}
          disabled={loadingScenario}
          onChange={(event) => {
            const issueKey = event.target.value;
            setSelectedScenario(issueKey);
            evaluateScenario(issueKey, true);
          }}
          style={{
            minWidth: '112px',
            border: '1px solid #b3bac5',
            borderRadius: '3px',
            backgroundColor: '#ffffff',
            color: '#172b4d',
            padding: '5px 8px',
            fontSize: '13px',
          }}
        >
          {DEMO_SCENARIOS.map((issueKey) => (
            <option key={issueKey} value={issueKey}>
              {issueKey}
            </option>
          ))}
        </select>
      </div>

      <div
        style={{
          backgroundColor: bannerColors[statusBanner.tone],
          color: 'white',
          padding: '14px',
          borderRadius: '6px',
          marginBottom: '12px',
          boxShadow: '0 1px 2px rgba(9,30,66,0.18)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <div
            style={{
              fontSize: '12px',
              textTransform: 'uppercase',
              opacity: 0.9,
              letterSpacing: '0.5px',
            }}
          >
            Verdict · {statusBanner.issueKey}
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            {blockerCount > 0 && (
              <span
                style={{
                  borderRadius: '3px',
                  padding: '2px 7px',
                  backgroundColor: 'rgba(255,255,255,0.18)',
                  border: '1px solid rgba(255,255,255,0.55)',
                  fontSize: '11px',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                }}
              >
                {getBlockerBadgeLabel(blockerCount)}
              </span>
            )}
            <span
              style={{
                border: '1px solid rgba(255,255,255,0.75)',
                borderRadius: '3px',
                padding: '2px 7px',
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.5px',
                whiteSpace: 'nowrap',
              }}
            >
              {presentation.runtimeMode === 'live' ? 'LIVE MODE' : 'DEMO MODE'}
            </span>
          </div>
        </div>
        <div style={{ fontSize: '26px', fontWeight: 700, marginTop: '5px', lineHeight: '32px' }}>
          {statusBanner.status}
        </div>
        <div style={{ marginTop: '3px', fontSize: '13px', lineHeight: '18px' }}>
          {statusBanner.message}
        </div>
      </div>

      <div
        style={{
          ...cardStyle,
          borderLeft: '4px solid #42526e',
          marginBottom: '12px',
          padding: '9px 12px',
        }}
      >
        <strong style={{ color: '#172b4d' }}>Why this verdict?</strong>
        <div style={{ marginTop: '4px', color: '#42526e', fontSize: '13px', lineHeight: '18px' }}>
          {whyThisVerdict.summary}
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: '6px',
            marginTop: '8px',
          }}
        >
          {[
            ['Blockers', whyThisVerdict.blockerCount],
            ['Evidence', whyThisVerdict.evidenceCount],
            ['Sources', whyThisVerdict.sourceCount],
            ['Actions', whyThisVerdict.remediationCount],
          ].map(([label, count]) => (
            <div
              key={label}
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #dfe1e6',
                borderRadius: '4px',
                padding: '6px',
                textAlign: 'center',
              }}
            >
              <div
                style={{
                  color: '#172b4d',
                  fontSize: '16px',
                  fontWeight: 700,
                  lineHeight: '20px',
                }}
              >
                {count}
              </div>
              <div
                style={{
                  color: '#6b778c',
                  fontSize: '10px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                }}
              >
                {label}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div
        style={{
          ...cardStyle,
          marginBottom: '12px',
          padding: '10px 12px',
          borderLeft:
            demoStory.status === 'BLOCKED'
              ? '4px solid #de350b'
              : demoStory.status === 'NEEDS_REVIEW'
                ? '4px solid #ff991f'
                : '4px solid #00875a',
        }}
      >
        <strong style={{ color: '#172b4d' }}>{demoStory.heading}</strong>
        <div
          style={{
            marginTop: '4px',
            color: '#42526e',
            fontSize: '13px',
            lineHeight: '18px',
          }}
        >
          {demoStory.summary}
        </div>

        {demoStory.blockers.length > 0 && (
          <div style={{ marginTop: '8px' }}>
            <strong
              style={{
                color: '#172b4d',
                fontSize: '12px',
                textTransform: 'uppercase',
              }}
            >
              Blocked because
            </strong>
            <ol
              style={{
                margin: '4px 0 0',
                paddingLeft: '20px',
                color: '#42526e',
                fontSize: '13px',
                lineHeight: '18px',
              }}
            >
              {demoStory.blockers.map((blocker) => (
                <li key={`${demoStory.issueKey}-${blocker.title}`}>
                  <strong>{blocker.title}:</strong> {blocker.description}
                </li>
              ))}
            </ol>
          </div>
        )}

        {demoStory.recommendedActions.length > 0 && (
          <div style={{ marginTop: '8px' }}>
            <strong
              style={{
                color: '#172b4d',
                fontSize: '12px',
                textTransform: 'uppercase',
              }}
            >
              Recommended actions
            </strong>
            <ul
              style={{
                margin: '4px 0 0',
                paddingLeft: '20px',
                color: '#42526e',
                fontSize: '13px',
                lineHeight: '18px',
              }}
            >
              {demoStory.recommendedActions.map((action) => (
                <li key={`${demoStory.issueKey}-${action}`}>{action}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          margin: '10px 0 6px',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '14px', lineHeight: '20px' }}>Evidence</h3>
        <span style={{ color: '#6b778c', fontSize: '12px' }}>
          {evidenceCards.length} {evidenceCards.length === 1 ? 'item' : 'items'}
        </span>
      </div>
      {evidenceCards.length > 0
        ? evidenceCards.map((card) => (
            <EvidenceCard key={card.id} card={card} />
          ))
        : <div style={{ ...cardStyle, color: '#6b778c', fontSize: '13px' }}>No evidence found.</div>}

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          margin: '12px 0 6px',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '14px', lineHeight: '20px' }}>
          Remediation actions
        </h3>
        <span style={{ color: '#6b778c', fontSize: '12px' }}>
          {remediationCards.length} {remediationCards.length === 1 ? 'action' : 'actions'}
        </span>
      </div>
      {remediationCards.length > 0
        ? remediationCards.map((card) => (
            <RemediationCard key={card.id} card={card} />
          ))
        : <div style={{ ...cardStyle, color: '#6b778c', fontSize: '13px' }}>No remediation actions.</div>}

      <details style={{ marginTop: '12px' }}>
        <summary
          style={{
            cursor: 'pointer',
            fontWeight: 700,
            marginBottom: '6px',
            color: '#172b4d',
            fontSize: '14px',
          }}
        >
          Decision trace
        </summary>
        <div style={cardStyle}>
          <div>Status: {decisionTrace.status}</div>
          <div>
            Blocking evidence IDs:{' '}
            {decisionTrace.blockingEvidenceIds.length > 0
              ? decisionTrace.blockingEvidenceIds.join(', ')
              : 'None'}
          </div>
          <div>
            Evaluated rules: {decisionTrace.evaluatedRules.join(', ')}
          </div>
          <div>Generated: {decisionTrace.generatedAt}</div>
        </div>
      </details>
    </div>
  );
}

export default App;