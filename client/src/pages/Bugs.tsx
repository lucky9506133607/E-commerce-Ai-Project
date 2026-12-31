import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';

interface Bug {
  id: string;
  session_id: string;
  title: string;
  summary: string;
  severity: string;
  category: string;
  status: string;
  page_name: string;
  page_url: string;
  device: string;
  viewport: string;
  browser: string;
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

interface Session {
  id: string;
  site_url: string;
  browser: string;
  status: string;
  total_bugs: number;
  created_at: string;
}

export default function Bugs() {
  const [bugs, setBugs] = useState<Bug[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selectedBug, setSelectedBug] = useState<Bug | null>(null);
  const [filterSeverity, setFilterSeverity] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterSession, setFilterSession] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const { token } = useAuth();

  useEffect(() => {
    fetchBugs();
    fetchSessions();
  }, []);

  const fetchBugs = async () => {
    const res = await fetch('/api/bugs', { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setBugs(await res.json());
  };

  const fetchSessions = async () => {
    const res = await fetch('/api/sessions', { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      const data = await res.json();
      setSessions(Array.isArray(data) ? data : []);
    }
  };

  const getSessionInfo = (sessionId: string) => sessions.find(s => s.id === sessionId);

  const filteredBugs = useMemo(() => {
    return bugs.filter(bug => {
      if (filterSeverity !== 'all' && bug.severity?.toLowerCase() !== filterSeverity) return false;
      if (filterCategory !== 'all' && bug.category !== filterCategory) return false;
      if (filterSession !== 'all' && bug.session_id !== filterSession) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        if (!bug.title?.toLowerCase().includes(q) && !bug.summary?.toLowerCase().includes(q) && !bug.page_name?.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [bugs, filterSeverity, filterCategory, filterSession, searchQuery]);

  // Group bugs by session
  const bugsBySession = useMemo(() => {
    const grouped: Record<string, Bug[]> = {};
    filteredBugs.forEach(bug => {
      const sid = bug.session_id || 'unknown';
      if (!grouped[sid]) grouped[sid] = [];
      grouped[sid].push(bug);
    });
    return grouped;
  }, [filteredBugs]);

  const categories = useMemo(() => [...new Set(bugs.map(b => b.category).filter(Boolean))], [bugs]);
  const severities = useMemo(() => [...new Set(bugs.map(b => b.severity?.toLowerCase()).filter(Boolean))], [bugs]);

  const getSeverityColor = (s: string) => {
    switch (s?.toLowerCase()) {
      case 'critical': return '#dc2626';
      case 'high': return '#ea580c';
      case 'medium': return '#ca8a04';
      case 'low': return '#2563eb';
      default: return '#6b7280';
    }
  };

  const getBrowserIcon = (b: string) => {
    if (b?.toLowerCase().includes('firefox')) return '🦊';
    if (b?.toLowerCase().includes('webkit') || b?.toLowerCase().includes('safari')) return '🧭';
    return '🌐';
  };

  const formatUrl = (url: string) => {
    try { return new URL(url).hostname; } catch { return url?.slice(0, 40); }
  };

  // Stats
  const stats = useMemo(() => ({
    total: filteredBugs.length,
    critical: filteredBugs.filter(b => b.severity?.toLowerCase() === 'critical').length,
    high: filteredBugs.filter(b => b.severity?.toLowerCase() === 'high').length,
    medium: filteredBugs.filter(b => b.severity?.toLowerCase() === 'medium').length,
    low: filteredBugs.filter(b => b.severity?.toLowerCase() === 'low').length,
  }), [filteredBugs]);

  return (
    <div className="page">
      <Navbar />
      <div className="page-content" style={{ maxWidth: 1200, margin: '0 auto', padding: '24px' }}>
        <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 8 }}>Bug Reports</h1>
        <p style={{ color: '#6b7280', marginBottom: 24, fontSize: 14 }}>All bugs found across your testing sessions</p>

        {/* Stats Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12, marginBottom: 24 }}>
          {[
            { label: 'Total Bugs', value: stats.total, color: '#1f2937', bg: '#f3f4f6' },
            { label: 'Critical', value: stats.critical, color: '#dc2626', bg: '#fef2f2' },
            { label: 'High', value: stats.high, color: '#ea580c', bg: '#fff7ed' },
            { label: 'Medium', value: stats.medium, color: '#ca8a04', bg: '#fefce8' },
            { label: 'Low', value: stats.low, color: '#2563eb', bg: '#eff6ff' },
          ].map(s => (
            <div key={s.label} style={{ background: s.bg, borderRadius: 10, padding: '16px 20px', textAlign: 'center' }}>
              <div style={{ fontSize: 28, fontWeight: 700, color: s.color }}>{s.value}</div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 24, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="text"
            placeholder="Search bugs..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #e5e7eb', fontSize: 14, minWidth: 220 }}
          />
          <select value={filterSeverity} onChange={e => setFilterSeverity(e.target.value)} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #e5e7eb', fontSize: 14 }}>
            <option value="all">All Severities</option>
            {severities.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
          </select>
          <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #e5e7eb', fontSize: 14 }}>
            <option value="all">All Categories</option>
            {categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={filterSession} onChange={e => setFilterSession(e.target.value)} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #e5e7eb', fontSize: 14 }}>
            <option value="all">All Sessions</option>
            {sessions.map(s => (
              <option key={s.id} value={s.id}>{getBrowserIcon(s.browser)} {formatUrl(s.site_url)} — {new Date(s.created_at).toLocaleDateString()}</option>
            ))}
          </select>
          {(filterSeverity !== 'all' || filterCategory !== 'all' || filterSession !== 'all' || searchQuery) && (
            <button onClick={() => { setFilterSeverity('all'); setFilterCategory('all'); setFilterSession('all'); setSearchQuery(''); }} style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#f3f4f6', cursor: 'pointer', fontSize: 13 }}>
              Clear Filters
            </button>
          )}
        </div>

        {/* Bugs grouped by session */}
        {Object.keys(bugsBySession).length === 0 ? (
          <div style={{ textAlign: 'center', padding: 60, color: '#9ca3af' }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>🔍</div>
            <p style={{ fontSize: 16 }}>No bugs found{searchQuery || filterSeverity !== 'all' || filterCategory !== 'all' ? ' matching your filters' : '. Run a test session to start finding bugs.'}</p>
          </div>
        ) : (
          Object.entries(bugsBySession).map(([sessionId, sessionBugs]) => {
            const session = getSessionInfo(sessionId);
            return (
              <div key={sessionId} style={{ marginBottom: 32 }}>
                {/* Session Header */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12, padding: '12px 16px', background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: 20 }}>{session ? getBrowserIcon(session.browser) : '🌐'}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>
                      {session ? formatUrl(session.site_url) : 'Unknown Session'}
                    </div>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>
                      {session?.browser || 'Browser'} • {session ? new Date(session.created_at).toLocaleDateString() : ''} • {sessionBugs.length} bug{sessionBugs.length !== 1 ? 's' : ''}
                    </div>
                  </div>
                  <span style={{ background: '#fee2e2', color: '#dc2626', padding: '4px 12px', borderRadius: 20, fontSize: 13, fontWeight: 600 }}>
                    {sessionBugs.length} bug{sessionBugs.length !== 1 ? 's' : ''}
                  </span>
                </div>

                {/* Bug Cards */}
                <div style={{ display: 'grid', gap: 10 }}>
                  {sessionBugs.map((bug, idx) => (
                    <div
                      key={bug.id}
                      onClick={() => setSelectedBug(bug)}
                      style={{
                        display: 'grid', gridTemplateColumns: '70px 1fr auto auto auto',
                        gap: 16, alignItems: 'center', padding: '14px 20px',
                        background: '#fff', borderRadius: 10, border: '1px solid #e5e7eb',
                        cursor: 'pointer', transition: 'all 0.15s',
                      }}
                      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = '#3b82f6'; (e.currentTarget as HTMLElement).style.boxShadow = '0 2px 8px rgba(59,130,246,0.1)'; }}
                      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = '#e5e7eb'; (e.currentTarget as HTMLElement).style.boxShadow = 'none'; }}
                    >
                      <span style={{ color: '#9ca3af', fontSize: 13, fontWeight: 500 }}>BUG-{String(bugs.indexOf(bug) + 1).padStart(3, '0')}</span>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 2 }}>{bug.title}</div>
                        <div style={{ fontSize: 12, color: '#6b7280' }}>{bug.page_name} — {bug.summary?.slice(0, 80)}</div>
                      </div>
                      <span style={{ padding: '3px 10px', borderRadius: 6, fontSize: 12, fontWeight: 600, color: '#fff', background: getSeverityColor(bug.severity) }}>
                        {bug.severity}
                      </span>
                      <span style={{ padding: '3px 10px', borderRadius: 6, fontSize: 12, background: '#f3f4f6', color: '#374151' }}>
                        {bug.category}
                      </span>
                      {bug.screenshot_path && (
                        <img
                          src={`http://localhost:3001${bug.screenshot_path}`}
                          alt=""
                          style={{ width: 56, height: 36, objectFit: 'cover', borderRadius: 6, border: '1px solid #e5e7eb' }}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bug Detail Modal */}
      {selectedBug && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }} onClick={() => setSelectedBug(null)}>
          <div style={{ background: '#fff', borderRadius: 16, maxWidth: 720, width: '100%', maxHeight: '90vh', overflow: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }} onClick={e => e.stopPropagation()}>
            {/* Modal Header */}
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>{selectedBug.title}</h2>
                <p style={{ fontSize: 13, color: '#6b7280', margin: '4px 0 0' }}>{selectedBug.page_name} — {selectedBug.page_url}</p>
              </div>
              <button onClick={() => setSelectedBug(null)} style={{ background: 'none', border: 'none', fontSize: 24, cursor: 'pointer', color: '#9ca3af', padding: 0 }}>&times;</button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: 24 }}>
              {/* Meta row */}
              <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
                <span style={{ padding: '4px 12px', borderRadius: 6, fontSize: 12, fontWeight: 600, color: '#fff', background: getSeverityColor(selectedBug.severity) }}>{selectedBug.severity}</span>
                <span style={{ padding: '4px 12px', borderRadius: 6, fontSize: 12, background: '#f3f4f6' }}>{selectedBug.category}</span>
                <span style={{ padding: '4px 12px', borderRadius: 6, fontSize: 12, background: '#ecfdf5', color: '#059669' }}>{selectedBug.status}</span>
                <span style={{ padding: '4px 12px', borderRadius: 6, fontSize: 12, background: '#f3f4f6' }}>{selectedBug.browser}</span>
                <span style={{ padding: '4px 12px', borderRadius: 6, fontSize: 12, background: '#f3f4f6' }}>{selectedBug.device} ({selectedBug.viewport})</span>
              </div>

              {/* Info Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 20 }}>
                <div style={{ background: '#f9fafb', borderRadius: 8, padding: 12 }}>
                  <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 2 }}>Reported By</div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>{selectedBug.reported_by}</div>
                </div>
                <div style={{ background: '#f9fafb', borderRadius: 8, padding: 12 }}>
                  <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 2 }}>Screen Resolution</div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>{selectedBug.screen_resolution ? selectedBug.screen_resolution.replace('x', ' x ') : 'N/A'}</div>
                </div>
                <div style={{ background: '#f9fafb', borderRadius: 8, padding: 12 }}>
                  <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 2 }}>Date</div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>{new Date(selectedBug.created_at).toLocaleString()}</div>
                </div>
              </div>

              {/* Sections */}
              {[
                { title: 'Steps to Reproduce', content: selectedBug.steps_to_reproduce, pre: true },
                { title: 'Expected Behaviour', content: selectedBug.expected_behaviour },
                { title: 'Actual Behaviour', content: selectedBug.actual_behaviour },
              ].filter(s => s.content).map(s => (
                <div key={s.title} style={{ marginBottom: 16 }}>
                  <h4 style={{ fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>{s.title}</h4>
                  {s.pre ? (
                    <pre style={{ background: '#f9fafb', padding: 12, borderRadius: 8, fontSize: 13, whiteSpace: 'pre-wrap', margin: 0, border: '1px solid #e5e7eb' }}>{s.content}</pre>
                  ) : (
                    <p style={{ background: '#f9fafb', padding: 12, borderRadius: 8, fontSize: 13, margin: 0, border: '1px solid #e5e7eb' }}>{s.content}</p>
                  )}
                </div>
              ))}

              {selectedBug.console_errors && (
                <div style={{ marginBottom: 16 }}>
                  <h4 style={{ fontSize: 13, fontWeight: 600, color: '#dc2626', marginBottom: 6 }}>Console Errors</h4>
                  <pre style={{ background: '#fef2f2', padding: 12, borderRadius: 8, fontSize: 12, whiteSpace: 'pre-wrap', margin: 0, border: '1px solid #fecaca', color: '#991b1b' }}>{selectedBug.console_errors}</pre>
                </div>
              )}

              {selectedBug.screenshot_path && (
                <div style={{ marginBottom: 16 }}>
                  <h4 style={{ fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>Screenshot</h4>
                  <a href={`http://localhost:3001${selectedBug.screenshot_path}`} target="_blank" rel="noreferrer">
                    <img src={`http://localhost:3001${selectedBug.screenshot_path}`} alt="Bug screenshot" style={{ width: '100%', borderRadius: 8, border: '1px solid #e5e7eb' }} />
                  </a>
                </div>
              )}

              {selectedBug.claude_analysis && (
                <div>
                  <h4 style={{ fontSize: 13, fontWeight: 600, color: '#7c3aed', marginBottom: 6 }}>AI Analysis</h4>
                  <p style={{ background: '#f5f3ff', padding: 12, borderRadius: 8, fontSize: 13, margin: 0, border: '1px solid #ddd6fe', color: '#5b21b6' }}>{selectedBug.claude_analysis}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
