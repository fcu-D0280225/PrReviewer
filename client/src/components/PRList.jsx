import { useState, useEffect, useCallback } from 'react';
import { api } from '../api.js';
import { s } from '../constants.js';

export default function PRList({ onSelect }) {
  const [prs, setPrs]         = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr]         = useState('');

  const load = useCallback(async () => {
    setLoading(true); setErr(''); setPrs(null);
    try {
      const list = await api.getPRs();
      setPrs(list);
    } catch (e) { setErr(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div style={{ maxWidth: 700, margin: '0 auto', padding: '32px 20px' }}>
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#f9fafb', letterSpacing: '-0.5px' }}>
          📋 待 Review 的 PR
        </h1>
        <p style={{ margin: '6px 0 0', color: '#6b7280', fontSize: 13 }}>
          從 Bitbucket inbox 抓取指派給您的 PR
        </p>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 14 }}>
        <button onClick={load} style={s.btn(false)} disabled={loading}>
          {loading ? '⏳ 載入中...' : '🔄 重新整理'}
        </button>
      </div>

      {err && (
        <div style={{ ...s.card(), padding: '14px 18px', borderColor: '#ff6b6b40', background: '#2a0a0a', color: '#ff9999', fontSize: 13 }}>
          ⚠️ {err}
        </div>
      )}

      {loading && !prs && (
        <div style={{ textAlign: 'center', padding: 60, color: '#4b5563', fontSize: 13 }}>
          正在連接 Bitbucket...
        </div>
      )}

      {prs && prs.length === 0 && (
        <div style={{ textAlign: 'center', padding: 60, color: '#4b5563', fontSize: 13 }}>
          🎉 目前沒有待 review 的 PR
        </div>
      )}

      {prs && prs.map((pr, i) => (
        <div key={pr.id || i}
          onClick={() => onSelect(pr)}
          style={{
            ...s.card({ marginBottom: 10, padding: '16px 20px', cursor: 'pointer' }),
            transition: 'border-color .15s, transform .1s',
          }}
          onMouseEnter={e => { e.currentTarget.style.borderColor = '#6366f1'; e.currentTarget.style.transform = 'translateY(-1px)'; }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = '#1f2937'; e.currentTarget.style.transform = 'none'; }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#f9fafb', marginBottom: 5 }}>
                {pr.title}
              </div>
              <div style={{ fontSize: 11, color: '#6b7280' }}>
                <span style={s.pill('#6366f1')}>{pr.project}</span>
                {' '}
                <span style={s.pill('#0ea5e9')}>{pr.repo}</span>
                {' '}
                <span style={{ color: '#4b5563' }}>· #{pr.id} · by {pr.author}</span>
              </div>
            </div>
            <span style={{ color: '#374151', fontSize: 16 }}>→</span>
          </div>
        </div>
      ))}
    </div>
  );
}
