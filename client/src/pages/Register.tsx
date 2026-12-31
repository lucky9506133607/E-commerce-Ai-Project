import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Register() {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const { register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await register(firstName, lastName, email, password);
      navigate('/home');
    } catch (err: any) {
      setError(err.message || 'Registration failed');
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1 className="auth-title">Create account</h1>
        {error && <div className="auth-error">{error}</div>}
        <form onSubmit={handleSubmit}>
          <label className="auth-label">First name</label>
          <input type="text" className="auth-input" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
          <label className="auth-label">Last name</label>
          <input type="text" className="auth-input" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
          <label className="auth-label">Email</label>
          <input type="email" className="auth-input" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <label className="auth-label">Password</label>
          <input type="password" className="auth-input" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button type="submit" className="auth-btn">CREATE ACCOUNT</button>
        </form>
        <div className="auth-footer">
          Already have an account? <Link to="/">Log in here</Link>
        </div>
      </div>
    </div>
  );
}
