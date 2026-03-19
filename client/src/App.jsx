import { useState, useEffect, useRef } from 'react';
import PRList from './components/PRList.jsx';
import ReviewScreen from './components/ReviewScreen.jsx';
import { api } from './api.js';

function DocumentsPanel() {
  const [docs, setDocs] = useState([]);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef();

  useEffect(() => { load(); }, []);

  async function load() {
    try { setDocs((await api.listDocuments()).documents); } catch { /* chroma may not be running */ }
  }

  async function handleUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      await api.uploadDocument(file);
      await load();
    } catch (err) {
      alert(err.message);
    } finally {
      setUploading(false);
      fileRef.current.value = '';
    }
  }

  async function handleDelete(name) {
    if (!confirm(`刪除 "${name}"？`)) return;
    await api.deleteDocument(name);
    await load();
  }

  const s = {
    panel: { background: '#0a0f1e', borderBottom: '1px solid #1f2937', padding: '10px 24px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
    label: { fontSize: 11, color: '#6b7280', whiteSpace: 'nowrap' },
    btn: { fontSize: 11, padding: '4px 10px', background: '#1f2937', border: '1px solid #374151', borderRadius: 4, color: '#9ca3af', cursor: 'pointer' },
    tag: { fontSize: 11, padding: '3px 8px', background: '#111827', border: '1px solid #1f2937', borderRadius: 4, color: '#60a5fa', display: 'flex', alignItems: 'center', gap: 6 },
    del: { cursor: 'pointer', color: '#4b5563', fontSize: 12, lineHeight: 1 },
  };

  return (
    <div style={s.panel}>
      <span style={s.label}>📚 Coding Standards</span>
      <button style={s.btn} onClick={() => fileRef.current.click()} disabled={uploading}>
        {uploading ? '上傳中…' : '+ 上傳 .md'}
      </button>
      <input ref={fileRef} type="file" accept=".md,text/markdown" style={{ display: 'none' }} onChange={handleUpload} />
      {docs.map(name => (
        <span key={name} style={s.tag}>
          {name}
          <span style={s.del} onClick={() => handleDelete(name)}>✕</span>
        </span>
      ))}
      {docs.length === 0 && <span style={{ ...s.label, fontStyle: 'italic' }}>尚未上傳規範文件</span>}
    </div>
  );
}

export default function App() {
  const [selectedPR, setSelectedPR] = useState(null);

  return (
    <div style={{
      minHeight: '100vh',
      background: '#030712',
      color: '#f9fafb',
      fontFamily: "'JetBrains Mono','Fira Code','Cascadia Code',monospace",
    }}>
      {/* Topbar */}
      <div style={{
        background: '#0a0f1e',
        borderBottom: '1px solid #1f2937',
        padding: '12px 24px',
        display: 'flex', alignItems: 'center', gap: 10,
      }}>
        <span style={{ fontSize: 18 }}>🤖</span>
        <span style={{ fontSize: 14, fontWeight: 800, color: '#f9fafb', letterSpacing: '-0.3px' }}>
          Bitbucket AI PR Reviewer
        </span>
        {selectedPR && (
          <>
            <span style={{ color: '#374151' }}>›</span>
            <span style={{ fontSize: 12, color: '#6b7280', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {selectedPR.title}
            </span>
          </>
        )}
      </div>

      <DocumentsPanel />

      {!selectedPR
        ? <PRList onSelect={setSelectedPR} />
        : <ReviewScreen pr={selectedPR} onBack={() => setSelectedPR(null)} />
      }
    </div>
  );
}
