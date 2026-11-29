import React, { useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';

const cardStyle = {
  border: '1px solid #dfe1e6',
  borderRadius: '8px',
  padding: '12px',
  marginBottom: '12px',
  backgroundColor: '#ffffff',
};

const bannerColors = {
  success: '#00875a',
  warning: '#ffab00',
  danger: '#de350b',
  neutral: '#5e6c84',
};

function EvidenceCard({ card }) {
  return (
    <div style={cardStyle}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <strong style={{ color: '#172b4d' }}>{card.title}</strong>
        <span style={{ color: card.tone === 'danger' ? '#de350b' : '#ff991f' }}>
          {card.badgeLabel}
        </span>
      </div>
      <div style={{ marginTop: '4px', color: '#5e6c84', fontSize: '14px' }}>
        {card.source}: {card.sourceId}
      </div>
      <div style={{ marginTop: '8px', color: '#172b4d' }}>
        {card.description}
      </div>
    </div>
  );
}

function RemediationCard({ card }) {
  return (
    <div style={cardStyle}>
      <strong style={{ color: '#172b4d' }}>{card.title}</strong>
      <div style={{ marginTop: '8px', color: '#172b4d' }}>
        {card.description}
      </div>
    </div>
  );
}

function App() {
  const [presentation, setPresentation] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;

    invoke('evaluateVerdict')
      .then((model) => {
        if (active) {
          setPresentation(model);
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

  const { statusBanner, evidenceCards, remediationCards, decisionTrace } =
    presentation;

  return (
    <div
      style={{
        padding: '16px',
        backgroundColor: '#f4f5f7',
        minHeight: '100vh',
        fontFamily:
          '-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif',
      }}
    >
      <div
        style={{
          backgroundColor: bannerColors[statusBanner.tone],
          color: 'white',
          padding: '16px',
          borderRadius: '8px',
          marginBottom: '16px',
        }}
      >
        <div
          style={{
            fontSize: '12px',
            textTransform: 'uppercase',
            opacity: 0.9,
          }}
        >
          Verdict
        </div>
        <div style={{ fontSize: '28px', fontWeight: 700, marginTop: '4px' }}>
          {statusBanner.status}
        </div>
        <div style={{ marginTop: '8px' }}>{statusBanner.message}</div>
      </div>

      <h3>Evidence</h3>
      {evidenceCards.length > 0
        ? evidenceCards.map((card) => (
            <EvidenceCard key={card.id} card={card} />
          ))
        : <div style={cardStyle}>No evidence found.</div>}

      <h3>Remediation actions</h3>
      {remediationCards.length > 0
        ? remediationCards.map((card) => (
            <RemediationCard key={card.id} card={card} />
          ))
        : <div style={cardStyle}>No remediation actions.</div>}

      <h3>Decision trace</h3>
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
    </div>
  );
}

export default App;