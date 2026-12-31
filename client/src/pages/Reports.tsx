import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';

interface ReportData {
  totalTests: number;
  totalBugs: number;
  bySeverity: { Critical: number; High: number; Medium: number; Low: number };
  byCategory: Record<string, number>;
  byPage: Record<string, number>;
  passRate: number;
  duration: number;
}

interface Session {
  id: string;
  site_url: string;
  status: string;
  created_at: string;
}

export default function Reports() {
  const [report, setReport] = useState<ReportData | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const { token } = useAuth();

  useEffect(() => {
    fetch('/api/sessions', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.ok ? r.json() : [])
      .then((data: Session[]) => setSessions(data.filter(s => s.status === 'completed')));
  }, []);

  useEffect(() => {
    setReport(null);
    const url = selectedSessionId ? `/api/reports?sessionId=${selectedSessionId}` : '/api/reports';
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data) setReport(data); });
  }, [selectedSessionId]);

  if (!report) return <div className="page"><Navbar /><div className="page-content"><p>Loading reports...</p></div></div>;

  return (
    <div className="page">
      <Navbar />
      <div className="page-content">

        {/* Session Filter */}
        <div className="report-filter-bar">
          <label>Filter by Session:</label>
          <select
            className="report-filter-select"
            value={selectedSessionId}
            onChange={e => setSelectedSessionId(e.target.value)}
          >
            <option value="">All Sessions</option>
            {sessions.map(s => (
              <option key={s.id} value={s.id}>
                {new URL(s.site_url).hostname} — {new Date(s.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </option>
            ))}
          </select>
          <button
            className="report-filter-clear"
            onClick={() => setSelectedSessionId('')}
            disabled={!selectedSessionId}
          >
            Clear
          </button>
        </div>

        {/* Main Stat Cards */}
        <div className="reports-grid">
          <div className="report-card">
            <div className="report-number">{report.totalTests}</div>
            <div className="report-label">Total Tests Performed</div>
          </div>
          <div className="report-card">
            <div className="report-number">{report.totalBugs}</div>
            <div className="report-label">Total Bugs Found</div>
          </div>
          <div className="report-card">
            <div className="report-number">{report.passRate}%</div>
            <div className="report-label">Pass Rate</div>
          </div>
          <div className="report-card">
            <div className="report-number">{report.duration ? `${(report.duration / 1000).toFixed(1)}s` : '-'}</div>
            <div className="report-label">Time Taken</div>
          </div>
        </div>

        {/* Bugs by Severity */}
        <div className="report-section">
          <h3>Bugs by Severity</h3>
          <div className="severity-bars">
            {Object.entries(report.bySeverity).map(([sev, count]) => (
              <div key={sev} className="severity-bar-row">
                <span className={`severity-badge ${sev.toLowerCase()}`}>{sev}</span>
                <div className="bar-track">
                  <div className={`bar-fill ${sev.toLowerCase()}`} style={{ width: `${report.totalBugs > 0 ? (count / report.totalBugs) * 100 : 0}%` }}></div>
                </div>
                <span className="bar-count">{count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Bugs by Category */}
        {Object.keys(report.byCategory).length > 0 && (
          <div className="report-section">
            <h3>Bugs by Category</h3>
            <div className="category-grid">
              {Object.entries(report.byCategory).map(([cat, count]) => (
                <div key={cat} className="category-stat">
                  <span className="category-tag">{cat}</span>
                  <span className="category-count">{count}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Bugs by Page */}
        {Object.keys(report.byPage).length > 0 && (
          <div className="report-section">
            <h3>Bugs by Page</h3>
            <div className="category-grid">
              {Object.entries(report.byPage).map(([page, count]) => (
                <div key={page} className="category-stat">
                  <span className="page-name">{page}</span>
                  <span className="category-count">{count}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
