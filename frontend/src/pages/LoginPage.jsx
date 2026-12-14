import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import BrandLogo from '../components/BrandLogo';

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const redirectTo = location.state?.from?.pathname || '/app';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await login(emailOrUsername, password);
      toast.success('Welcome back!');
      navigate(redirectTo, { replace: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Invalid login credentials');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center p-3">
      <div className="cx-card p-4 p-md-5 w-100 shadow-lg" style={{ maxWidth: 440 }}>
        <div className="text-center mb-4">
          <BrandLogo size={40} />
          <h4 className="fw-bold mt-3 mb-1">Welcome back</h4>
          <p className="text-secondary small">Sign in to continue to ConnectX</p>
        </div>

        <form onSubmit={handleSubmit} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">Email or Username</label>
            <input
              type="text"
              className="form-control cx-input"
              placeholder="alex@example.com or alex_dev"
              value={emailOrUsername}
              onChange={(e) => setEmailOrUsername(e.target.value)}
              required
            />
          </div>
          <div>
            <div className="d-flex justify-content-between">
              <label className="form-label small fw-semibold">Password</label>
              <Link to="/forgot-password" className="small text-decoration-none">
                Forgot password?
              </Link>
            </div>
            <input
              type="password"
              className="form-control cx-input"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn cx-btn-gradient py-2 mt-1" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Log In'}
          </button>
        </form>

        <div className="text-center mt-4 small text-secondary">
          Need an account? <Link to="/register">Register</Link>
        </div>
      </div>
    </div>
  );
}
