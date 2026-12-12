import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Users, Compass, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import AppLayout from '../layouts/AppLayout';
import Loader from '../components/Loader';
import { getInitials, resolveMediaUrl } from '../utils/format';

const CATEGORIES = ['All', 'General', 'Technology', 'Gaming', 'Education', 'Creative', 'Music', 'Community'];

export default function DiscoverServersPage() {
  const { loadServers } = useApp();
  const toast = useToast();
  const navigate = useNavigate();

  const [servers, setServers] = useState([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [loading, setLoading] = useState(true);

  const fetchPublic = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/servers/discover', {
        params: { q: query.trim(), category },
      });
      setServers(data.servers || []);
    } catch {
      toast.error('Failed to load public servers');
    } finally {
      setLoading(false);
    }
  }, [category, query, toast]);

  useEffect(() => {
    fetchPublic();
  }, [fetchPublic]);

  const handleJoin = async (srv) => {
    if (srv.isMember) {
      navigate(`/app/servers/${srv._id}`);
      return;
    }
    try {
      await api.post(`/servers/${srv._id}/join`);
      await loadServers();
      toast.success(`Joined ${srv.name}!`);
      navigate(`/app/servers/${srv._id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not join server');
    }
  };

  return (
    <AppLayout>
      <div className="p-4">
        <div className="cx-card p-4 mb-4">
          <div className="d-flex align-items-center gap-2 text-info small fw-semibold mb-1">
            <Compass size={16} /> Community Directory
          </div>
          <h4 className="fw-bold mb-1">Discover Public Servers</h4>
          <p className="text-secondary small mb-3">
            Find communities in gaming, engineering, music, education, and more.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchPublic();
            }}
            className="d-flex gap-2 flex-wrap"
          >
            <div className="input-group flex-grow-1" style={{ maxWidth: 420 }}>
              <span className="input-group-text cx-input border-end-0">
                <Search size={15} className="text-secondary" />
              </span>
              <input
                type="text"
                className="form-control cx-input border-start-0"
                placeholder="Search communities..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <button type="submit" className="btn cx-btn-gradient">
              Search
            </button>
          </form>

          <div className="d-flex flex-wrap gap-2 mt-3">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                className={`btn btn-sm rounded-pill ${
                  category === c ? 'cx-btn-gradient' : 'btn-outline-secondary'
                }`}
                onClick={() => setCategory(c)}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <Loader label="Discovering communities..." />
        ) : servers.length === 0 ? (
          <div className="cx-card p-5 text-center text-secondary">
            No public servers matched your search. Create one from the left sidebar!
          </div>
        ) : (
          <div className="row g-3">
            {servers.map((srv) => (
              <div key={srv._id} className="col-12 col-md-6 col-xl-4">
                <div className="cx-card cx-card-hover p-4 h-100 d-flex flex-column">
                  <div className="d-flex align-items-center gap-3 mb-3">
                    {srv.icon ? (
                      <img
                        src={resolveMediaUrl(srv.icon)}
                        alt={srv.name}
                        style={{ width: 52, height: 52, borderRadius: 14, objectFit: 'cover' }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 52,
                          height: 52,
                          borderRadius: 14,
                          background: srv.bannerColor || '#6366F1',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          color: '#fff',
                        }}
                      >
                        {getInitials(srv.name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h6 className="fw-bold mb-0 text-truncate">{srv.name}</h6>
                      <span className="badge bg-secondary mt-1">{srv.category}</span>
                    </div>
                  </div>
                  <p className="small text-secondary flex-grow-1">
                    {srv.description || 'Public ConnectX community.'}
                  </p>
                  <div className="d-flex align-items-center justify-content-between pt-2 border-top" style={{ borderColor: 'var(--cx-border)' }}>
                    <span className="small text-secondary">
                      <Users size={14} className="me-1" />
                      {srv.memberCount} member(s)
                    </span>
                    <button
                      type="button"
                      className={`btn btn-sm ${
                        srv.isMember ? 'btn-outline-success' : 'cx-btn-gradient'
                      }`}
                      onClick={() => handleJoin(srv)}
                    >
                      {srv.isMember ? (
                        <>
                          <CheckCircle2 size={14} className="me-1" /> Open
                        </>
                      ) : (
                        'Join Server'
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
