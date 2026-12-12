import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import BrandLogo from '../components/BrandLogo';

export default function ForgotPasswordPage({ mode = 'forgot' }) {
  const [searchParams] = useSearchParams();
  const { refreshUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const urlToken = searchParams.get('token') || '';
  const [step, setStep] = useState(
    mode === 'verify' ? 'verify' : mode === 'reset' || urlToken ? 'reset' : 'forgot'
  );
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(urlToken);
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState('');

  useEffect(() => {
    if (mode === 'verify' && urlToken) {
      api
        .post('/auth/verify-email', { token: urlToken })
        .then(async () => {
          setVerifyMessage('Your email has been verified! You can now return to ConnectX.');
          await refreshUser();
        })
        .catch((err) => {
          setVerifyMessage(err.response?.data?.message || 'Verification failed or link expired.');
        });
    }
  }, [mode, urlToken, refreshUser]);

  const handleForgot = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email });
      toast.success(data.message);
      if (data.devResetToken) {
        setToken(data.devResetToken);
        toast.info('Reset token generated for local dev mode — enter your new password below.');
      }
      setStep('reset');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Request failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post('/auth/reset-password', { token, password });
      localStorage.setItem('connectx_token', data.token);
      await refreshUser();
      toast.success('Password reset successfully!');
      navigate('/app');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Invalid or expired reset token');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center p-3">
      <div className="cx-card p-4 p-md-5 w-100 shadow-lg" style={{ maxWidth: 440 }}>
        <div className="text-center mb-4">
          <BrandLogo size={38} />
          <h4 className="fw-bold mt-3 mb-1">
            {step === 'verify'
              ? 'Email Verification'
              : step === 'reset'
                ? 'Reset Password'
                : 'Forgot Password'}
          </h4>
        </div>

        {step === 'verify' ? (
          <div className="text-center">
            <p className="text-secondary mb-4">{verifyMessage || 'Verifying your email...'}</p>
            <Link to="/app" className="btn cx-btn-gradient px-4">
              Continue to ConnectX
            </Link>
          </div>
        ) : step === 'forgot' ? (
          <form onSubmit={handleForgot} className="d-flex flex-column gap-3">
            <p className="small text-secondary mb-0">
              Enter your account email and we will send a password reset link.
            </p>
            <div>
              <label className="form-label small fw-semibold">Email Address</label>
              <input
                type="email"
                className="form-control cx-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn cx-btn-gradient py-2" disabled={submitting}>
              {submitting ? 'Sending...' : 'Send Reset Link'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="d-flex flex-column gap-3">
            <div>
              <label className="form-label small fw-semibold">Reset Token</label>
              <input
                type="text"
                className="form-control cx-input"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="form-label small fw-semibold">New Password</label>
              <input
                type="password"
                className="form-control cx-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
            </div>
            <button type="submit" className="btn cx-btn-gradient py-2" disabled={submitting}>
              {submitting ? 'Resetting...' : 'Reset Password'}
            </button>
          </form>
        )}

        <div className="text-center mt-4 small">
          <Link to="/login" className="text-decoration-none">
            Back to Login
          </Link>
        </div>
      </div>
    </div>
  );
}
