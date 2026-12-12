import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Compass, Plus, Bell, Settings } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getInitials, resolveMediaUrl } from '../utils/format';
import CreateServerModal from './CreateServerModal';
import BrandLogo from './BrandLogo';

export default function ServerList() {
  const { servers, unreadNotifications, setMobileDrawerOpen } = useApp();
  const [showCreate, setShowCreate] = useState(false);
  const navigate = useNavigate();

  return (
    <>
      <aside className="cx-server-rail" aria-label="Servers">
        {/* ConnectX Logo / Home Dashboard */}
        <NavLink
          to="/app"
          end
          className={({ isActive }) => `cx-rail-item ${isActive ? 'active' : ''}`}
          title="ConnectX Home"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <BrandLogo size={32} showText={false} />
        </NavLink>

        <div className="cx-rail-divider" />

        {/* Joined Servers */}
        <div className="d-flex flex-column align-items-center gap-2 flex-grow-1 w-100 overflow-y-auto px-1">
          {servers.map((srv) => (
            <NavLink
              key={srv._id}
              to={`/app/servers/${srv._id}`}
              className={({ isActive }) => `cx-rail-item ${isActive ? 'active' : ''}`}
              title={srv.name}
              onClick={() => setMobileDrawerOpen(false)}
              style={
                !srv.icon && srv.bannerColor
                  ? { borderColor: `${srv.bannerColor}55` }
                  : undefined
              }
            >
              {srv.icon ? (
                <img
                  src={resolveMediaUrl(srv.icon)}
                  alt={srv.name}
                  className="w-100 h-100 object-fit-cover"
                />
              ) : (
                <span className="small">{getInitials(srv.name)}</span>
              )}
            </NavLink>
          ))}

          {/* Create / Join Server */}
          <button
            type="button"
            className="cx-rail-item cx-rail-action"
            title="Create or Join Server"
            onClick={() => setShowCreate(true)}
          >
            <Plus size={22} />
          </button>

          {/* Discover Servers */}
          <NavLink
            to="/app/discover"
            className={({ isActive }) => `cx-rail-item ${isActive ? 'active' : ''}`}
            title="Discover Public Servers"
            onClick={() => setMobileDrawerOpen(false)}
          >
            <Compass size={21} />
          </NavLink>
        </div>

        <div className="cx-rail-divider" />

        {/* Notifications */}
        <NavLink
          to="/app/notifications"
          className={({ isActive }) => `cx-rail-item position-relative ${isActive ? 'active' : ''}`}
          title="Notifications"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <Bell size={20} />
          {unreadNotifications > 0 && (
            <span
              className="position-absolute badge rounded-pill bg-danger"
              style={{ top: 2, right: 2, fontSize: '0.65rem' }}
            >
              {unreadNotifications > 99 ? '99+' : unreadNotifications}
            </span>
          )}
        </NavLink>

        {/* Settings */}
        <button
          type="button"
          className="cx-rail-item"
          title="User Settings"
          onClick={() => {
            setMobileDrawerOpen(false);
            navigate('/app/settings');
          }}
        >
          <Settings size={20} />
        </button>
      </aside>

      <CreateServerModal isOpen={showCreate} onClose={() => setShowCreate(false)} />
    </>
  );
}
