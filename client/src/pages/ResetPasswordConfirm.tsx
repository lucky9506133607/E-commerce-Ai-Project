import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

export default function ResetPasswordConfirm() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const [status, setStatus] = useState<'verifying' | 'valid' | 'invalid' | 'success'>('verifying');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch(`/api/auth/reset-password/${token}`)
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(() => setStatus('valid'))
      .catch(() => setStatus('invalid'));
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) { setError('Password must be at least 6 characters.'); return; }
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    setLoading(true);
    try {
      const res = await fetch(`/api/auth/reset-password/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Something went wrong.'); return; }
      setStatus('success');
    } finally {
      setLoading(false);
    }
  };

  if (status === 'verifying') {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <p className="auth-subtitle">Verifying reset link…</p>
        </div>
      </div>
    );
  }

  if (status === 'invalid') {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1 className="auth-title">Link expired</h1>
          <p className="auth-subtitle">This reset link is invalid or has expired. Please request a new one.</p>
          <button className="auth-btn" style={{ marginTop: 16 }} onClick={() => navigate('/reset-password')}>Request new link</button>
        </div>
      </div>
    );
  }

  if (status === 'success') {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1 className="auth-title">Password updated</h1>
          <p className="auth-subtitle">Your password has been reset successfully.</p>
          <button className="auth-btn" style={{ marginTop: 16 }} onClick={() => navigate('/')}>Go to login</button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1 className="auth-title">Set new password</h1>
        <p className="auth-subtitle">Enter and confirm your new password.</p>
        <form onSubmit={handleSubmit}>
          <label className="auth-label">New Password</label>
          <input
            type="password"
            className="auth-input"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
            minLength={6}
          />
          <label className="auth-label" style={{ marginTop: 12 }}>Confirm Password</label>
          <input
            type="password"
            className="auth-input"
            value={confirm}
            onChange={e => setConfirm(e.target.value)}
            required
          />
          {error && <p style={{ color: '#dc2626', fontSize: 13, marginTop: 8 }}>{error}</p>}
          <button type="submit" className="auth-btn" disabled={loading} style={{ marginTop: 16 }}>
            {loading ? 'Updating…' : 'UPDATE PASSWORD'}
          </button>
        </form>
      </div>
    </div>
  );
}
