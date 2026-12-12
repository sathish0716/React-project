import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Settings, User, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../services/api';
import Avatar from './Avatar';

export default function UserProfile() {
  const { user, updateUserLocal, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  if (!user) return null;

  const setStatus = async (status) => {
    try {
      const { data } = await api.put('/users/profile', { status });
      updateUserLocal(data.user);
      setMenuOpen(false);
    } catch {
      toast.error('Failed to update status');
    }
  };

  return (
    <div
      className="p-2 border-top position-relative d-flex align-items-center gap-2"
      style={{ borderColor: 'var(--cx-border)', background: 'var(--cx-bg-rail)' }}
    >
      <button
        type="button"
        className="btn btn-link text-decoration-none p-1 d-flex align-items-center gap-2 flex-grow-1 text-start overflow-hidden"
        onClick={() => setMenuOpen((o) => !o)}
      >
        <Avatar user={user} size={34} />
        <div className="overflow-hidden">
          <div className="fw-semibold small text-truncate" style={{ color: 'var(--cx-text)' }}>
            {user.displayName || user.username}
          </div>
          <div className="text-secondary text-truncate" style={{ fontSize: '0.72rem' }}>
            {user.customStatus || `@${user.username}`}
          </div>
        </div>
      </button>

      <button
        type="button"
        className="btn btn-sm btn-outline-secondary border-0"
        title="Profile"
        onClick={() => navigate(`/app/profile/${user._id}`)}
      >
        <User size={16} />
      </button>
      <button
        type="button"
        className="btn btn-sm btn-outline-secondary border-0"
        title="Settings"
        onClick={() => navigate('/app/settings')}
      >
        <Settings size={16} />
      </button>

      {menuOpen && (
        <div
          className="cx-card p-2 position-absolute shadow-lg"
          style={{ bottom: '100%', left: 8, right: 8, marginBottom: 6, zIndex: 1200 }}
        >
          <div className="small fw-bold text-secondary px-2 py-1">Set Status</div>
          {[
            { key: 'online', label: 'Online', cls: 'bg-success' },
            { key: 'idle', label: 'Idle', cls: 'bg-warning' },
            { key: 'dnd', label: 'Do Not Disturb', cls: 'bg-danger' },
            { key: 'offline', label: 'Invisible', cls: 'bg-secondary' },
          ].map((s) => (
            <button
              key={s.key}
              type="button"
              className="btn btn-sm w-100 text-start d-flex align-items-center gap-2 cx-nav-item mx-0"
              onClick={() => setStatus(s.key)}
            >
              <span className={`rounded-circle d-inline-block ${s.cls}`} style={{ width: 9, height: 9 }} />
              <span className="small">{s.label}</span>
            </button>
          ))}
          <hr className="my-1" style={{ borderColor: 'var(--cx-border)' }} />
          <button
            type="button"
            className="btn btn-sm w-100 text-start text-danger d-flex align-items-center gap-2 cx-nav-item mx-0"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
          >
            <LogOut size={14} />
            <span className="small">Log Out</span>
          </button>
        </div>
      )}
    </div>
  );
}
