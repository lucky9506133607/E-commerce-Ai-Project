import { useState } from 'react';
import { Link } from 'react-router-dom';

export default function ResetPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    setSent(true);
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1 className="auth-title">Reset your password</h1>
        <p className="auth-subtitle">We will send you an email to reset your password.</p>
        {sent ? (
          <div className="auth-success">If an account with that email exists, a reset link has been sent.</div>
        ) : (
          <form onSubmit={handleSubmit}>
            <label className="auth-label">Email</label>
            <input type="email" className="auth-input" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <div className="auth-row">
              <button type="submit" className="auth-btn">SUBMIT</button>
              <Link to="/" className="auth-cancel">Cancel</Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
