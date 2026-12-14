import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import BrandLogo from '../components/BrandLogo';

export default function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const redirectTo = location.state?.from?.pathname || '/app';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = await register({ username, displayName, email, password });
      toast.success('Welcome to ConnectX!');
      if (data.devVerificationToken) {
        toast.info('Verification email generated (check Settings or /verify-email).');
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center p-3">
      <div className="cx-card p-4 p-md-5 w-100 shadow-lg" style={{ maxWidth: 460 }}>
        <div className="text-center mb-4">
          <BrandLogo size={40} />
          <h4 className="fw-bold mt-3 mb-1">Create your account</h4>
          <p className="text-secondary small">Join ConnectX communities in seconds</p>
        </div>

        <form onSubmit={handleSubmit} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">Username</label>
            <input
              type="text"
              className="form-control cx-input"
              placeholder="alex_dev"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              minLength={3}
              maxLength={32}
              required
            />
          </div>
          <div>
            <label className="form-label small fw-semibold">Display Name</label>
            <input
              type="text"
              className="form-control cx-input"
              placeholder="Alex Mercer"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label small fw-semibold">Email Address</label>
            <input
              type="email"
              className="form-control cx-input"
              placeholder="alex@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="form-label small fw-semibold">Password</label>
            <input
              type="password"
              className="form-control cx-input"
              placeholder="Minimum 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
          </div>
          <button type="submit" className="btn cx-btn-gradient py-2 mt-1" disabled={submitting}>
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <div className="text-center mt-4 small text-secondary">
          Already have an account? <Link to="/login">Log in</Link>
        </div>
      </div>
    </div>
  );
}
