import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';

interface Session {
  id: string;
  site_url: string;
  status: string;
  total_tests: number;
  total_bugs: number;
  pass_rate: number;
  duration: number;
  browser: string;
  platform?: string;
  created_at: string;
}

const BROWSERS = [
  {
    id: 'chromium',
    label: 'Chrome',
    icon: (
      <svg width="20" height="20" viewBox="0 0 100 100">
        {/* Chrome logo — accurate 3-segment ring */}
        {/* Red: 330° to 90° (upper-right through top) */}
        <path d="M50 50 L50 5 A45 45 0 0 1 88.97 72.5 Z" fill="#EA4335"/>
        {/* Green: 90° to 210° (lower-right through bottom) */}
        <path d="M50 50 L88.97 72.5 A45 45 0 0 1 11.03 72.5 Z" fill="#34A853"/>
        {/* Yellow: 210° to 330° (lower-left through left to upper-left) */}
        <path d="M50 50 L11.03 72.5 A45 45 0 0 1 50 5 Z" fill="#FBBC05"/>
        {/* White separator ring */}
        <circle cx="50" cy="50" r="27" fill="white"/>
        {/* Blue center */}
        <circle cx="50" cy="50" r="22" fill="#4285F4"/>
      </svg>
    ),
  },
  {
    id: 'firefox',
    label: 'Firefox',
    icon: (
      <svg width="20" height="20" viewBox="0 0 100 100">
        <defs>
          <radialGradient id="ffGlobe" cx="40%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#7EC8FF"/>
            <stop offset="100%" stopColor="#003EAA"/>
          </radialGradient>
          <radialGradient id="ffFlame" cx="70%" cy="20%" r="80%">
            <stop offset="0%" stopColor="#FFD700"/>
            <stop offset="40%" stopColor="#FF8C00"/>
            <stop offset="100%" stopColor="#E3242B"/>
          </radialGradient>
        </defs>
        {/* Globe */}
        <circle cx="50" cy="50" r="46" fill="url(#ffGlobe)"/>
        {/* Flame wrapping upper-right */}
        <path d="M50 4 C62 4 76 12 82 24 C76 18 68 16 62 18 C70 10 64 4 50 4Z" fill="url(#ffFlame)"/>
        <path d="M62 18 C70 14 80 20 84 32 C88 44 84 58 76 68 C68 78 56 84 44 82 C28 80 14 66 12 50 C10 36 18 22 30 16 C26 24 28 34 34 40 C28 44 26 54 32 62 C38 70 50 70 56 62 C64 52 60 40 52 34 C56 28 60 22 62 18Z" fill="url(#ffFlame)"/>
      </svg>
    ),
  },
  {
    id: 'webkit',
    label: 'Safari',
    icon: (
      <svg width="20" height="20" viewBox="0 0 100 100">
        <defs>
          <linearGradient id="safBg" x1="50" y1="4" x2="50" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#5AC8FA"/>
            <stop offset="100%" stopColor="#007AFF"/>
          </linearGradient>
        </defs>
        {/* Blue background */}
        <circle cx="50" cy="50" r="46" fill="url(#safBg)"/>
        {/* Outer bezel */}
        <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="2"/>
        {/* Cardinal tick marks */}
        <line x1="50" y1="12" x2="50" y2="22" stroke="white" strokeWidth="4" strokeLinecap="round" opacity="0.9"/>
        <line x1="88" y1="50" x2="78" y2="50" stroke="white" strokeWidth="4" strokeLinecap="round" opacity="0.9"/>
        <line x1="50" y1="88" x2="50" y2="78" stroke="white" strokeWidth="4" strokeLinecap="round" opacity="0.9"/>
        <line x1="12" y1="50" x2="22" y2="50" stroke="white" strokeWidth="4" strokeLinecap="round" opacity="0.9"/>
        {/* Red compass needle (NE direction) */}
        <polygon points="50,50 43,43 66,26" fill="#FF3B30"/>
        {/* White compass needle (SW direction) */}
        <polygon points="50,50 57,57 34,74" fill="white"/>
        {/* Center hub */}
        <circle cx="50" cy="50" r="5" fill="white"/>
      </svg>
    ),
  },
];

