import { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';

interface Bug {
  id: string;
  title: string;
  summary: string;
  severity: string;
  category: string;
  status: string;
  page_name: string;
  page_url: string;
  reported_by: string;
  screen_resolution: string;
  steps_to_reproduce: string;
  expected_behaviour: string;
  actual_behaviour: string;
  console_errors: string;
  screenshot_path: string;
  claude_analysis: string;
  created_at: string;
}

interface TestResult {
  id: string;
  session_id: string;
  test_id: number;
  title: string;
  category: string;
  severity: string;
  page_name: string;
  page_url: string;
  steps_to_reproduce: string;
  expected_behaviour: string;
  actual: string;
  screenshot_path?: string;
  created_at: string;
}

interface PageInfo {
  url: string;
  name: string;
  status: 'pending' | 'scanning' | 'done';
  bugCount: number;
}

interface SessionData {
  session: {
    id: string; site_url: string; status: string;
    total_tests: number; total_bugs: number; pass_rate: number;
    duration: number; pages_scanned?: number; created_at: string;
  };
  bugs: Bug[];
  test_results: TestResult[];
}

type ResultTab = 'failed' | 'passed';

export default function Sessions() {
  const { id } = useParams<{ id: string }>();
  const { token } = useAuth();
  const [data, setData] = useState<SessionData | null>(null);
  const [pages, setPages] = useState<PageInfo[]>([]);
  const [selectedPage, setSelectedPage] = useState<string | null>(null);
  const [resultTab, setResultTab] = useState<ResultTab>('failed');
  const [selectedBug, setSelectedBug] = useState<Bug | null>(null);
  const [selectedPass, setSelectedPass] = useState<TestResult | null>(null);
  const [passwordRequired, setPasswordRequired] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    fetchSession();

    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${wsProtocol}//${window.location.hostname}:3001`);
    wsRef.current = ws;

    ws.onerror = () => { console.warn('WebSocket connection error'); };
    ws.onclose = () => { console.warn('WebSocket closed'); };

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.sessionId !== id) return;

      if (msg.type === 'page_start') {
        setPages(prev => {
          const exists = prev.find(p => p.url === msg.pageUrl);
          if (exists) return prev.map(p => p.url === msg.pageUrl ? { ...p, status: 'scanning' } : p);
          return [...prev, { url: msg.pageUrl, name: msg.pageName, status: 'scanning', bugCount: 0 }];
        });
      }

      if (msg.type === 'page_done') {
        setPages(prev => prev.map(p =>
          p.url === msg.pageUrl ? { ...p, status: 'done', bugCount: msg.bugCount } : p
        ));
        fetchSession();
      }

      if (msg.type === 'bug_found') {
        setData(prev => prev ? { ...prev, bugs: [...prev.bugs, msg.bug] } : prev);
      }

      if (msg.type === 'session_complete') {
        fetchSession();
      }

      if (msg.type === 'password_required') {
        setPasswordRequired(true);
      }
    };

    return () => { ws.close(); };
  }, [id]);

  // Reconstruct pages from bug + passed results when loading a completed session
  useEffect(() => {
    if (data?.session.status === 'completed' && pages.length === 0) {
      const pageMap = new Map<string, { name: string; count: number }>();
      data.bugs.forEach(bug => {
        const p = pageMap.get(bug.page_url);
        if (p) p.count++;
        else pageMap.set(bug.page_url, { name: bug.page_name, count: 1 });
      });
      (data.test_results || []).forEach(r => {
        if (!pageMap.has(r.page_url)) {
          pageMap.set(r.page_url, { name: r.page_name, count: 0 });
        }
      });
      if (pageMap.size > 0) {
        setPages(Array.from(pageMap.entries()).map(([url, { name, count }]) => ({
          url, name, status: 'done' as const, bugCount: count,
        })));
      }
    }
  }, [data]);

  const fetchSession = async () => {
    const res = await fetch(`/api/sessions/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setData(await res.json());
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) return;
    setPasswordSubmitting(true);
    setPasswordError('');
    try {
      const res = await fetch(`/api/sessions/${id}/password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ password: passwordInput.trim() }),
      });
      if (res.ok) {
        setPasswordRequired(false);
        setPasswordInput('');
      } else {
        const err = await res.json();
        setPasswordError(err.error || 'Failed to submit password');
      }
    } catch {
      setPasswordError('Network error — please try again');
    } finally {
      setPasswordSubmitting(false);
    }
  };

  if (!data) return (
    <div className="page"><Navbar />
      <div className="page-content"><div className="loading-spinner">Loading session...</div></div>
    </div>
  );

  const { session, bugs, test_results = [] } = data;
  const isRunning = session.status === 'running';

  // Global sequential index map — stable across filtering/grouping
  const bugIndexMap = new Map(bugs.map((b, i) => [b.id, i + 1]));

  const filteredBugs = bugs.filter(bug => {
    if (selectedPage && bug.page_url !== selectedPage) return false;
    return true;
  });

  const filteredPassed = test_results.filter(r => {
    if (selectedPage && r.page_url !== selectedPage) return false;
    return true;
  });

  // Group bugs by page
  const bugsByPage: Record<string, { name: string; url: string; bugs: Bug[] }> = {};
  filteredBugs.forEach(bug => {
    if (!bugsByPage[bug.page_url]) bugsByPage[bug.page_url] = { name: bug.page_name, url: bug.page_url, bugs: [] };
    bugsByPage[bug.page_url].bugs.push(bug);
  });

  // Group passed by page
  const passedByPage: Record<string, { name: string; url: string; results: TestResult[] }> = {};
  filteredPassed.forEach(r => {
    if (!passedByPage[r.page_url]) passedByPage[r.page_url] = { name: r.page_name, url: r.page_url, results: [] };
    passedByPage[r.page_url].results.push(r);
  });

  const scanningCount = pages.filter(p => p.status === 'scanning').length;
  const doneCount = pages.filter(p => p.status === 'done').length;
  const totalPages = pages.length;

  return (
    <div className="page">
      <Navbar />
      <div className="page-content">
        <div className="session-header">
          <h2>Testing: {session.site_url}</h2>
          {isRunning && <span className="status-badge running">Scanning...</span>}
          {session.status === 'completed' && <span className="status-badge completed">Completed</span>}
        </div>

        <div className="session-layout">
          {/* Left Panel — Pages */}
          <div className="session-checklist">
            <h3>Pages Crawled</h3>

            {/* Crawl progress banner */}
            {isRunning && totalPages > 0 && (
              <div className="crawl-progress">
                {scanningCount > 0
                  ? `Scanning page ${doneCount + 1} of ${totalPages}...`
                  : `Discovered ${totalPages} pages`}
              </div>
            )}

            {/* All Pages filter */}
            <div
              className={`check-item filter-tag ${selectedPage === null ? 'filter-tag-active' : ''}`}
              onClick={() => setSelectedPage(null)}
            >
              <span className="check-icon done">✓</span>
              <span className="check-text"><strong>All Pages</strong></span>
              <span className="category-bug-count">{bugs.length}</span>
            </div>

            {/* Individual pages */}
            {pages.map(p => (
              <div
                key={p.url}
                className={`check-item filter-tag ${selectedPage === p.url ? 'filter-tag-active' : ''}`}
                onClick={() => setSelectedPage(selectedPage === p.url ? null : p.url)}
              >
                <span className={`check-icon ${p.status}`}>
                  {p.status === 'done' ? '✓' : ''}
                </span>
                <span className="check-text">
                  <strong>{p.name}</strong>
                  {p.status === 'scanning' && <span className="spinner-inline"></span>}
                </span>
                {p.bugCount > 0 && (
                  <span className="category-bug-count">{p.bugCount}</span>
                )}
              </div>
            ))}

            {/* Stats when complete */}
            {session.status === 'completed' && (
              <div className="session-stats-mini">
                <div><strong>{session.total_tests}</strong> tests run</div>
                <div><strong>{session.total_bugs}</strong> bugs found</div>
                <div><strong>{session.pass_rate}%</strong> pass rate</div>
                <div><strong>{(session.duration / 1000).toFixed(1)}s</strong> duration</div>
              </div>
            )}
          </div>

          {/* Right Panel — Analytics + Results */}
          <div className="session-bugs-panel">

            {/* Analytics Summary */}
            {session.status === 'completed' && (() => {
              const totalTests = session.total_tests;
              const totalBugs = session.total_bugs;
              const passed = totalTests - totalBugs;
              const passRate = session.pass_rate;
              const duration = (session.duration / 1000).toFixed(1);
              const sevCritical = bugs.filter(b => b.severity === 'Critical').length;
              const sevHigh = bugs.filter(b => b.severity === 'High').length;
              const sevMedium = bugs.filter(b => b.severity === 'Medium').length;
              const sevLow = bugs.filter(b => b.severity === 'Low').length;
              const categories: Record<string, number> = {};
              bugs.forEach(b => { categories[b.category] = (categories[b.category] || 0) + 1; });

              return (
                <div style={{ marginBottom: 20 }}>
                  {/* Stats Cards */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 16 }}>
                    <div
                      style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '14px 16px', textAlign: 'center', cursor: 'pointer', outline: resultTab === 'passed' ? '2px solid #16a34a' : 'none' }}
                      onClick={() => setResultTab('passed')}
                      title="Click to view passed test cases"
                    >
                      <div style={{ fontSize: 26, fontWeight: 700, color: '#16a34a' }}>{passed}</div>
                      <div style={{ fontSize: 12, color: '#15803d', fontWeight: 500, marginTop: 2 }}>Tests Passed</div>
                    </div>
                    <div
                      style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '14px 16px', textAlign: 'center', cursor: 'pointer', outline: resultTab === 'failed' ? '2px solid #dc2626' : 'none' }}
                      onClick={() => setResultTab('failed')}
                      title="Click to view failed test cases"
                    >
                      <div style={{ fontSize: 26, fontWeight: 700, color: '#dc2626' }}>{totalBugs}</div>
                      <div style={{ fontSize: 12, color: '#b91c1c', fontWeight: 500, marginTop: 2 }}>Bugs Found</div>
                    </div>
                    <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '14px 16px', textAlign: 'center' }}>
                      <div style={{ fontSize: 26, fontWeight: 700, color: '#2563eb' }}>{passRate}%</div>
                      <div style={{ fontSize: 12, color: '#1d4ed8', fontWeight: 500, marginTop: 2 }}>Pass Rate</div>
                    </div>
                    <div style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: 10, padding: '14px 16px', textAlign: 'center' }}>
                      <div style={{ fontSize: 26, fontWeight: 700, color: '#7c3aed' }}>{duration}s</div>
                      <div style={{ fontSize: 12, color: '#6d28d9', fontWeight: 500, marginTop: 2 }}>Duration</div>
                    </div>
                  </div>

                  {/* Pass/Fail Bar */}
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 500, color: '#64748b', marginBottom: 6 }}>
                      <span>Test Results</span>
                      <span>{passed} passed / {totalBugs} failed of {totalTests} total</span>
                    </div>
                    <div style={{ height: 10, background: '#f1f5f9', borderRadius: 5, overflow: 'hidden', display: 'flex' }}>
                      <div style={{ width: `${passRate}%`, background: '#22c55e', transition: 'width 0.5s' }}></div>
                      <div style={{ width: `${100 - passRate}%`, background: '#ef4444', transition: 'width 0.5s' }}></div>
                    </div>
                  </div>

                  {/* Severity + Category Breakdown */}
                  {totalBugs > 0 && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      {/* Severity Breakdown */}
                      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, padding: 14 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 10 }}>Bug Severity</div>
                        {[
                          { label: 'Critical', count: sevCritical, color: '#dc2626', bg: '#fef2f2' },
                          { label: 'High', count: sevHigh, color: '#ea580c', bg: '#fff7ed' },
                          { label: 'Medium', count: sevMedium, color: '#d97706', bg: '#fffbeb' },
                          { label: 'Low', count: sevLow, color: '#16a34a', bg: '#f0fdf4' },
                        ].filter(s => s.count > 0).map(s => (
                          <div key={s.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span style={{ width: 8, height: 8, borderRadius: '50%', background: s.color, display: 'inline-block' }}></span>
                              <span style={{ fontSize: 13, color: '#334155' }}>{s.label}</span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div style={{ width: 80, height: 6, background: '#f1f5f9', borderRadius: 3, overflow: 'hidden' }}>
                                <div style={{ width: `${(s.count / totalBugs) * 100}%`, height: '100%', background: s.color, borderRadius: 3 }}></div>
                              </div>
                              <span style={{ fontSize: 12, fontWeight: 600, color: s.color, minWidth: 16, textAlign: 'right' }}>{s.count}</span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Category Breakdown */}
                      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, padding: 14 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 10 }}>Bug Categories</div>
                        {Object.entries(categories).sort((a, b) => b[1] - a[1]).map(([cat, count]) => (
                          <div key={cat} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                            <span style={{ fontSize: 13, color: '#334155' }}>{cat}</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div style={{ width: 80, height: 6, background: '#f1f5f9', borderRadius: 3, overflow: 'hidden' }}>
                                <div style={{ width: `${(count / totalBugs) * 100}%`, height: '100%', background: '#6366f1', borderRadius: 3 }}></div>
                              </div>
                              <span style={{ fontSize: 12, fontWeight: 600, color: '#6366f1', minWidth: 16, textAlign: 'right' }}>{count}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* ── Tab Header ── */}
            <div className="bugs-panel-header">
              <h3>
                {selectedPage
                  ? (pages.find(p => p.url === selectedPage)?.name || 'Page') + ' — Test Results'
                  : 'Test Results'}
              </h3>
              <div className="filter-tabs">
                <button
                  className={`filter-tab ${resultTab === 'failed' ? 'active' : ''}`}
                  onClick={() => setResultTab('failed')}
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: resultTab === 'failed' ? '#fff' : '#ef4444', display: 'inline-block' }}></span>
                  Bugs ({filteredBugs.length})
                </button>
                <button
                  className={`filter-tab ${resultTab === 'passed' ? 'active' : ''}`}
                  onClick={() => setResultTab('passed')}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, background: resultTab === 'passed' ? '#16a34a' : undefined, borderColor: resultTab === 'passed' ? '#16a34a' : undefined, color: resultTab === 'passed' ? '#ffffff' : undefined }}
                >
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: resultTab === 'passed' ? '#fff' : '#22c55e', display: 'inline-block' }}></span>
                  Passed ({filteredPassed.length})
                </button>
              </div>
            </div>

            {/* ── Bugs Tab ── */}
            {resultTab === 'failed' && (
              filteredBugs.length === 0 ? (
                <div className="empty-bugs">
                  {isRunning
                    ? 'Scanning pages for bugs...'
                    : selectedPage
                      ? 'No bugs found on this page.'
                      : 'No bugs found — all tests passed!'}
                </div>
              ) : (
                <div className="page-groups">
                  {Object.entries(bugsByPage).map(([pageUrl, group], groupIdx) => (
                    <div key={pageUrl} className="page-bug-group">
                      <div className="page-bug-group-header">
                        <div className="page-group-info">
                          <span className="page-group-number">{groupIdx + 1}</span>
                          <div>
                            <span className="page-group-name">{group.name}</span>
                            <span className="page-group-url">{pageUrl}</span>
                          </div>
                        </div>
                        <span className="page-group-count" style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca' }}>
                          {group.bugs.length} bug{group.bugs.length !== 1 ? 's' : ''}
                        </span>
                      </div>
                      <BugTable bugs={group.bugs} onOpen={setSelectedBug} getIndex={(b) => bugIndexMap.get(b.id) ?? 0} />
                    </div>
                  ))}
                </div>
              )
            )}

            {/* ── Passed Tab ── */}
            {resultTab === 'passed' && (
              filteredPassed.length === 0 ? (
                <div className="empty-bugs">
                  {isRunning
                    ? 'Running tests — passed results will appear here...'
                    : test_results.length === 0
                      ? 'Passed test details are available for sessions run after this update.'
                      : 'No passed tests match the current page filter.'}
                </div>
              ) : (
                <div className="page-groups">
                  {Object.entries(passedByPage).map(([pageUrl, group], groupIdx) => (
                    <div key={pageUrl} className="page-bug-group">
                      <div className="page-bug-group-header">
                        <div className="page-group-info">
                          <span className="page-group-number" style={{ background: '#16a34a' }}>{groupIdx + 1}</span>
                          <div>
                            <span className="page-group-name">{group.name}</span>
                            <span className="page-group-url">{pageUrl}</span>
                          </div>
                        </div>
                        <span className="page-group-count" style={{ background: '#f0fdf4', color: '#16a34a', border: '1px solid #bbf7d0' }}>
                          {group.results.length} passed
                        </span>
                      </div>
                      <PassedTestTable results={group.results} onOpen={setSelectedPass} />
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        </div>
      </div>

      {/* Bug Detail Modal */}
      {selectedBug && (
        <div className="modal-overlay" onClick={() => setSelectedBug(null)}>
          <div className="modal bug-detail-modal" onClick={e => e.stopPropagation()}>
            <div className="bug-detail-header">
              <h2>{selectedBug.title}</h2>
              <button className="modal-close" onClick={() => setSelectedBug(null)}>×</button>
            </div>
            <div className="bug-detail-grid">
              <div className="bug-detail-row">
                <span className="detail-label">Severity</span>
                <span className={`severity-badge ${selectedBug.severity.toLowerCase()}`}>{selectedBug.severity}</span>
              </div>
              <div className="bug-detail-row">
                <span className="detail-label">Category</span>
                <span className="category-tag">{selectedBug.category}</span>
              </div>
              <div className="bug-detail-row">
                <span className="detail-label">Page</span>
                <span>{selectedBug.page_name}</span>
              </div>
              <div className="bug-detail-row">
                <span className="detail-label">Reported By</span>
                <span>{selectedBug.reported_by}</span>
              </div>
              <div className="bug-detail-row">
                <span className="detail-label">Screen Resolution</span>
                <span>{selectedBug.screen_resolution ? selectedBug.screen_resolution.replace('x', ' x ') : 'N/A'}</span>
              </div>
            </div>
            <div className="bug-detail-section">
              <h4>Page URL</h4>
              <p style={{ fontSize: 13, color: '#6b7280', wordBreak: 'break-all' }}>{selectedBug.page_url}</p>
            </div>
            <div className="bug-detail-section">
              <h4>Expected Behaviour</h4>
              <p>{selectedBug.expected_behaviour}</p>
            </div>
            <div className="bug-detail-section">
              <h4>Actual Behaviour</h4>
              <p>{selectedBug.actual_behaviour}</p>
            </div>
            <div className="bug-detail-section">
              <h4>Steps to Reproduce</h4>
              <pre className="detail-pre">{selectedBug.steps_to_reproduce}</pre>
            </div>
            {selectedBug.screenshot_path && (
              <div className="bug-detail-section">
                <h4>Screenshot</h4>
                <img
                  src={`//localhost:3001${selectedBug.screenshot_path}`}
                  alt="Bug screenshot"
                  className="screenshot-full"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Passed Test Detail Modal */}
      {selectedPass && (
        <div className="modal-overlay" onClick={() => setSelectedPass(null)}>
          <div className="modal bug-detail-modal" onClick={e => e.stopPropagation()}>
            <div className="bug-detail-header" style={{ borderBottom: '2px solid #bbf7d0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: '50%', background: '#16a34a', color: '#fff', fontSize: 16, fontWeight: 700, flexShrink: 0 }}>✓</span>
                <h2 style={{ margin: 0 }}>{selectedPass.title}</h2>
              </div>
              <button className="modal-close" onClick={() => setSelectedPass(null)}>×</button>
            </div>
            <div className="bug-detail-grid">
              <div className="bug-detail-row">
                <span className="detail-label">Status</span>
                <span style={{ color: '#16a34a', fontWeight: 600, fontSize: 13 }}>✓ Passed</span>
              </div>
              <div className="bug-detail-row">
                <span className="detail-label">Severity</span>
                <span className={`severity-badge ${selectedPass.severity.toLowerCase()}`}>{selectedPass.severity}</span>
              </div>
              <div className="bug-detail-row">
                <span className="detail-label">Category</span>
                <span className="category-tag">{selectedPass.category}</span>
              </div>
              <div className="bug-detail-row">
                <span className="detail-label">Page</span>
                <span>{selectedPass.page_name}</span>
              </div>
            </div>
            <div className="bug-detail-section">
              <h4>Page URL</h4>
              <p style={{ fontSize: 13, color: '#6b7280', wordBreak: 'break-all' }}>{selectedPass.page_url}</p>
            </div>
            <div className="bug-detail-section">
              <h4>Test Steps</h4>
              <pre className="detail-pre">{selectedPass.steps_to_reproduce}</pre>
            </div>
            <div className="bug-detail-section">
              <h4>Expected Behaviour</h4>
              <p>{selectedPass.expected_behaviour}</p>
            </div>
            <div className="bug-detail-section" style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '12px 16px' }}>
              <h4 style={{ color: '#15803d', marginBottom: 6 }}>Why It Passed</h4>
              <p style={{ color: '#166534', margin: 0 }}>{selectedPass.actual}</p>
            </div>
            {selectedPass.screenshot_path && (
              <div className="bug-detail-section">
                <h4>Page Screenshot</h4>
                <img
                  src={`//localhost:3001${selectedPass.screenshot_path}`}
                  alt="Page screenshot at time of test"
                  className="screenshot-full"
                  style={{ border: '2px solid #bbf7d0' }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Shopify store password modal */}
      {passwordRequired && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
        }}>
          <div style={{
            background: '#fff', borderRadius: 14, padding: '36px 32px', width: 420,
            boxShadow: '0 8px 40px rgba(0,0,0,0.18)', textAlign: 'center',
          }}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>🔒</div>
            <h2 style={{ margin: '0 0 8px', fontSize: 20, fontWeight: 700, color: '#111' }}>
              Store Password Required
            </h2>
            <p style={{ margin: '0 0 24px', fontSize: 14, color: '#555', lineHeight: 1.5 }}>
              This Shopify store is password-protected. Enter the store password to continue the test session.
            </p>
            <form onSubmit={handlePasswordSubmit}>
              <input
                type="password"
                placeholder="Enter store password"
                value={passwordInput}
                onChange={e => { setPasswordInput(e.target.value); setPasswordError(''); }}
                autoFocus
                style={{
                  width: '100%', padding: '10px 14px', fontSize: 15, borderRadius: 8,
                  border: passwordError ? '1.5px solid #ef4444' : '1.5px solid #d1d5db',
                  outline: 'none', boxSizing: 'border-box', marginBottom: 8,
                }}
              />
              {passwordError && (
                <p style={{ color: '#ef4444', fontSize: 13, margin: '0 0 12px', textAlign: 'left' }}>
                  {passwordError}
                </p>
              )}
              <button
                type="submit"
                disabled={passwordSubmitting || !passwordInput.trim()}
                style={{
                  width: '100%', padding: '11px', fontSize: 15, fontWeight: 600,
                  borderRadius: 8, border: 'none', cursor: passwordSubmitting ? 'not-allowed' : 'pointer',
                  background: passwordSubmitting ? '#9ca3af' : '#2563eb', color: '#fff', marginTop: 4,
                }}
              >
                {passwordSubmitting ? 'Submitting...' : 'Continue Testing'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function BugTable({ bugs, onOpen, getIndex }: { bugs: Bug[]; onOpen: (bug: Bug) => void; getIndex: (bug: Bug) => number }) {
  return (
    <table className="data-table bugs-table">
      <thead>
        <tr>
          <th>ID</th>
          <th>Title / Summary</th>
          <th>Severity</th>
          <th>Category</th>
          <th>Screenshot</th>
        </tr>
      </thead>
      <tbody>
        {bugs.map((bug) => (
          <tr key={bug.id} className="bug-row" onClick={() => onOpen(bug)} style={{ cursor: 'pointer' }}>
            <td className="bug-id">BUG-{String(getIndex(bug)).padStart(3, '0')}</td>
            <td>
              <strong>{bug.title}</strong>
              <p className="bug-summary">{bug.summary}</p>
            </td>
            <td><span className={`severity-badge ${bug.severity.toLowerCase()}`}>{bug.severity}</span></td>
            <td><span className="category-tag">{bug.category}</span></td>
            <td>
              {bug.screenshot_path ? (
                <a
                  href={`//localhost:3001${bug.screenshot_path}`}
                  target="_blank"
                  rel="noreferrer"
                  className="screenshot-link"
                  onClick={e => e.stopPropagation()}
                >
                  <img
                    src={`//localhost:3001${bug.screenshot_path}`}
                    alt="Bug screenshot"
                    className="screenshot-thumb"
                  />
                </a>
              ) : '-'}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const categoryColors: Record<string, string> = {
  UI: '#6366f1',
  Functionality: '#0891b2',
  Responsive: '#7c3aed',
  Performance: '#d97706',
  Forms: '#059669',
  Navigation: '#2563eb',
  JavaScript: '#dc2626',
  Security: '#9f1239',
};

function PassedTestTable({ results, onOpen }: { results: TestResult[]; onOpen: (r: TestResult) => void }) {
  return (
    <table className="data-table bugs-table">
      <thead>
        <tr>
          <th>Test ID</th>
          <th>Test Case / Why Passed</th>
          <th>Severity</th>
          <th>Category</th>
          <th>Status</th>
          <th>Screenshot</th>
        </tr>
      </thead>
      <tbody>
        {results.map((r) => (
          <tr key={r.id} className="bug-row" onClick={() => onOpen(r)} style={{ cursor: 'pointer', background: '#fafffe' }}>
            <td className="bug-id" style={{ color: '#15803d' }}>TC-{String(r.test_id).padStart(2, '0')}</td>
            <td>
              <strong style={{ color: '#1a1a1a' }}>{r.title}</strong>
              <p className="bug-summary" style={{ color: '#4b7c5c' }}>{r.actual}</p>
            </td>
            <td><span className={`severity-badge ${r.severity.toLowerCase()}`}>{r.severity}</span></td>
            <td>
              <span className="category-tag" style={{ background: `${categoryColors[r.category] || '#6366f1'}18`, color: categoryColors[r.category] || '#6366f1', border: `1px solid ${categoryColors[r.category] || '#6366f1'}40` }}>
                {r.category}
              </span>
            </td>
            <td>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#16a34a', fontWeight: 600, fontSize: 12, background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, padding: '2px 10px' }}>
                ✓ Passed
              </span>
            </td>
            <td>
              {r.screenshot_path ? (
                <a
                  href={`//localhost:3001${r.screenshot_path}`}
                  target="_blank"
                  rel="noreferrer"
                  className="screenshot-link"
                  onClick={e => e.stopPropagation()}
                >
                  <img
                    src={`//localhost:3001${r.screenshot_path}`}
                    alt="Page screenshot"
                    className="screenshot-thumb"
                    style={{ border: '2px solid #bbf7d0' }}
                  />
                </a>
              ) : '—'}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
