export const SEV = {
  CRITICAL: { color: '#ff6b6b', bg: '#2a0a0a', icon: '🔴' },
  HIGH:     { color: '#ff9f43', bg: '#2a1500', icon: '🟠' },
  MEDIUM:   { color: '#ffd32a', bg: '#2a2000', icon: '🟡' },
  LOW:      { color: '#1dd1a1', bg: '#002a1a', icon: '🟢' },
};

export const VERDICT_CFG = {
  APPROVE:         { color: '#1dd1a1', bg: '#002a1a', icon: '✅', label: 'Approve',         bbStatus: 'APPROVED'   },
  REQUEST_CHANGES: { color: '#ff6b6b', bg: '#2a0a0a', icon: '❌', label: 'Request Changes', bbStatus: 'NEEDS_WORK' },
  COMMENT:         { color: '#ffd32a', bg: '#2a2000', icon: '💬', label: 'Comment Only',     bbStatus: null         },
};

export const CATS = {
  bugs:        { icon: '🐛', label: 'Bug / 邏輯' },
  style:       { icon: '✨', label: '程式碼風格' },
  security:    { icon: '🔒', label: '安全性' },
  performance: { icon: '⚡', label: '效能' },
};

export const s = {
  pill: (color) => ({
    display: 'inline-block', fontSize: 10, padding: '2px 8px',
    borderRadius: 99, border: `1px solid ${color}50`,
    color, background: color + '18', fontWeight: 600,
  }),
  card: (extra = {}) => ({
    background: '#111827', border: '1px solid #1f2937',
    borderRadius: 10, ...extra,
  }),
  btn: (active, color = '#6366f1') => ({
    padding: '8px 16px', borderRadius: 7, border: `1px solid ${active ? color : '#1f2937'}`,
    background: active ? color + '25' : '#111827',
    color: active ? color : '#6b7280',
    fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
    transition: 'all .15s',
  }),
};
