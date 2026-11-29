import React from 'react';

function EvidenceCard({ title, source }) {
  return (
    <div
      style={{
        border: '1px solid #dfe1e6',
        borderRadius: '8px',
        padding: '12px',
        marginBottom: '12px',
        backgroundColor: '#ffffff',
      }}
    >
      <div
        style={{
          fontWeight: 600,
          color: '#172b4d',
        }}
      >
        {title}
      </div>

      <div
        style={{
          marginTop: '4px',
          color: '#5e6c84',
          fontSize: '14px',
        }}
      >
        Source: {source}
      </div>
    </div>
  );
}

function App() {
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
          backgroundColor: '#de350b',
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

        <div
          style={{
            fontSize: '28px',
            fontWeight: 700,
            marginTop: '4px',
          }}
        >
          BLOCKED
        </div>
      </div>

      <h3>Evidence</h3>

      <EvidenceCard
        title="ADR Conflict"
        source="Confluence"
      />

      <EvidenceCard
        title="Open P1 Incident"
        source="JSM"
      />

      <EvidenceCard
        title="Missing Security Approval"
        source="Jira"
      />
    </div>
  );
}

export default App;