import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, KeyRound, Shield, Bell, Palette, Ban, LogOut } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import Avatar from './Avatar';

export default function SettingsPanel() {
  const { user, updateUserLocal, logout } = useAuth();
  const { friendsData, loadFriends } = useApp();
  const toast = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState('profile');
  const [username, setUsername] = useState(user?.username || '');
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [customStatus, setCustomStatus] = useState(user?.customStatus || '');
  const [bannerColor, setBannerColor] = useState(user?.bannerColor || '#6366F1');
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [privacy, setPrivacy] = useState(
    user?.privacySettings || {
      allowDMsFromNonFriends: true,
      showOnlineStatus: true,
      showLastSeen: true,
    }
  );
  const [notifPrefs, setNotifPrefs] = useState(
    user?.notificationSettings || {
      soundEnabled: true,
      desktopNotifications: true,
      dmNotifications: true,
      mentionNotifications: true,
      callNotifications: true,
    }
  );
  const [appearance, setAppearance] = useState(
    user?.appearanceSettings || {
      theme: 'dark',
      compactMode: false,
      fontSize: 'md',
    }
  );

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.put('/users/profile', {
        username,
        displayName,
        email,
        bio,
        customStatus,
        bannerColor,
      });
      updateUserLocal(data.user);
      toast.success('Profile updated!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('avatar', file);
    try {
      const { data } = await api.put('/users/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      updateUserLocal(data.user);
      toast.success('Avatar uploaded!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload avatar');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/auth/change-password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Password changed successfully');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not change password');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (patch) => {
    try {
      const { data } = await api.put('/users/settings', patch);
      updateUserLocal(data.user);
      toast.success('Settings saved');
    } catch {
      toast.error('Failed to save settings');
    }
  };

  const handleResendVerification = async () => {
    try {
      const { data } = await api.post('/auth/resend-verification');
      toast.success(data.message);
      if (data.devVerificationToken) {
        toast.info(`Dev verify token: ${data.devVerificationToken}`);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not send verification email');
    }
  };

  const tabs = [
    { id: 'profile', label: 'My Account & Profile', icon: <Camera size={16} /> },
    { id: 'security', label: 'Password & Verification', icon: <KeyRound size={16} /> },
    { id: 'privacy', label: 'Privacy & Safety', icon: <Shield size={16} /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell size={16} /> },
    { id: 'appearance', label: 'Appearance', icon: <Palette size={16} /> },
    { id: 'blocked', label: 'Blocked Users', icon: <Ban size={16} /> },
  ];

  return (
    <div className="row g-4">
      <div className="col-12 col-lg-3">
        <div className="cx-card p-2 d-flex flex-column gap-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`btn btn-sm text-start d-flex align-items-center gap-2 cx-nav-item mx-0 ${
                tab === t.id ? 'active' : ''
              }`}
              onClick={() => setTab(t.id)}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
          <hr className="my-2" style={{ borderColor: 'var(--cx-border)' }} />
          <button
            type="button"
            className="btn btn-sm text-start text-danger d-flex align-items-center gap-2 cx-nav-item mx-0"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
          >
            <LogOut size={16} />
            <span>Log Out</span>
          </button>
        </div>
      </div>

      <div className="col-12 col-lg-9">
        {tab === 'profile' && (
          <div className="cx-card p-4">
            <div
              className="rounded-3 p-3 mb-4 d-flex align-items-center justify-content-between flex-wrap gap-3"
              style={{ background: `${bannerColor}33`, border: `1px solid ${bannerColor}66` }}
            >
              <div className="d-flex align-items-center gap-3">
                <Avatar user={user} size={68} />
                <div>
                  <h5 className="mb-0 fw-bold">{user?.displayName || user?.username}</h5>
                  <div className="small text-secondary">@{user?.username}</div>
                </div>
              </div>
              <label className="btn btn-sm cx-btn-gradient mb-0 cursor-pointer">
                <Camera size={15} className="me-1" />
                Change Avatar
                <input type="file" accept="image/*" className="d-none" onChange={handleAvatarUpload} />
              </label>
            </div>

            <form onSubmit={handleSaveProfile} className="row g-3">
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Display Name</label>
                <input
                  type="text"
                  className="form-control cx-input"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Username</label>
                <input
                  type="text"
                  className="form-control cx-input"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Email</label>
                <input
                  type="email"
                  className="form-control cx-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Custom Status</label>
                <input
                  type="text"
                  className="form-control cx-input"
                  placeholder="What are you up to?"
                  value={customStatus}
                  onChange={(e) => setCustomStatus(e.target.value)}
                />
              </div>
              <div className="col-12">
                <label className="form-label small fw-semibold">Bio</label>
                <textarea
                  className="form-control cx-input"
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Accent Banner Color</label>
                <input
                  type="color"
                  className="form-control form-control-color cx-input w-100"
                  value={bannerColor}
                  onChange={(e) => setBannerColor(e.target.value)}
                />
              </div>
              <div className="col-12">
                <button type="submit" className="btn cx-btn-gradient px-4" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        )}

        {tab === 'security' && (
          <div className="cx-card p-4 d-flex flex-column gap-4">
            <div>
              <h6 className="fw-bold mb-1">Email Verification</h6>
              <p className="small text-secondary mb-2">
                Status:{' '}
                {user?.isEmailVerified ? (
                  <span className="badge bg-success">Verified</span>
                ) : (
                  <span className="badge bg-warning text-dark">Pending Verification</span>
                )}
              </p>
              {!user?.isEmailVerified && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-info"
                  onClick={handleResendVerification}
                >
                  Resend Verification Email
                </button>
              )}
            </div>

            <hr style={{ borderColor: 'var(--cx-border)' }} />

            <form onSubmit={handleChangePassword} className="d-flex flex-column gap-3" style={{ maxWidth: 420 }}>
              <h6 className="fw-bold mb-0">Change Password</h6>
              <div>
                <label className="form-label small fw-semibold">Current Password</label>
                <input
                  type="password"
                  className="form-control cx-input"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="form-label small fw-semibold">New Password</label>
                <input
                  type="password"
                  className="form-control cx-input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={6}
                  required
                />
              </div>
              <button type="submit" className="btn cx-btn-gradient align-self-start px-4" disabled={saving}>
                Update Password
              </button>
            </form>
          </div>
        )}

        {tab === 'privacy' && (
          <div className="cx-card p-4 d-flex flex-column gap-3">
            <h6 className="fw-bold">Privacy Controls</h6>
            {[
              { key: 'allowDMsFromNonFriends', label: 'Allow Direct Messages from non-friends' },
              { key: 'showOnlineStatus', label: 'Display my online presence to others' },
              { key: 'showLastSeen', label: 'Show my last seen timestamp' },
            ].map((item) => (
              <div key={item.key} className="form-check form-switch">
                <input
                  type="checkbox"
                  className="form-check-input"
                  id={`priv-${item.key}`}
                  checked={Boolean(privacy[item.key])}
                  onChange={(e) => {
                    const updated = { ...privacy, [item.key]: e.target.checked };
                    setPrivacy(updated);
                    handleSaveSettings({ privacySettings: updated });
                  }}
                />
                <label className="form-check-label" htmlFor={`priv-${item.key}`}>
                  {item.label}
                </label>
              </div>
            ))}
          </div>
        )}

        {tab === 'notifications' && (
          <div className="cx-card p-4 d-flex flex-column gap-3">
            <h6 className="fw-bold">Notification Preferences</h6>
            {[
              { key: 'soundEnabled', label: 'Play notification sounds' },
              { key: 'desktopNotifications', label: 'Show desktop alerts' },
              { key: 'dmNotifications', label: 'Direct message notifications' },
              { key: 'mentionNotifications', label: '@Mention notifications' },
              { key: 'callNotifications', label: 'Incoming call alerts' },
            ].map((item) => (
              <div key={item.key} className="form-check form-switch">
                <input
                  type="checkbox"
                  className="form-check-input"
                  id={`notif-${item.key}`}
                  checked={Boolean(notifPrefs[item.key])}
                  onChange={(e) => {
                    const updated = { ...notifPrefs, [item.key]: e.target.checked };
                    setNotifPrefs(updated);
                    handleSaveSettings({ notificationSettings: updated });
                  }}
                />
                <label className="form-check-label" htmlFor={`notif-${item.key}`}>
                  {item.label}
                </label>
              </div>
            ))}
          </div>
        )}

        {tab === 'appearance' && (
          <div className="cx-card p-4 d-flex flex-column gap-3">
            <h6 className="fw-bold">Theme & Display</h6>
            <div className="row g-3">
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Theme</label>
                <select
                  className="form-select cx-input"
                  value={appearance.theme}
                  onChange={(e) => {
                    const updated = { ...appearance, theme: e.target.value };
                    setAppearance(updated);
                    handleSaveSettings({ appearanceSettings: updated });
                  }}
                >
                  <option value="dark">Obsidian Dark (Default)</option>
                  <option value="midnight">Midnight AMOLED</option>
                  <option value="light">Daylight</option>
                </select>
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Font Size</label>
                <select
                  className="form-select cx-input"
                  value={appearance.fontSize}
                  onChange={(e) => {
                    const updated = { ...appearance, fontSize: e.target.value };
                    setAppearance(updated);
                    handleSaveSettings({ appearanceSettings: updated });
                  }}
                >
                  <option value="sm">Compact</option>
                  <option value="md">Standard</option>
                  <option value="lg">Large</option>
                </select>
              </div>
            </div>
            <div className="form-check form-switch">
              <input
                type="checkbox"
                className="form-check-input"
                id="compactModeSwitch"
                checked={Boolean(appearance.compactMode)}
                onChange={(e) => {
                  const updated = { ...appearance, compactMode: e.target.checked };
                  setAppearance(updated);
                  handleSaveSettings({ appearanceSettings: updated });
                }}
              />
              <label className="form-check-label" htmlFor="compactModeSwitch">
                Compact message density
              </label>
            </div>
          </div>
        )}

        {tab === 'blocked' && (
          <div className="cx-card p-4">
            <h6 className="fw-bold mb-3">Blocked Users</h6>
            {(friendsData.blockedUsers || []).length === 0 ? (
              <div className="small text-secondary">No blocked users.</div>
            ) : (
              friendsData.blockedUsers.map((b) => (
                <div
                  key={b._id}
                  className="d-flex align-items-center justify-content-between py-2 border-bottom"
                  style={{ borderColor: 'var(--cx-border)' }}
                >
                  <div className="d-flex align-items-center gap-2">
                    <Avatar user={b.blocked} size={34} showStatus={false} />
                    <span>{b.blocked?.displayName || b.blocked?.username}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-light"
                    onClick={async () => {
                      await api.delete(`/friends/${b.blocked?._id}/block`);
                      await loadFriends();
                      toast.success('User unblocked');
                    }}
                  >
                    Unblock
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
