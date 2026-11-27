import { useState } from 'react';
import { ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../features/auth/AuthContext.jsx';

export default function AdminLoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email.trim(), password);
    } catch (requestError) {
      setError(requestError.message || 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="admin-auth-shell">
      <section className="admin-auth-card">
        <div className="admin-auth-brand"><span className="admin-auth-mark">mb</span><span>mybest<span>resort</span><small>ADMIN CONSOLE</small></span></div>
        <div className="admin-auth-kicker"><ShieldCheck size={15} /> SECURE ADMIN ACCESS</div>
        <h1>Welcome back.</h1>
        <p className="admin-auth-intro">Sign in with your MyBestResort administrator account to manage listings, photos and pricing.</p>
        <form onSubmit={submit} className="admin-auth-form">
          <label className="admin-field">Email address
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" required maxLength={255} placeholder="admin@example.com" />
          </label>
          <label className="admin-field">Password
            <span className="admin-auth-password"><input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required maxLength={200} placeholder="Enter your password" /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>
          </label>
          {error && <div className="admin-auth-error" role="alert">{error}</div>}
          <button className="admin-primary-btn admin-auth-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in to admin'} <ArrowRight size={16} /></button>
        </form>
        <div className="admin-auth-foot"><LockKeyhole size={14} /> Protected by server-side authentication</div>
      </section>
    </main>
  );
}
