import { Link, useParams } from 'react-router-dom';
import { Hash, Volume2, Video, Shield, Users } from 'lucide-react';
import { useServerData } from '../hooks/useServerData';
import AppLayout from '../layouts/AppLayout';
import ChannelList from '../components/ChannelList';
import MemberListSidebar from '../components/MemberListSidebar';
import Loader from '../components/Loader';
import { getInitials, resolveMediaUrl } from '../utils/format';

export default function ServerDashboardPage() {
  const { serverId } = useParams();
  const { server, permissions, isOwner, voiceSessions, loading, error, refreshServer } =
    useServerData(serverId);

  if (loading) {
    return (
      <AppLayout>
        <Loader label="Loading server..." />
      </AppLayout>
    );
  }

  if (error || !server) {
    return (
      <AppLayout>
        <div className="p-5 text-center">
          <h5 className="text-danger">{error || 'Server not found'}</h5>
          <Link to="/app" className="btn cx-btn-gradient mt-3">
            Return Home
          </Link>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout
      customSidebar={
        <ChannelList
          server={server}
          permissions={permissions}
          isOwner={isOwner}
          voiceSessions={voiceSessions}
          onRefreshServer={refreshServer}
        />
      }
      rightPanel={<MemberListSidebar server={server} />}
    >
      <div className="p-4">
        <div
          className="cx-card p-4 mb-4 d-flex flex-wrap align-items-center justify-content-between gap-3"
          style={{
            background: `linear-gradient(135deg, ${server.bannerColor || '#6366F1'}30, var(--cx-bg-elevated))`,
          }}
        >
          <div className="d-flex align-items-center gap-3">
            {server.icon ? (
              <img
                src={resolveMediaUrl(server.icon)}
                alt={server.name}
                style={{ width: 64, height: 64, borderRadius: 16, objectFit: 'cover' }}
              />
            ) : (
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 16,
                  background: server.bannerColor || '#6366F1',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.4rem',
                  fontWeight: 800,
                  color: '#fff',
                }}
              >
                {getInitials(server.name)}
              </div>
            )}
            <div>
              <h4 className="fw-bold mb-1">{server.name}</h4>
              <p className="text-secondary small mb-1">
                {server.description || 'Welcome to the server! Pick a channel to start chatting.'}
              </p>
              <span className="badge bg-secondary me-2">{server.category}</span>
              <span className="badge bg-info bg-opacity-25 text-info">
                <Users size={12} className="me-1" />
                {server.members?.length || 0} members
              </span>
            </div>
          </div>

          {(isOwner || permissions.manageServer || permissions.manageRoles) && (
            <Link to={`/app/servers/${server._id}/admin`} className="btn cx-btn-gradient">
              <Shield size={16} className="me-1" /> Admin Console
            </Link>
          )}
        </div>

        <h6 className="fw-bold mb-3">Channels</h6>
        <div className="row g-3">
          {(server.channels || []).map((ch) => {
            const path =
              ch.type === 'voice'
                ? `/app/servers/${server._id}/voice/${ch._id}`
                : ch.type === 'video'
                  ? `/app/servers/${server._id}/video/${ch._id}`
                  : `/app/servers/${server._id}/channels/${ch._id}`;
            const icon =
              ch.type === 'voice' ? (
                <Volume2 size={18} className="text-success" />
              ) : ch.type === 'video' ? (
                <Video size={18} className="text-info" />
              ) : (
                <Hash size={18} className="text-primary" />
              );

            return (
              <div key={ch._id} className="col-12 col-md-6">
                <Link to={path} className="cx-card cx-card-hover p-3 d-block text-decoration-none" style={{ color: 'var(--cx-text)' }}>
                  <div className="d-flex align-items-center gap-2 fw-semibold mb-1">
                    {icon}
                    <span>{ch.name}</span>
                    <span className="badge bg-secondary ms-auto text-uppercase" style={{ fontSize: '0.68rem' }}>
                      {ch.type}
                    </span>
                  </div>
                  <div className="small text-secondary text-truncate">
                    {ch.topic || `Open ${ch.type} channel`}
                  </div>
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </AppLayout>
  );
}