export default function Home() {
  const [url, setUrl] = useState('');
  const [browser, setBrowser] = useState('chromium');
  const [platform, setPlatform] = useState<'shopify' | 'wordpress'>('shopify');
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; siteUrl: string } | null>(null);
  const { token } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    fetchSessions();
    // Load default browser from settings
    fetch('/api/settings', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.ok ? r.json() : null)
      .then(s => { if (s?.default_browser) setBrowser(s.default_browser); });
  }, []);

  const fetchSessions = async () => {
    const res = await fetch('/api/sessions', { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setSessions(await res.json());
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await fetch(`/api/sessions/${deleteTarget.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    setSessions(prev => prev.filter(s => s.id !== deleteTarget.id));
    setDeleteTarget(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!url.trim()) { setError('Please enter a URL before submitting.'); return; }
    try { new URL(url); } catch { setError('Please enter a valid URL starting with http:// or https://'); return; }

    setLoading(true);
    const res = await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ site_url: url, browser, platform }),
    });
    const data = await res.json();
    setLoading(false);
    if (res.ok) navigate(`/sessions/${data.session.id}`);
    else setError(data.error || 'Failed to start session');
  };

  const selectedBrowser = BROWSERS.find(b => b.id === browser)!;

  return (
    <div className="page">
      <Navbar />
      <div className="page-content">
        <div className="home-hero">
          <h2>Start a New Test Session</h2>
          <p>Enter a website URL, select your platform and browser. Our AI will automatically crawl and test the entire site.</p>

          {/* Platform selector */}
          <div className="browser-selector">
            <span className="browser-selector-label">Platform</span>
            <div className="browser-options">
              <button
                type="button"
                className={`browser-option ${platform === 'shopify' ? 'browser-option-active' : ''}`}
                onClick={() => setPlatform('shopify')}
              >
                <svg width="20" height="20" viewBox="0 0 100 100">
                  <rect width="100" height="100" rx="16" fill="#96BF48"/>
                  <path d="M67 22c-.1-.8-.8-1.3-1.5-1.3s-8.6-.6-8.6-.6S51 14.3 50.3 13.6c-.7-.7-2-.5-2.5-.3l-3.4 1c-1-.3-2-.5-3.1-.6C37.7 13.2 33 16 30.7 20.4c-.6 1.2-1 2.5-1.2 3.9l-5.4 1.7c-1.7.5-1.7.5-1.9 2.1C22 29.5 16 78 16 78l42 7.7 22.7-4.9S67.1 22.8 67 22zM52.7 15.5l-4.5 1.4c0-.3 0-.6-.1-.9-.3-2-.9-3.5-1.7-4.6l6.3 4.1zM46.8 17.3l-8.3 2.6c.8-3.2 2.5-6.3 5.5-7.4.7 1.3 1.3 3.1 1.7 5-.3.5-.5.6-.9 1-.1 0 0 0 0-.2-.1 0 0 0 0 0zM43 11.6c.5 0 1.1.2 1.5.5-3.5 1.6-5.4 5.7-6.2 9.3l-5 1.5C34.5 17.8 38 11.8 43 11.6z" fill="white"/>
                  <path d="M65.5 20.7c-.7 0-8.6-.6-8.6-.6S51 14.3 50.3 13.6c-.3-.2-.5-.3-.8-.3V85.7l22.7-4.9S67.1 22.8 67 22c-.1-.7-.8-1.3-1.5-1.3z" fill="#5E8E3E"/>
                  <path d="M41.5 34.7l-2.7 8.1s-2.5-1.3-5.4-1.1c-4.3.3-4.3 3-4.3 3.7.2 3.7 10.1 4.5 10.7 13.3.4 6.9-3.6 11.6-9.5 12-7 .4-10.5-3.7-10.5-3.7l1.4-6.1s3.6 2.7 6.5 2.5c1.9-.1 2.6-1.6 2.5-2.7-.3-4.9-8.3-4.6-8.9-12.7-.5-6.8 4-13.7 13.8-14.3 3.8-.2 5.7.9 5.7.9l.7-.9z" fill="white"/>
                </svg>
                <span>Shopify</span>
                {platform === 'shopify' && <span className="browser-check">✓</span>}
              </button>
              <button
                type="button"
                className={`browser-option ${platform === 'wordpress' ? 'browser-option-active' : ''}`}
                onClick={() => setPlatform('wordpress')}
              >
                <svg width="20" height="20" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="46" fill="#21759B"/>
                  <circle cx="50" cy="50" r="40" fill="none" stroke="white" strokeWidth="2" opacity="0.3"/>
                  <text x="50" y="67" textAnchor="middle" fontSize="48" fontWeight="bold" fill="white" fontFamily="Georgia, serif">W</text>
                </svg>
                <span>WordPress</span>
                {platform === 'wordpress' && <span className="browser-check">✓</span>}
              </button>
            </div>
          </div>

          {/* Browser selector */}
          <div className="browser-selector">
            <span className="browser-selector-label">Test Browser</span>
            <div className="browser-options">
              {BROWSERS.map(b => (
                <button
                  key={b.id}
                  type="button"
                  className={`browser-option ${browser === b.id ? 'browser-option-active' : ''}`}
                  onClick={() => setBrowser(b.id)}
                >
                  {b.icon}
                  <span>{b.label}</span>
                  {browser === b.id && <span className="browser-check">✓</span>}
                </button>
              ))}
            </div>
          </div>

          {/* URL + submit */}
          <form onSubmit={handleSubmit} className="url-bar">
            <input
              type="text"
              placeholder="https://your-site.com"
              className="url-input"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <button type="submit" className="url-submit" disabled={loading}>
              {loading ? 'SCANNING...' : `RUN ON ${selectedBrowser.label.toUpperCase()}`}
            </button>
          </form>
          {error && <div className="url-error">{error}</div>}
          {loading && (
            <div className="scanning-status">
              Scanning {url} ({platform === 'wordpress' ? 'WordPress' : 'Shopify'}) on {selectedBrowser.label}... this may take a few minutes.
            </div>
          )}
        </div>

        {sessions.length > 0 && (
          <div className="sessions-list">
            <div className="sessions-list-header">
              <h2>Previous Sessions</h2>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Site URL</th>
                  <th>Platform</th>
                  <th>Browser</th>
                  <th>Status</th>
                  <th>Tests</th>
                  <th>Bugs</th>
                  <th>Pass Rate</th>
                  <th>Duration</th>
                  <th>Date</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="url-cell">{s.site_url}</td>
                    <td>
                      <span className="browser-badge">
                        {s.platform === 'wordpress' ? '🔵 WordPress' : '🟢 Shopify'}
                      </span>
                    </td>
                    <td>
                      <span className="browser-badge">
                        {s.browser === 'firefox' ? '🦊' : s.browser === 'webkit' ? '🧭' : '🌐'}
                        {' '}{s.browser === 'firefox' ? 'Firefox' : s.browser === 'webkit' ? 'Safari' : 'Chrome'}
                      </span>
                    </td>
                    <td><span className={`status-badge ${s.status}`}>{s.status}</span></td>
                    <td>{s.total_tests || 0}</td>
                    <td>{s.total_bugs || 0}</td>
                    <td>{s.pass_rate || 0}%</td>
                    <td>{s.duration ? `${(s.duration / 1000).toFixed(1)}s` : '-'}</td>
                    <td>{new Date(s.created_at).toLocaleDateString()}</td>
                    <td className="action-cell">
                      <button className="btn-link" onClick={() => navigate(`/sessions/${s.id}`)}>Open</button>
                      <button className="btn-delete" onClick={() => setDeleteTarget({ id: s.id, siteUrl: s.site_url })}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="modal-overlay" onClick={() => setDeleteTarget(null)}>
          <div className="confirm-modal" onClick={e => e.stopPropagation()}>
            <div className="confirm-modal-icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" fill="#FEE2E2"/>
                <path d="M12 7v5M12 16h.01" stroke="#EF4444" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            </div>
            <h3 className="confirm-modal-title">Delete Session?</h3>
            <p className="confirm-modal-body">
              You're about to delete the session for<br/>
              <strong>{deleteTarget.siteUrl}</strong><br/>
              This will permanently remove all bugs found in this session.
            </p>
            <div className="confirm-modal-actions">
              <button className="btn-cancel" onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button className="btn-confirm-delete" onClick={confirmDelete}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
