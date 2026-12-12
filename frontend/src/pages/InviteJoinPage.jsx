import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import BrandLogo from '../components/BrandLogo';
import Loader from '../components/Loader';

export default function InviteJoinPage() {
  const { code } = useParams();
  const { isAuthenticated } = useAuth();
  const { loadServers } = useApp();
  const toast = useToast();
  const navigate = useNavigate();

  const [invite, setInvite] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get(`/servers/invites/${code}/preview`)
      .then(({ data }) => setInvite(data.invite))
      .catch((err) => setError(err.response?.data?.message || 'Invite is invalid or expired'))
      .finally(() => setLoading(false));
  }, [code]);

  const handleJoin = async () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    try {
      const { data } = await api.post(`/servers/invites/${code}/join`);
      await loadServers();
      toast.success(data.message);
      navigate(`/app/servers/${data.server._id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not join server');
    }
  };

  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center p-3">
      <div className="cx-card p-4 p-md-5 text-center" style={{ maxWidth: 440, width: '100%' }}>
        <BrandLogo size={38} />
        {loading ? (
          <Loader label="Checking invitation..." />
        ) : error ? (
          <div className="mt-4">
            <h5 className="text-danger">{error}</h5>
            <Link to="/app" className="btn cx-btn-gradient mt-3">
              Go Home
            </Link>
          </div>
        ) : (
          <div className="mt-4">
            <div className="small text-secondary mb-1">
              {invite.inviter?.displayName || invite.inviter?.username} invited you to join
            </div>
            <h3 className="fw-bold mb-2">{invite.server?.name}</h3>
            <p className="small text-secondary mb-3">
              {invite.server?.description || 'Join this community on ConnectX!'}
            </p>
            <div className="badge bg-secondary mb-4">{invite.server?.memberCount} member(s)</div>
            <div>
              <button type="button" className="btn cx-btn-gradient w-100 py-2" onClick={handleJoin}>
                {isAuthenticated ? 'Accept Invite & Join' : 'Log In to Join'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
