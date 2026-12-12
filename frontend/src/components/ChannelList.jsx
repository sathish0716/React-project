import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Hash,
  Volume2,
  Video,
  Plus,
  Settings,
  UserPlus,
  Shield,
  LogOut,
  Lock,
} from 'lucide-react';
import api from '../services/api';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import Modal from './Modal';
import UserProfile from './UserProfile';
import Avatar from './Avatar';

export default function ChannelList({
  server,
  permissions = {},
  isOwner = false,
  voiceSessions = [],
  onRefreshServer,
}) {
  const { loadServers, setMobileDrawerOpen } = useApp();
  const toast = useToast();
  const navigate = useNavigate();

  const [showCreateCh, setShowCreateCh] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [chName, setChName] = useState('');
  const [chType, setChType] = useState('text');
  const [chTopic, setChTopic] = useState('');
  const [chPrivate, setChPrivate] = useState(false);
  const [inviteInfo, setInviteInfo] = useState(null);
  const [expiresInHours, setExpiresInHours] = useState('24');

  if (!server) return null;

  const canManageChannels = isOwner || permissions.manageChannels;
  const canCreateInvites = isOwner || permissions.createInvites || permissions.manageServer;
  const canAdmin =
    isOwner ||
    permissions.manageServer ||
    permissions.manageRoles ||
    permissions.kickMembers ||
    permissions.banMembers ||
    permissions.viewAuditLog;

  const textChannels = (server.channels || []).filter((c) => c.type === 'text');
  const voiceChannels = (server.channels || []).filter((c) => c.type === 'voice');
  const videoChannels = (server.channels || []).filter((c) => c.type === 'video');

  const handleCreateChannel = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post(`/servers/${server._id}/channels`, {
        name: chName,
        type: chType,
        topic: chTopic,
        isPrivate: chPrivate,
      });
      setChName('');
      setChTopic('');
      setShowCreateCh(false);
      await onRefreshServer();
      toast.success(`Created #${data.channel.name}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create channel');
    }
  };

  const handleGenerateInvite = async () => {
    try {
      const { data } = await api.post(`/servers/${server._id}/invites`, {
        expiresInHours: Number(expiresInHours),
      });
      setInviteInfo(data.invite);
      setShowInviteModal(true);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate invite');
    }
  };

  const handleLeaveServer = async () => {
    if (!window.confirm(`Leave ${server.name}?`)) return;
    try {
      await api.post(`/servers/${server._id}/leave`);
      await loadServers();
      toast.info(`Left ${server.name}`);
      navigate('/app');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to leave server');
    }
  };

  const renderVoiceParticipants = (channelId) => {
    const sess = voiceSessions.find((s) => s.channel === channelId);
    if (!sess || !sess.participants?.length) return null;
    return (
      <div className="ps-4 pe-2 pb-1 d-flex flex-column gap-1">
        {sess.participants.map((p) => (
          <div key={p.user?._id} className="d-flex align-items-center gap-2 py-1 small text-secondary">
            <Avatar user={p.user} size={20} showStatus={false} />
            <span className="text-truncate">{p.user?.displayName || p.user?.username}</span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <aside className="cx-channel-sidebar">
      {/* Server Header */}
      <div
        className="p-3 border-bottom d-flex align-items-center justify-content-between"
        style={{ borderColor: 'var(--cx-border)' }}
      >
        <div
          className="fw-bold text-truncate cursor-pointer"
          onClick={() => navigate(`/app/servers/${server._id}`)}
          title={server.name}
        >
          {server.name}
        </div>
        <div className="d-flex align-items-center gap-1">
          {canCreateInvites && (
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary border-0"
              title="Invite People"
              onClick={handleGenerateInvite}
            >
              <UserPlus size={16} />
            </button>
          )}
          {canAdmin && (
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary border-0"
              title="Server Administration"
              onClick={() => {
                setMobileDrawerOpen(false);
                navigate(`/app/servers/${server._id}/admin`);
              }}
            >
              <Shield size={16} />
            </button>
          )}
          {!isOwner && (
            <button
              type="button"
              className="btn btn-sm btn-outline-danger border-0"
              title="Leave Server"
              onClick={handleLeaveServer}
            >
              <LogOut size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Channels */}
      <div className="flex-grow-1 overflow-y-auto py-2">
        <div className="d-flex align-items-center justify-content-between px-3 mt-1 mb-1">
          <span className="text-uppercase fw-bold text-secondary" style={{ fontSize: '0.72rem' }}>
            Text Channels
          </span>
          {canManageChannels && (
            <button
              type="button"
              className="btn btn-link btn-sm p-0 text-secondary"
              onClick={() => {
                setChType('text');
                setShowCreateCh(true);
              }}
              title="Create Channel"
            >
              <Plus size={15} />
            </button>
          )}
        </div>
        {textChannels.map((ch) => (
          <NavLink
            key={ch._id}
            to={`/app/servers/${server._id}/channels/${ch._id}`}
            className={({ isActive }) => `cx-nav-item ${isActive ? 'active' : ''}`}
            onClick={() => setMobileDrawerOpen(false)}
          >
            {ch.isPrivate ? <Lock size={15} /> : <Hash size={16} />}
            <span className="text-truncate">{ch.name}</span>
          </NavLink>
        ))}

        <div className="d-flex align-items-center justify-content-between px-3 mt-3 mb-1">
          <span className="text-uppercase fw-bold text-secondary" style={{ fontSize: '0.72rem' }}>
            Voice Channels
          </span>
          {canManageChannels && (
            <button
              type="button"
              className="btn btn-link btn-sm p-0 text-secondary"
              onClick={() => {
                setChType('voice');
                setShowCreateCh(true);
              }}
              title="Create Voice Channel"
            >
              <Plus size={15} />
            </button>
          )}
        </div>
        {voiceChannels.map((ch) => (
          <div key={ch._id}>
            <NavLink
              to={`/app/servers/${server._id}/voice/${ch._id}`}
              className={({ isActive }) => `cx-nav-item ${isActive ? 'active' : ''}`}
              onClick={() => setMobileDrawerOpen(false)}
            >
              <Volume2 size={16} />
              <span className="text-truncate">{ch.name}</span>
            </NavLink>
            {renderVoiceParticipants(ch._id)}
          </div>
        ))}

        <div className="d-flex align-items-center justify-content-between px-3 mt-3 mb-1">
          <span className="text-uppercase fw-bold text-secondary" style={{ fontSize: '0.72rem' }}>
            Video Rooms
          </span>
          {canManageChannels && (
            <button
              type="button"
              className="btn btn-link btn-sm p-0 text-secondary"
              onClick={() => {
                setChType('video');
                setShowCreateCh(true);
              }}
              title="Create Video Room"
            >
              <Plus size={15} />
            </button>
          )}
        </div>
        {videoChannels.map((ch) => (
          <div key={ch._id}>
            <NavLink
              to={`/app/servers/${server._id}/video/${ch._id}`}
              className={({ isActive }) => `cx-nav-item ${isActive ? 'active' : ''}`}
              onClick={() => setMobileDrawerOpen(false)}
            >
              <Video size={16} />
              <span className="text-truncate">{ch.name}</span>
            </NavLink>
            {renderVoiceParticipants(ch._id)}
          </div>
        ))}

        {canAdmin && (
          <div className="px-2 mt-3">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary w-100 d-flex align-items-center justify-content-center gap-2"
              onClick={() => {
                setMobileDrawerOpen(false);
                navigate(`/app/servers/${server._id}/admin`);
              }}
            >
              <Settings size={14} />
              Server Admin & Roles
            </button>
          </div>
        )}
      </div>

      <UserProfile />

      {/* Create Channel Modal */}
      <Modal
        isOpen={showCreateCh}
        onClose={() => setShowCreateCh(false)}
        title="Create Channel"
      >
        <form onSubmit={handleCreateChannel} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">Channel Type</label>
            <select
              className="form-select cx-input"
              value={chType}
              onChange={(e) => setChType(e.target.value)}
            >
              <option value="text">Text Channel</option>
              <option value="voice">Voice Channel</option>
              <option value="video">Video Room</option>
            </select>
          </div>
          <div>
            <label className="form-label small fw-semibold">Channel Name</label>
            <input
              type="text"
              className="form-control cx-input"
              placeholder="e.g. announcements"
              value={chName}
              onChange={(e) => setChName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="form-label small fw-semibold">Topic (Optional)</label>
            <input
              type="text"
              className="form-control cx-input"
              placeholder="Channel description"
              value={chTopic}
              onChange={(e) => setChTopic(e.target.value)}
            />
          </div>
          <div className="form-check form-switch">
            <input
              type="checkbox"
              className="form-check-input"
              id="chPrivateSwitch"
              checked={chPrivate}
              onChange={(e) => setChPrivate(e.target.checked)}
            />
            <label className="form-check-label small" htmlFor="chPrivateSwitch">
              Private Channel (Admin/Role-restricted)
            </label>
          </div>
          <button type="submit" className="btn cx-btn-gradient">
            Create Channel
          </button>
        </form>
      </Modal>

      {/* Invite Modal */}
      <Modal
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        title={`Invite Friends to ${server.name}`}
      >
        <div className="d-flex flex-column gap-3">
          <div className="d-flex align-items-center gap-2">
            <label className="small text-secondary text-nowrap">Expiry:</label>
            <select
              className="form-select form-select-sm cx-input"
              value={expiresInHours}
              onChange={(e) => setExpiresInHours(e.target.value)}
            >
              <option value="1">1 hour</option>
              <option value="24">24 hours</option>
              <option value="168">7 days</option>
              <option value="0">Never expire</option>
            </select>
            <button type="button" className="btn btn-sm cx-btn-gradient" onClick={handleGenerateInvite}>
              New Link
            </button>
          </div>

          {inviteInfo && (
            <div className="p-3 rounded cx-input">
              <div className="small text-secondary mb-1">Share this invite code or URL:</div>
              <div className="d-flex align-items-center gap-2">
                <input
                  type="text"
                  readOnly
                  className="form-control form-control-sm cx-input font-monospace"
                  value={`${window.location.origin}/invite/${inviteInfo.code}`}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    navigator.clipboard.writeText(`${window.location.origin}/invite/${inviteInfo.code}`);
                    toast.success('Invite link copied!');
                  }}
                >
                  Copy
                </button>
              </div>
              <div className="small text-secondary mt-2">
                Code: <code className="text-info">{inviteInfo.code}</code>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </aside>
  );
}
