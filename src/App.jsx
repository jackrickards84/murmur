import React from 'react';

// Phase 0 placeholder. Phase 1 replaces this with the dashboard ported from
// reference/murmur-dashboard.original.jsx, reading saved snapshot files only.
export const DISCLAIMER =
  'For research and informational purposes only. Not investment advice. Social signal measures attention, not direction.';

export default function App() {
  return (
    <main style={{ minHeight: '100vh', background: '#0D0D0D', color: '#DEDEDE', fontFamily: "'Lato', system-ui, sans-serif", padding: '48px clamp(16px,4vw,48px)' }}>
      <div style={{ fontWeight: 900, letterSpacing: '3px', fontSize: 22 }}>MURMUR</div>
      <p style={{ color: '#949494', maxWidth: '60ch', lineHeight: 1.6 }}>
        Market pulse for students and young professionals. The first snapshot has not been published yet.
      </p>
      <p style={{ color: '#6A6A6A', fontSize: 12, maxWidth: '80ch', borderTop: '1px solid #333', paddingTop: 12 }}>{DISCLAIMER}</p>
    </main>
  );
}
