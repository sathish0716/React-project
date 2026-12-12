import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Shield,
  Hash,
  Users,
  Link2,
  ScrollText,
  Settings,
  Trash2,
  Camera,
  UserX,
  Ban,
  Crown,
} from 'lucide-react';
import api from '../services/api';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { useServerData } from '../hooks/useServerData';
import AppLayout from '../layouts/AppLayout';
import ChannelList from '../components/ChannelList';
import Loader from '../components/Loader';
import Avatar from '../components/Avatar';
import { formatRelativeDate } from '../utils/format';

const PERM_LABELS = [
  ['manageServer', 'Manage Server'],
  ['manageChannels', 'Manage Channels'],
  ['manageRoles', 'Manage Roles'],
  ['kickMembers', 'Kick Members'],
  ['banMembers', 'Ban Members'],
  ['manageMessages', 'Moderate Messages'],
  ['createInvites', 'Create Invites'],
  ['sendMessages', 'Send Messages'],
  ['connectVoice', 'Connect Voice'],
  ['streamVideo', 'Stream Video'],
  ['viewAuditLog', 'View Audit Log'],
];

export default function ServerAdminPage() {
  const { serverId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { loadServers } = useApp();
  const { server, roles, permissions, isOwner, voiceSessions, loading, refreshServer } =
    useServerData(serverId);

  const [tab, setTab] = useState('general');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('General');
  const [isPublic, setIsPublic] = useState(true);
  const [bannerColor, setBannerColor] = useState('#6366F1');

  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleColor, setNewRoleColor] = useState('#38BDF8');
  const [selectedRole, setSelectedRole] = useState(null);

  const [newChName, setNewChName] = useState('');
  const [newChType, setNewChType] = useState('text');
  const [editingChId, setEditingChId] = useState(null);
  const [editingChName, setEditingChName] = useState('');

  const [invites, setInvites] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  useEffect(() => {
    if (server) {
      setName(server.name || '');
      setDescription(server.description || '');
      setCategory(server.category || 'General');
      setIsPublic(Boolean(server.isPublic));
      setBannerColor(server.bannerColor || '#6366F1');
    }
  }, [server]);

  const loadInvites = useCallback(async () => {
    try {
      const { data } = await api.get(`/servers/${serverId}/invites`);
      setInvites(data.invites || []);
    } catch {
      // ignore if lacking permission
    }
  }, [serverId]);

  const loadAuditLogs = useCallback(async () => {
    try {
      const { data } = await api.get(`/servers/${serverId}/audit-logs`);
      setAuditLogs(data.logs || []);
    } catch {
      // ignore if lacking permission
    }
  }, [serverId]);

  useEffect(() => {
    if (tab === 'invites') loadInvites();
    if (tab === 'audit') loadAuditLogs();
  }, [tab, loadInvites, loadAuditLogs]);

  if (loading || !server) {
    return (
      <AppLayout>
        <Loader label="Loading server administration..." />
      </AppLayout>
    );
  }

  const saveGeneral = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/servers/${serverId}`, { name, description, category, isPublic, bannerColor });
      await Promise.all([refreshServer(), loadServers()]);
      toast.success('Server settings updated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Permission denied');
    }
  };

  const uploadIcon = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('icon', file);
    try {
      await api.put(`/servers/${serverId}/icon`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await Promise.all([refreshServer(), loadServers()]);
      toast.success('Server icon updated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Upload failed');
    }
  };

  const handleDeleteServer = async () => {
    if (!window.confirm(`Permanently delete "${server.name}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/servers/${serverId}`);
      await loadServers();
      toast.info('Server deleted');
      navigate('/app');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Only owner can delete server');
    }
  };

  const handleCreateChannel = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/servers/${serverId}/channels`, { name: newChName, type: newChType });
      setNewChName('');
      await refreshServer();
      toast.success('Channel created');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed');
    }
  };

  const handleSaveChannelEdit = async (chId) => {
    try {
      await api.put(`/channels/${chId}`, { name: editingChName });
      setEditingChId(null);
      await refreshServer();
      toast.success('Channel renamed');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed');
    }
  };

  const handleDeleteChannel = async (chId) => {
    try {
      await api.delete(`/channels/${chId}`);
      await refreshServer();
      toast.info('Channel deleted');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed');
    }
  };

  const handleCreateRole = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post(`/servers/${serverId}/roles`, {
        name: newRoleName,
        color: newRoleColor,
        position: 30,
      });
      setNewRoleName('');
      await refreshServer();
      setSelectedRole(data.role);
      toast.success('Role created');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed');
    }
  };

  const toggleRolePerm = async (role, permKey) => {
    const updatedPerms = { ...role.permissions, [permKey]: !role.permissions?.[permKey] };
    try {
      const { data } = await api.put(`/servers/${serverId}/roles/${role._id}`, {
        permissions: updatedPerms,
      });
      setSelectedRole(data.role);
      await refreshServer();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot edit role');
    }
  };

  const handleAssignRole = async (memberUserId, roleId, hasRole) => {
    const member = server.members.find((m) => m.user?._id === memberUserId);
    const currentIds = (member?.roles || []).map((r) => r._id || r);
    const nextIds = hasRole
      ? currentIds.filter((id) => id !== roleId)
      : [...new Set([...currentIds, roleId])];

    try {
      await api.put(`/servers/${serverId}/members/${memberUserId}/roles`, { roleIds: nextIds });
      await refreshServer();
      toast.success('Member roles updated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Permission denied');
    }
  };

  const handleKick = async (uid) => {
    try {
      await api.post(`/servers/${serverId}/members/${uid}/kick`);
      await refreshServer();
      toast.info('Member kicked');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot kick member');
    }
  };

  const handleBan = async (uid) => {
    const reason = window.prompt('Ban reason (optional):') || '';
    try {
      await api.post(`/servers/${serverId}/members/${uid}/ban`, { reason });
      await refreshServer();
      toast.warning('Member banned');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot ban member');
    }
  };

  const handleUnban = async (uid) => {
    try {
      await api.delete(`/servers/${serverId}/bans/${uid}`);
      await refreshServer();
      toast.success('Member unbanned');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed');
    }
  };

  const handleTransferOwnership = async (uid) => {
    if (!window.confirm('Transfer server ownership to this member?')) return;
    try {
      await api.post(`/servers/${serverId}/transfer-ownership`, { targetUserId: uid });
      await refreshServer();
      toast.success('Ownership transferred');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed');
    }
  };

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
    >
      <div className="p-4 mx-auto" style={{ maxWidth: 1050 }}>
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
          <h4 className="fw-bold mb-0 d-flex align-items-center gap-2">
            <Shield size={22} className="text-info" />
            {server.name} — Administration
          </h4>
          <div className="btn-group flex-wrap">
            {[
              { id: 'general', label: 'Overview', icon: <Settings size={14} /> },
              { id: 'channels', label: 'Channels', icon: <Hash size={14} /> },
              { id: 'roles', label: 'Roles', icon: <Shield size={14} /> },
              { id: 'members', label: 'Members & Bans', icon: <Users size={14} /> },
              { id: 'invites', label: 'Invites', icon: <Link2 size={14} /> },
              { id: 'audit', label: 'Audit Log', icon: <ScrollText size={14} /> },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                className={`btn btn-sm d-flex align-items-center gap-1 ${
                  tab === t.id ? 'cx-btn-gradient' : 'btn-outline-secondary'
                }`}
                onClick={() => setTab(t.id)}
              >
                {t.icon} {t.label}
              </button>
            ))}
          </div>
        </div>

        {tab === 'general' && (
          <div className="cx-card p-4">
            <div className="d-flex align-items-center justify-content-between mb-4 flex-wrap gap-3">
              <div>
                <h6 className="fw-bold mb-1">Server Identity</h6>
                <div className="small text-secondary">Customize your server appearance and discovery.</div>
              </div>
              <label className="btn btn-sm btn-outline-info mb-0 cursor-pointer">
                <Camera size={15} className="me-1" /> Upload Icon
                <input type="file" accept="image/*" className="d-none" onChange={uploadIcon} />
              </label>
            </div>
            <form onSubmit={saveGeneral} className="row g-3">
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Server Name</label>
                <input
                  type="text"
                  className="form-control cx-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Category</label>
                <select
                  className="form-select cx-input"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {['General', 'Gaming', 'Technology', 'Education', 'Creative', 'Music', 'Community'].map(
                    (c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div className="col-md-2">
                <label className="form-label small fw-semibold">Color</label>
                <input
                  type="color"
                  className="form-control form-control-color cx-input w-100"
                  value={bannerColor}
                  onChange={(e) => setBannerColor(e.target.value)}
                />
              </div>
              <div className="col-12">
                <label className="form-label small fw-semibold">Description</label>
                <textarea
                  className="form-control cx-input"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="col-12">
                <div className="form-check form-switch">
                  <input
                    type="checkbox"
                    className="form-check-input"
                    id="srvAdminPublic"
                    checked={isPublic}
                    onChange={(e) => setIsPublic(e.target.checked)}
                  />
                  <label className="form-check-label small" htmlFor="srvAdminPublic">
                    List server in public discovery directory
                  </label>
                </div>
              </div>
              <div className="col-12 d-flex justify-content-between pt-2">
                <button type="submit" className="btn cx-btn-gradient px-4">
                  Save Changes
                </button>
                {isOwner && (
                  <button
                    type="button"
                    className="btn btn-outline-danger"
                    onClick={handleDeleteServer}
                  >
                    <Trash2 size={15} className="me-1" /> Delete Server
                  </button>
                )}
              </div>
            </form>
          </div>
        )}

        {tab === 'channels' && (
          <div className="cx-card p-4">
            <h6 className="fw-bold mb-3">Manage Channels</h6>
            <form onSubmit={handleCreateChannel} className="d-flex gap-2 mb-4 flex-wrap">
              <input
                type="text"
                className="form-control cx-input"
                style={{ maxWidth: 260 }}
                placeholder="New channel name"
                value={newChName}
                onChange={(e) => setNewChName(e.target.value)}
                required
              />
              <select
                className="form-select cx-input"
                style={{ maxWidth: 160 }}
                value={newChType}
                onChange={(e) => setNewChType(e.target.value)}
              >
                <option value="text">Text</option>
                <option value="voice">Voice</option>
                <option value="video">Video</option>
              </select>
              <button type="submit" className="btn cx-btn-gradient">
                Add Channel
              </button>
            </form>

            <div className="d-flex flex-column gap-2">
              {(server.channels || []).map((ch) => (
                <div
                  key={ch._id}
                  className="p-2 px-3 rounded cx-input d-flex align-items-center justify-content-between gap-2"
                >
                  {editingChId === ch._id ? (
                    <div className="d-flex gap-2 flex-grow-1">
                      <input
                        type="text"
                        className="form-control form-control-sm cx-input"
                        value={editingChName}
                        onChange={(e) => setEditingChName(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-success"
                        onClick={() => handleSaveChannelEdit(ch._id)}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        onClick={() => setEditingChId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <span className="fw-semibold">#{ch.name}</span>
                        <span className="badge bg-secondary ms-2 text-uppercase">{ch.type}</span>
                      </div>
                      <div className="d-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-light"
                          onClick={() => {
                            setEditingChId(ch._id);
                            setEditingChName(ch.name);
                          }}
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleDeleteChannel(ch._id)}
                        >
                          Delete
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'roles' && (
          <div className="row g-3">
            <div className="col-md-5">
              <div className="cx-card p-3">
                <h6 className="fw-bold mb-3">Server Roles</h6>
                <form onSubmit={handleCreateRole} className="d-flex gap-2 mb-3">
                  <input
                    type="text"
                    className="form-control form-control-sm cx-input"
                    placeholder="New role name"
                    value={newRoleName}
                    onChange={(e) => setNewRoleName(e.target.value)}
                    required
                  />
                  <input
                    type="color"
                    className="form-control form-control-color cx-input"
                    value={newRoleColor}
                    onChange={(e) => setNewRoleColor(e.target.value)}
                  />
                  <button type="submit" className="btn btn-sm cx-btn-gradient">
                    Create
                  </button>
                </form>

                <div className="d-flex flex-column gap-1">
                  {roles.map((r) => (
                    <div
                      key={r._id}
                      className={`cx-nav-item mx-0 justify-content-between ${
                        selectedRole?._id === r._id ? 'active' : ''
                      }`}
                      onClick={() => setSelectedRole(r)}
                    >
                      <div className="d-flex align-items-center gap-2">
                        <span
                          className="rounded-circle d-inline-block"
                          style={{ width: 10, height: 10, background: r.color }}
                        />
                        <span>{r.name}</span>
                      </div>
                      {!r.isSystem && (
                        <button
                          type="button"
                          className="btn btn-link btn-sm text-danger p-0"
                          onClick={async (e) => {
                            e.stopPropagation();
                            await api.delete(`/servers/${serverId}/roles/${r._id}`);
                            if (selectedRole?._id === r._id) setSelectedRole(null);
                            await refreshServer();
                            toast.info('Role deleted');
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="col-md-7">
              <div className="cx-card p-4">
                {selectedRole ? (
                  <>
                    <h6 className="fw-bold mb-3" style={{ color: selectedRole.color }}>
                      Permissions for {selectedRole.name}
                    </h6>
                    <div className="d-flex flex-column gap-2">
                      {PERM_LABELS.map(([key, label]) => (
                        <div key={key} className="form-check form-switch">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            id={`perm-${key}`}
                            disabled={selectedRole.name === 'Owner'}
                            checked={Boolean(selectedRole.permissions?.[key])}
                            onChange={() => toggleRolePerm(selectedRole, key)}
                          />
                          <label className="form-check-label small" htmlFor={`perm-${key}`}>
                            {label}
                          </label>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="text-secondary small">Select a role on the left to configure permissions.</div>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'members' && (
          <div className="cx-card p-4 d-flex flex-column gap-4">
            <div>
              <h6 className="fw-bold mb-3">Members ({server.members?.length || 0})</h6>
              <div className="d-flex flex-column gap-2">
                {(server.members || []).map((m) => {
                  const u = m.user;
                  if (!u) return null;
                  const memberIsOwner = server.owner === u._id;
                  const memberRoleIds = (m.roles || []).map((r) => r._id || r);
                  return (
                    <div
                      key={u._id}
                      className="p-3 rounded cx-input d-flex flex-wrap align-items-center justify-content-between gap-2"
                    >
                      <div className="d-flex align-items-center gap-2">
                        <Avatar user={u} size={36} />
                        <div>
                          <div className="fw-semibold small d-flex align-items-center gap-1">
                            {u.displayName || u.username}
                            {memberIsOwner && <Crown size={14} className="text-warning" />}
                          </div>
                          <div className="d-flex flex-wrap gap-1 mt-1">
                            {roles
                              .filter((r) => r.name !== 'Owner')
                              .map((r) => {
                                const assigned = memberRoleIds.includes(r._id);
                                return (
                                  <button
                                    key={r._id}
                                    type="button"
                                    className={`badge border ${
                                      assigned ? 'bg-primary text-white' : 'bg-transparent text-secondary'
                                    }`}
                                    style={{ borderColor: r.color }}
                                    onClick={() => handleAssignRole(u._id, r._id, assigned)}
                                  >
                                    {r.name}
                                  </button>
                                );
                              })}
                          </div>
                        </div>
                      </div>

                      {!memberIsOwner && (
                        <div className="d-flex gap-1">
                          {isOwner && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-warning"
                              title="Transfer Ownership"
                              onClick={() => handleTransferOwnership(u._id)}
                            >
                              <Crown size={14} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            title="Kick"
                            onClick={() => handleKick(u._id)}
                          >
                            <UserX size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            title="Ban"
                            onClick={() => handleBan(u._id)}
                          >
                            <Ban size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {server.bans && server.bans.length > 0 && (
              <div>
                <h6 className="fw-bold text-danger mb-2">Banned Users</h6>
                {server.bans.map((b) => (
                  <div
                    key={b.user?._id || b.user}
                    className="p-2 px-3 rounded cx-input d-flex justify-content-between align-items-center mb-2"
                  >
                    <span className="small">
                      {b.user?.username || b.user} {b.reason ? `— ${b.reason}` : ''}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-light"
                      onClick={() => handleUnban(b.user?._id || b.user)}
                    >
                      Unban
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'invites' && (
          <div className="cx-card p-4">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Active Invitations</h6>
              <button
                type="button"
                className="btn btn-sm cx-btn-gradient"
                onClick={async () => {
                  await api.post(`/servers/${serverId}/invites`, { expiresInHours: 24 });
                  await loadInvites();
                  toast.success('Invite generated');
                }}
              >
                Generate 24h Invite
              </button>
            </div>
            {invites.length === 0 ? (
              <div className="small text-secondary">No active invites.</div>
            ) : (
              invites.map((inv) => (
                <div
                  key={inv._id}
                  className="p-2 px-3 rounded cx-input d-flex justify-content-between align-items-center mb-2"
                >
                  <div>
                    <code className="text-info">{inv.code}</code>
                    <span className="small text-secondary ms-3">
                      Uses: {inv.uses}
                      {inv.maxUses ? `/${inv.maxUses}` : ''}
                    </span>
                  </div>
                  <div className="d-flex gap-2">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-light"
                      onClick={() => {
                        navigator.clipboard.writeText(`${window.location.origin}/invite/${inv.code}`);
                        toast.success('Copied!');
                      }}
                    >
                      Copy Link
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={async () => {
                        await api.delete(`/servers/${serverId}/invites/${inv._id}`);
                        await loadInvites();
                        toast.info('Invite revoked');
                      }}
                    >
                      Revoke
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'audit' && (
          <div className="cx-card p-4">
            <h6 className="fw-bold mb-3">Server Audit Log</h6>
            {auditLogs.length === 0 ? (
              <div className="small text-secondary">No audit entries recorded yet.</div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {auditLogs.map((log) => (
                  <div
                    key={log._id}
                    className="p-2 px-3 rounded cx-input d-flex justify-content-between align-items-center small"
                  >
                    <div>
                      <strong>{log.actor?.username}</strong>{' '}
                      <span className="badge bg-secondary mx-1">{log.action}</span>{' '}
                      <span>{log.targetLabel}</span>
                    </div>
                    <span className="text-secondary">{formatRelativeDate(log.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
