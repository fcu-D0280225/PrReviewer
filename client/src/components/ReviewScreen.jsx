import { useState, useRef, useEffect } from 'react';
import { api } from '../api.js';
import { SEV, VERDICT_CFG, CATS, s } from '../constants.js';

export default function ReviewScreen({ pr, onBack }) {
  const { id: prId, repo, project, title } = pr;

  const [phase, setPhase]           = useState('idle');
  const [changedFiles, setChangedFiles] = useState([]);
  const [review, setReview]         = useState(null);
  const [errMsg, setErrMsg]         = useState('');
  const [activeTab, setActiveTab]   = useState('all');
  const [expanded, setExpanded]     = useState({});
  const [posting, setPosting]       = useState(false);
  const [postLog, setPostLog]       = useState([]);
  // judgeJobs: [{ taskId, status:'running'|'done'|'error', result:{judge,claudeReview,claudeError}, error, saved, startedAt }]
  const [judgeJobs, setJudgeJobs]   = useState([]);
  const [chatMsgs, setChatMsgs]     = useState([]);
  const [chatInput, setChatInput]   = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [fullReviewing, setFullReviewing] = useState(false);
  const [fullResult, setFullResult] = useState(null);
  const [fullError, setFullError]   = useState('');
  const chatEndRef = useRef(null);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [chatMsgs]);

  const fetchAndReview = async () => {
    setPhase('reviewing'); setErrMsg('');
    try {
      const data = await api.reviewPR(project, repo, prId, { title });
      setReview(data);
      if (data._changedFiles) setChangedFiles(data._changedFiles);
      setPhase('done');
    } catch (e) {
      setErrMsg(e.message || '未知錯誤');
      setPhase('error');
    }
  };

  const postToBitbucket = async () => {
    if (!review) return;
    setPosting(true);
    try {
      const result = await api.publishReview(project, repo, prId, { review, title });
      setPostLog(result.log || []);
    } catch (e) {
      setPostLog([{ msg: `❌ 發佈失敗: ${e.message}`, ok: false }]);
    } finally { setPosting(false); }
  };

  const pollJob = async (taskId) => {
    try {
      const data = await api.getJudgeTask(taskId);
      if (data.status === 'running') {
        setTimeout(() => pollJob(taskId), 2500);
      } else {
        setJudgeJobs(prev => prev.map(j =>
          j.taskId === taskId ? { ...j, status: data.status, result: data.result, error: data.error } : j
        ));
      }
    } catch (e) {
      setJudgeJobs(prev => prev.map(j =>
        j.taskId === taskId ? { ...j, status: 'error', error: e.message } : j
      ));
    }
  };

  const runJudge = async () => {
    if (!review) return;
    try {
      const { taskId } = await api.createJudgeTask({ project, repo, prId, review, title });
      const job = { taskId, status: 'running', result: null, error: null, saved: null, startedAt: Date.now() };
      setJudgeJobs(prev => [job, ...prev]);
      setTimeout(() => pollJob(taskId), 2500);
    } catch (e) {
      const job = { taskId: crypto.randomUUID(), status: 'error', result: null, error: e.message, saved: null, startedAt: Date.now() };
      setJudgeJobs(prev => [job, ...prev]);
    }
  };

  const saveJobFeedback = async (taskId, source) => {
    const job = judgeJobs.find(j => j.taskId === taskId);
    if (!job?.result?.judge) return;
    const reviewToStore = source === 'claude' ? job.result.claudeReview : review;
    setJudgeJobs(prev => prev.map(j => j.taskId === taskId ? { ...j, saving: true } : j));
    try {
      await api.saveFeedback(project, repo, prId, {
        reviewToStore,
        reviewSource: source,
        judge: job.result.judge,
        title,
      });
      setJudgeJobs(prev => prev.map(j => j.taskId === taskId ? { ...j, saved: source, saving: false } : j));
    } catch (e) {
      alert('儲存失敗：' + e.message);
      setJudgeJobs(prev => prev.map(j => j.taskId === taskId ? { ...j, saving: false } : j));
    }
  };

  const runFullReview = async () => {
    setFullReviewing(true); setFullResult(null); setFullError('');
    try {
      const result = await api.fullReview(project, repo, prId, { title });
      setFullResult(result);
    } catch (e) {
      setFullError(e.message || '完整審查失敗');
    } finally { setFullReviewing(false); }
  };

  const sendChat = async () => {
    if (!chatInput.trim() || chatLoading) return;
    const userMsg = { role: 'user', content: chatInput };
    const history = [...chatMsgs, userMsg];
    setChatMsgs(history); setChatInput(''); setChatLoading(true);
    try {
      const { reply } = await api.chat({ prTitle: title, review, messages: history });
      setChatMsgs([...history, { role: 'assistant', content: reply }]);
    } catch {
      setChatMsgs([...history, { role: 'assistant', content: '發生錯誤，請重試。' }]);
    } finally { setChatLoading(false); }
  };

  const allIssues = review
    ? Object.entries(review.categories).flatMap(([cat, v]) => (v.issues || []).map(i => ({ ...i, category: cat })))
    : [];
  const filtered = activeTab === 'all' ? allIssues : allIssues.filter(i => i.category === activeTab);
  const vc = VERDICT_CFG[review?.verdict] || VERDICT_CFG.COMMENT;

  return (
    <div style={{ maxWidth: 860, margin: '0 auto', padding: '24px 20px' }}>
      {/* Breadcrumb */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20, fontSize: 12 }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#6366f1', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12 }}>
          ← 返回列表
        </button>
        <span style={{ color: '#374151' }}>›</span>
        <span style={{ color: '#6b7280' }}>{project} / {repo} · #{prId}</span>
      </div>

      {/* PR Header */}
      <div style={{ ...s.card({ padding: '16px 20px', marginBottom: 20 }) }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: '#f9fafb' }}>{title}</div>
        <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <span style={s.pill('#6366f1')}>{project}</span>
          <span style={s.pill('#0ea5e9')}>{repo}</span>
          <span style={s.pill('#8b5cf6')}>#{prId}</span>
          {changedFiles.length > 0 && <span style={s.pill('#10b981')}>{changedFiles.length} 個檔案</span>}
        </div>
      </div>

      {/* 完整審查入口 */}
      <div style={{ ...s.card({ padding: '16px 20px', background: '#0d1f1a', borderColor: '#10b98140', marginBottom: 14 }), display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#e2e8f0' }}>🔍 完整審查</div>
          <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 2 }}>
            自動取得 Jira 需求 → 需求符合度 + 程式碼品質 → 發佈 comment + Approve / Request Changes
          </div>
        </div>
        <button onClick={runFullReview} disabled={fullReviewing}
          style={{
            padding: '10px 24px', borderRadius: 7, border: 'none', whiteSpace: 'nowrap',
            background: fullReviewing ? '#1f2937' : 'linear-gradient(135deg,#059669,#10b981)',
            color: fullReviewing ? '#6b7280' : '#fff',
            fontSize: 13, fontWeight: 700, cursor: fullReviewing ? 'not-allowed' : 'pointer',
          }}>
          {fullReviewing ? '⏳ 審查中...' : '🔍 開始完整審查'}
        </button>
      </div>

      {/* 完整審查結果 */}
      {fullError && (
        <div style={{ ...s.card({ padding: 14, borderColor: '#ff6b6b40', background: '#2a0a0a', marginBottom: 14 }) }}>
          <div style={{ fontSize: 12, color: '#fca5a5' }}>⚠️ {fullError}</div>
        </div>
      )}
      {fullResult && (
        <div style={{ ...s.card({ padding: '16px 20px', background: '#0d1f1a', borderColor: '#10b98140', marginBottom: 14 }) }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#10b981', marginBottom: 12 }}>🔍 完整審查結果</div>

          {/* Jira */}
          {fullResult.jiraIssueKey && (
            <div style={{ fontSize: 12, color: '#9ca3af', marginBottom: 10 }}>
              📋 Jira：<span style={{ color: '#60a5fa' }}>{fullResult.jiraIssueKey}</span>
              {fullResult.jiraSummary && <span style={{ color: '#d1d5db' }}> — {fullResult.jiraSummary}</span>}
            </div>
          )}

          {/* 分數卡 */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginBottom: 12 }}>
            {[
              { label: '需求符合', val: fullResult.requirementScore, verdict: fullResult.requirementVerdict },
              { label: '程式碼品質', val: fullResult.codeScore, verdict: fullResult.codeVerdict },
              { label: '綜合評分', val: fullResult.totalScore, verdict: fullResult.finalVerdict === 'APPROVED' ? 'PASS' : 'NEEDS_CHANGES', big: true },
            ].map(({ label, val, verdict, big }) => {
              const color = val == null ? '#6b7280' : val >= 7 ? '#34d399' : val >= 5 ? '#fbbf24' : '#f87171';
              return (
                <div key={label} style={{ ...s.card({ padding: '10px 14px', textAlign: 'center', background: '#111827', borderColor: big ? color + '60' : undefined }) }}>
                  <div style={{ fontSize: big ? 24 : 20, fontWeight: 800, color }}>{val != null ? val : '—'}</div>
                  <div style={{ fontSize: 10, color: '#6b7280', marginTop: 2 }}>{label}</div>
                  {verdict && <div style={{ fontSize: 9, color, marginTop: 2, fontWeight: 700 }}>{verdict}</div>}
                </div>
              );
            })}
          </div>

          {/* 未達成需求 */}
          {fullResult.missingRequirements?.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 11, color: '#fbbf24', fontWeight: 700, marginBottom: 4 }}>❌ 未達成需求</div>
              {fullResult.missingRequirements.map((m, i) => (
                <div key={i} style={{ fontSize: 11, color: '#fde68a', marginBottom: 2 }}>· {m}</div>
              ))}
            </div>
          )}

          {/* 最終 Verdict */}
          <div style={{
            padding: '10px 14px', borderRadius: 6, textAlign: 'center', fontWeight: 800, fontSize: 14,
            background: fullResult.finalVerdict === 'APPROVED' ? '#052e16' : '#2a0a0a',
            color: fullResult.finalVerdict === 'APPROVED' ? '#34d399' : '#f87171',
            border: `1px solid ${fullResult.finalVerdict === 'APPROVED' ? '#34d39940' : '#f8717140'}`,
            marginBottom: 10,
          }}>
            {fullResult.finalVerdict === 'APPROVED' ? '✅ APPROVED — 已自動打勾' : '❌ NEEDS_WORK — 已標記需修改'}
          </div>

          {/* Publish Log */}
          {fullResult.publishLog?.length > 0 && (
            <div style={{ padding: '8px 12px', background: '#080f1a', borderRadius: 6, fontSize: 11, lineHeight: 1.8 }}>
              {fullResult.publishLog.map((l, i) => (
                <div key={i} style={{ color: l.ok ? '#6ee7b7' : '#fca5a5' }}>{l.msg}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Phase: idle */}
      {phase === 'idle' && (
        <div style={{ textAlign: 'center', padding: '48px 0' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🤖</div>
          <p style={{ color: '#6b7280', fontSize: 13, marginBottom: 20 }}>
            點擊下方開始從 Bitbucket 抓取 diff 並進行 AI 分析
          </p>
          <button onClick={fetchAndReview} style={{
            padding: '12px 32px', borderRadius: 8, border: 'none',
            background: 'linear-gradient(135deg, #6366f1, #0ea5e9)',
            color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer',
          }}>
            🚀 開始 AI Review
          </button>
        </div>
      )}

      {/* Phase: fetching / reviewing */}
      {phase === 'reviewing' && (
        <div style={{ textAlign: 'center', padding: 60, color: '#6366f1', fontSize: 13 }}>
          <div style={{ fontSize: 36, marginBottom: 12 }}>🧠</div>
          AI 正在透過 MCP 抓取 diff 並分析程式碼，請稍候...
        </div>
      )}

      {/* Phase: error */}
      {phase === 'error' && (
        <div style={{ ...s.card({ padding: 20, borderColor: '#ff6b6b40', background: '#2a0a0a' }) }}>
          <div style={{ color: '#ff9999', fontSize: 13 }}>⚠️ {errMsg}</div>
          <button onClick={fetchAndReview} style={{ ...s.btn(true, '#ff6b6b'), marginTop: 12 }}>重試</button>
        </div>
      )}

      {/* Phase: done */}
      {phase === 'done' && review && (
        <>
          {/* Verdict banner */}
          <div style={{ ...s.card({ padding: '16px 20px', background: vc.bg, borderColor: vc.color + '50', marginBottom: 14 }), display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 17, fontWeight: 800, color: vc.color }}>{vc.icon} {vc.label}</div>
              <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 4 }}>{review.summary}</div>
            </div>
            <div style={{ fontSize: 32, fontWeight: 900, color: vc.color, textAlign: 'right' }}>
              {review.score}<span style={{ fontSize: 13, color: '#6b7280' }}>/10</span>
            </div>
          </div>

          {/* Stats */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8, marginBottom: 14 }}>
            {Object.entries(CATS).map(([k, v]) => {
              const n = review.categories[k]?.issues?.length || 0;
              return (
                <div key={k} style={{ ...s.card({ padding: '10px 14px', textAlign: 'center' }) }}>
                  <div style={{ fontSize: 18, fontWeight: 800, color: n > 0 ? '#f9fafb' : '#374151' }}>{n}</div>
                  <div style={{ fontSize: 10, color: '#6b7280', marginTop: 2 }}>{v.icon} {v.label}</div>
                </div>
              );
            })}
          </div>

          {/* Positives */}
          {review.positives?.length > 0 && (
            <div style={{ ...s.card({ padding: '12px 16px', background: '#002a1a', borderColor: '#1dd1a140', marginBottom: 14 }) }}>
              <div style={{ fontSize: 11, color: '#1dd1a1', fontWeight: 700, marginBottom: 6 }}>✅ 做得好的地方</div>
              {review.positives.map((p, i) => <div key={i} style={{ fontSize: 12, color: '#6ee7b7', marginBottom: 3 }}>· {p}</div>)}
            </div>
          )}

          {/* Inline comments preview */}
          {review.inlineComments?.length > 0 && (
            <div style={{ ...s.card({ padding: '12px 16px', background: '#0f172a', borderColor: '#0ea5e940', marginBottom: 14 }) }}>
              <div style={{ fontSize: 11, color: '#0ea5e9', fontWeight: 700, marginBottom: 8 }}>
                💬 將發佈 {review.inlineComments.length} 條 Inline Comments
              </div>
              {review.inlineComments.map((ic, i) => (
                <div key={i} style={{ fontSize: 11, color: '#7dd3fc', marginBottom: 4, paddingLeft: 8, borderLeft: '2px solid #0ea5e940' }}>
                  <span style={{ color: '#38bdf8' }}>{ic.file}:{ic.line}</span> — {ic.comment.slice(0, 80)}...
                </div>
              ))}
            </div>
          )}

          {/* Category tabs */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
            {[{ key: 'all', icon: '📋', label: '全部' }, ...Object.entries(CATS).map(([k, v]) => ({ key: k, ...v }))].map(t => {
              const n = t.key === 'all' ? allIssues.length : (review.categories[t.key]?.issues?.length || 0);
              return (
                <button key={t.key} onClick={() => setActiveTab(t.key)} style={s.btn(activeTab === t.key)}>
                  {t.icon} {t.label} {n > 0 && <span style={{ color: '#fbbf24' }}>({n})</span>}
                </button>
              );
            })}
          </div>

          {/* Issues */}
          <div style={{ marginBottom: 16 }}>
            {filtered.length === 0
              ? <div style={{ textAlign: 'center', color: '#374151', padding: '28px 0', fontSize: 12 }}>🎉 此分類無問題</div>
              : filtered.map((issue, i) => {
                const key = `${issue.category}-${i}`;
                const sev = SEV[issue.severity] || SEV.LOW;
                return (
                  <div key={key} style={{ ...s.card({ background: sev.bg, borderColor: sev.color + '40', marginBottom: 7, overflow: 'hidden' }) }}>
                    <div onClick={() => setExpanded(p => ({ ...p, [key]: !p[key] }))}
                      style={{ padding: '11px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span>{sev.icon}</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: sev.color }}>{issue.title}</div>
                        <div style={{ fontSize: 10, color: '#6b7280', marginTop: 2 }}>
                          {CATS[issue.category]?.icon} {CATS[issue.category]?.label}
                          {issue.file && ` · 📄 ${issue.file}`}
                          {issue.line && ` · L${issue.line}`}
                        </div>
                      </div>
                      <span style={{ color: '#374151', fontSize: 11 }}>{expanded[key] ? '▲' : '▼'}</span>
                    </div>
                    {expanded[key] && (
                      <div style={{ padding: '0 16px 14px', borderTop: `1px solid ${sev.color}20` }}>
                        <div style={{ fontSize: 12, color: '#d1d5db', marginTop: 10, lineHeight: 1.7 }}>{issue.description}</div>
                        {issue.codeSnippet && (
                          <pre style={{ marginTop: 10, padding: '10px 12px', background: '#0a0f1a', borderRadius: 6, fontSize: 11, color: '#e2e8f0', borderLeft: `3px solid ${sev.color}`, lineHeight: 1.6, overflowX: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
                            {issue.codeSnippet}
                          </pre>
                        )}
                        {issue.suggestion && (
                          <div style={{ marginTop: 10, padding: '10px 12px', background: '#0f172a', borderRadius: 6, fontSize: 11, color: '#7dd3fc', borderLeft: '3px solid #0ea5e9', lineHeight: 1.5 }}>
                            💡 {issue.suggestion}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            }
          </div>

          {/* Suggestions */}
          {review.suggestions?.length > 0 && (
            <div style={{ ...s.card({ padding: '12px 16px', marginBottom: 16 }) }}>
              <div style={{ fontSize: 11, color: '#fbbf24', fontWeight: 700, marginBottom: 6 }}>💡 整體建議</div>
              {review.suggestions.map((sg, i) => <div key={i} style={{ fontSize: 12, color: '#d1fae5', marginBottom: 3 }}>· {sg}</div>)}
            </div>
          )}

          {/* Post to Bitbucket */}
          <div style={{ ...s.card({ padding: '16px 20px', background: '#0f172a', borderColor: '#6366f140', marginBottom: 16 }) }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#e2e8f0', marginBottom: 8 }}>
              🚀 發佈到 Bitbucket
            </div>
            <div style={{ fontSize: 12, color: '#9ca3af', marginBottom: 14 }}>
              將會：發佈整體 comment、{review.inlineComments?.length || 0} 條 inline comment、更新 Review 狀態為「{vc.label}」
            </div>
            <button onClick={postToBitbucket} disabled={posting}
              style={{
                padding: '10px 24px', borderRadius: 7, border: 'none',
                background: posting ? '#1f2937' : 'linear-gradient(135deg,#6366f1,#0ea5e9)',
                color: posting ? '#6b7280' : '#fff',
                fontSize: 13, fontWeight: 700, cursor: posting ? 'not-allowed' : 'pointer',
              }}>
              {posting ? '⏳ 發佈中...' : '✅ 發佈 Review 到 Bitbucket'}
            </button>

            {postLog.length > 0 && (
              <div style={{ marginTop: 14, padding: '10px 14px', background: '#080f1a', borderRadius: 6, fontSize: 11, lineHeight: 1.8 }}>
                {postLog.map((l, i) => (
                  <div key={i} style={{ color: l.ok ? '#6ee7b7' : '#fca5a5' }}>{l.msg}</div>
                ))}
              </div>
            )}
          </div>

          {/* Judge Panel */}
          <div style={{ ...s.card({ padding: '16px 20px', background: '#0f1a2e', borderColor: '#a78bfa40', marginBottom: 16 }) }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#e2e8f0' }}>🧑‍⚖️ Claude 品質評審</div>
              <button onClick={runJudge}
                style={{
                  padding: '8px 18px', borderRadius: 7, border: 'none',
                  background: 'linear-gradient(135deg,#7c3aed,#a78bfa)',
                  color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                }}>
                + 新增評審
              </button>
            </div>
            <div style={{ fontSize: 12, color: '#9ca3af', marginBottom: judgeJobs.length ? 14 : 0 }}>
              每次點擊會以 subagent 背景執行，不影響其他進行中的評審
            </div>

            {judgeJobs.map((job) => {
              const timeStr = new Date(job.startedAt).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
              const judge = job.result?.judge;
              const cr = job.result?.claudeReview;
              const ce = job.result?.claudeError;

              return (
                <div key={job.taskId} style={{ ...s.card({ padding: '14px 16px', background: '#0a1020', borderColor: '#a78bfa30', marginTop: 12 }) }}>
                  {/* Job header */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <div style={{ fontSize: 10, color: '#6b7280' }}>#{job.taskId.slice(0, 8)} · {timeStr}</div>
                    {job.status === 'running' && (
                      <div style={{ fontSize: 11, color: '#a78bfa', fontStyle: 'italic' }}>⏳ 評審中...</div>
                    )}
                    {job.status === 'done' && (
                      <div style={{ fontSize: 11, color: '#34d399', fontWeight: 700 }}>✅ 完成</div>
                    )}
                    {job.status === 'error' && (
                      <div style={{ fontSize: 11, color: '#f87171' }}>❌ 失敗</div>
                    )}
                  </div>

                  {job.status === 'error' && (
                    <div style={{ fontSize: 12, color: '#f87171' }}>⚠️ {job.error}</div>
                  )}

                  {job.status === 'done' && judge && (
                    <>
                      {/* Score row */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8, marginBottom: 12 }}>
                        {[
                          { label: '整體', key: 'overallScore' },
                          { label: '分級準確', key: 'severityAccuracy' },
                          { label: '說明清晰', key: 'clarityScore' },
                          { label: '修改可行', key: 'actionabilityScore' },
                        ].map(({ label, key }) => (
                          <div key={key} style={{ ...s.card({ padding: '8px 12px', textAlign: 'center', background: '#111827' }) }}>
                            <div style={{ fontSize: 20, fontWeight: 800, color: judge[key] >= 7 ? '#34d399' : judge[key] >= 5 ? '#fbbf24' : '#f87171' }}>
                              {judge[key]}
                            </div>
                            <div style={{ fontSize: 10, color: '#6b7280', marginTop: 2 }}>{label}</div>
                          </div>
                        ))}
                      </div>

                      <div style={{ fontSize: 12, color: '#d1d5db', lineHeight: 1.7, marginBottom: 8 }}>{judge.feedback}</div>

                      {judge.highlights?.length > 0 && (
                        <div style={{ marginBottom: 6 }}>
                          <div style={{ fontSize: 11, color: '#34d399', fontWeight: 700, marginBottom: 3 }}>👍 優點</div>
                          {judge.highlights.map((h, i) => <div key={i} style={{ fontSize: 11, color: '#6ee7b7', marginBottom: 2 }}>· {h}</div>)}
                        </div>
                      )}
                      {judge.improvements?.length > 0 && (
                        <div style={{ marginBottom: 12 }}>
                          <div style={{ fontSize: 11, color: '#fbbf24', fontWeight: 700, marginBottom: 3 }}>📝 可改進</div>
                          {judge.improvements.map((imp, i) => <div key={i} style={{ fontSize: 11, color: '#fde68a', marginBottom: 2 }}>· {imp}</div>)}
                        </div>
                      )}

                      {/* 雙 Review 對比 */}
                      {cr && (
                        <div style={{ marginBottom: 12 }}>
                          <div style={{ fontSize: 11, color: '#a78bfa', fontWeight: 700, marginBottom: 8 }}>📊 兩份 Review 對比</div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                            <div style={{ ...s.card({ padding: '12px', background: '#0f172a', borderColor: '#0ea5e940' }) }}>
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#0ea5e9', marginBottom: 6 }}>🖥️ 地端 LLM</div>
                              <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 4 }}>評分：{review.score}/10 · {review.verdict}</div>
                              <div style={{ fontSize: 11, color: '#d1d5db', lineHeight: 1.6 }}>{review.summary}</div>
                            </div>
                            <div style={{ ...s.card({ padding: '12px', background: '#1a0f2e', borderColor: '#a78bfa40' }) }}>
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#a78bfa', marginBottom: 6 }}>✨ Claude</div>
                              <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 4 }}>評分：{cr.score}/10 · {cr.verdict}</div>
                              <div style={{ fontSize: 11, color: '#d1d5db', lineHeight: 1.6 }}>{cr.summary}</div>
                            </div>
                          </div>
                        </div>
                      )}
                      {ce && (
                        <div style={{ padding: '8px 12px', background: '#2a0a0a', borderRadius: 6, fontSize: 12, color: '#fca5a5', marginBottom: 12 }}>
                          ⚠️ Claude Review 失敗：{ce}
                        </div>
                      )}

                      {/* 採納按鈕 */}
                      {job.saved
                        ? <div style={{ fontSize: 12, color: '#34d399', fontWeight: 700 }}>
                            ✅ 已採納「{job.saved === 'claude' ? 'Claude' : '地端 LLM'}」並存入向量 DB
                          </div>
                        : (
                          <>
                            {judge.recommendation !== 'STORE' && !cr && (
                              <div style={{ padding: '8px 12px', background: '#1a0a0a', borderRadius: 6, fontSize: 12, color: '#fca5a5', marginBottom: 10 }}>
                                ⚠️ 品質評估不建議存入（overallScore {judge.overallScore}/10），仍可手動採納
                              </div>
                            )}
                            {judge.recommendation !== 'STORE' && cr && (
                              <div style={{ padding: '10px 12px', background: '#0f1a0a', border: '1px solid #22c55e40', borderRadius: 6, fontSize: 12, color: '#86efac', marginBottom: 10, lineHeight: 1.6 }}>
                                💡 地端 LLM review 品質不足（{judge.overallScore}/10），建議改採納 <strong style={{ color: '#a78bfa' }}>Claude 的 review</strong> 存入 RAG，作為高品質範例供未來審查參考
                              </div>
                            )}
                            {judge.recommendation === 'STORE' && cr && (
                              <div style={{ padding: '8px 12px', background: '#0a0f1a', border: '1px solid #6366f130', borderRadius: 6, fontSize: 11, color: '#818cf8', marginBottom: 10 }}>
                                ✨ 兩份 review 均可採納；若 Claude 評分（{cr.score}/10）較高，建議優先存入 Claude 版本
                              </div>
                            )}
                            <div style={{ display: 'flex', gap: 10 }}>
                              <button onClick={() => saveJobFeedback(job.taskId, 'local')} disabled={job.saving}
                                style={{
                                  flex: 1, padding: '9px 0', borderRadius: 7, border: 'none',
                                  background: job.saving ? '#1f2937' : 'linear-gradient(135deg,#0369a1,#0ea5e9)',
                                  color: job.saving ? '#6b7280' : '#fff',
                                  fontSize: 12, fontWeight: 700, cursor: job.saving ? 'not-allowed' : 'pointer',
                                }}>
                                💾 採納地端 LLM
                              </button>
                              {cr && (
                                <button onClick={() => saveJobFeedback(job.taskId, 'claude')} disabled={job.saving}
                                  style={{
                                    flex: 1, padding: '9px 0', borderRadius: 7, border: 'none',
                                    background: job.saving ? '#1f2937' : 'linear-gradient(135deg,#6d28d9,#a78bfa)',
                                    color: job.saving ? '#6b7280' : '#fff',
                                    fontSize: 12, fontWeight: 700, cursor: job.saving ? 'not-allowed' : 'pointer',
                                  }}>
                                  💾 採納 Claude
                                </button>
                              )}
                            </div>
                          </>
                        )
                      }
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* Chat */}
          <div style={s.card({ padding: '16px 20px' })}>
            <div style={{ fontSize: 11, color: '#6b7280', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }}>
              💬 追問 AI Reviewer
            </div>
            <div style={{ height: 180, overflowY: 'auto', padding: 12, background: '#080f1a', borderRadius: 8, marginBottom: 10, fontSize: 12 }}>
              {chatMsgs.length === 0 && (
                <div style={{ color: '#374151', textAlign: 'center', marginTop: 50, fontSize: 11 }}>
                  可以問關於這次 Review 的任何細節
                </div>
              )}
              {chatMsgs.map((m, i) => (
                <div key={i} style={{ marginBottom: 10, display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
                  <div style={{
                    maxWidth: '85%', padding: '8px 12px', borderRadius: 8,
                    background: m.role === 'user' ? '#1e1b4b' : '#111827',
                    border: `1px solid ${m.role === 'user' ? '#6366f140' : '#1f2937'}`,
                    color: '#e2e8f0', lineHeight: 1.5, whiteSpace: 'pre-wrap',
                  }}>{m.content}</div>
                </div>
              ))}
              {chatLoading && <div style={{ color: '#4b5563', fontSize: 11, fontStyle: 'italic' }}>思考中...</div>}
              <div ref={chatEndRef} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input value={chatInput} onChange={e => setChatInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && sendChat()}
                placeholder="例：security 問題怎麼修？給我範例程式碼"
                style={{
                  flex: 1, padding: '10px 12px', background: '#111827',
                  border: '1px solid #1f2937', borderRadius: 8,
                  color: '#f9fafb', fontSize: 12, outline: 'none', fontFamily: 'inherit',
                }}
              />
              <button onClick={sendChat} disabled={chatLoading || !chatInput.trim()}
                style={s.btn(!chatLoading && chatInput.trim())}>送出</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
