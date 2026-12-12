import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Users, Compass, MessageSquarePlus, Search, Bell } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import api from '../services/api';
import Avatar from './Avatar';
import Modal from './Modal';
import UserProfile from './UserProfile';

export default function Sidebar() {
  const { user } = useAuth();
  const {
    conversations,
    friendsData,
    loadConversations,
    unreadNotifications,
    setMobileDrawerOpen,
  } = useApp();
  const toast = useToast();
  const navigate = useNavigate();

  const [filter, setFilter] = useState('');
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [selectedFriends, setSelectedFriends] = useState([]);
  const [creatingGroup, setCreatingGroup] = useState(false);

  const getConversationTitle = (conv) => {
    if (conv.type === 'group') return conv.name || 'Group Chat';
    const other = conv.participants?.find((p) => p._id !== user?._id);
    return other?.displayName || other?.username || 'Direct Message';
  };

  const getConversationPeer = (conv) => {
    if (conv.type === 'group') return null;
    return conv.participants?.find((p) => p._id !== user?._id) || null;
  };

  const filteredConversations = conversations.filter((conv) =>
    getConversationTitle(conv).toLowerCase().includes(filter.toLowerCase())
  );

  const toggleFriendSelection = (uid) => {
    setSelectedFriends((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (selectedFriends.length < 2) {
      toast.warning('Select at least 2 friends for a group chat');
      return;
    }
    setCreatingGroup(true);
    try {
      const { data } = await api.post('/messages/conversations/group', {
        name: groupName.trim() || 'Group Chat',
        participantIds: selectedFriends,
      });
      await loadConversations();
      setShowGroupModal(false);
      setGroupName('');
      setSelectedFriends([]);
      navigate(`/app/dm/${data.conversation._id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not create group chat');
    } finally {
      setCreatingGroup(false);
    }
  };

  return (
    <aside className="cx-channel-sidebar">
      <div className="p-3 border-bottom" style={{ borderColor: 'var(--cx-border)' }}>
        <div className="input-group input-group-sm">
          <span className="input-group-text cx-input border-end-0">
            <Search size={14} className="text-secondary" />
          </span>
          <input
            type="text"
            className="form-control cx-input border-start-0"
            placeholder="Find a conversation..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
      </div>

      <div className="flex-grow-1 overflow-y-auto py-2">
        <NavLink
          to="/app"
          end
          className={({ isActive }) => `cx-nav-item ${isActive ? 'active' : ''}`}
          onClick={() => setMobileDrawerOpen(false)}
        >
          <Users size={18} />
          <span>Dashboard</span>
        </NavLink>

        <NavLink
          to="/app/friends"
          className={({ isActive }) => `cx-nav-item ${isActive ? 'active' : ''}`}
          onClick={() => setMobileDrawerOpen(false)}
        >
          <Users size={18} />
          <span className="flex-grow-1">Friends</span>
          {friendsData.incomingRequests.length > 0 && (
            <span className="badge bg-danger rounded-pill">
              {friendsData.incomingRequests.length}
            </span>
          )}
        </NavLink>

        <NavLink
          to="/app/discover"
          className={({ isActive }) => `cx-nav-item ${isActive ? 'active' : ''}`}
          onClick={() => setMobileDrawerOpen(false)}
        >
          <Compass size={18} />
          <span>Discover Servers</span>
        </NavLink>

        <NavLink
          to="/app/notifications"
          className={({ isActive }) => `cx-nav-item ${isActive ? 'active' : ''}`}
          onClick={() => setMobileDrawerOpen(false)}
        >
          <Bell size={18} />
          <span className="flex-grow-1">Notifications</span>
          {unreadNotifications > 0 && (
            <span className="badge bg-primary rounded-pill">{unreadNotifications}</span>
          )}
        </NavLink>

        <div className="d-flex align-items-center justify-content-between px-3 mt-3 mb-1">
          <span className="text-uppercase fw-bold text-secondary" style={{ fontSize: '0.72rem' }}>
            Direct Messages
          </span>
          <button
            type="button"
            className="btn btn-link btn-sm p-0 text-secondary"
            title="New Group DM"
            onClick={() => setShowGroupModal(true)}
          >
            <MessageSquarePlus size={16} />
          </button>
        </div>

        {filteredConversations.length === 0 ? (
          <div className="px-3 py-2 small text-secondary">No conversations yet.</div>
        ) : (
          filteredConversations.map((conv) => {
            const peer = getConversationPeer(conv);
            const unread = conv.unreadCounts?.[user?._id] || 0;
            return (
              <NavLink
                key={conv._id}
                to={`/app/dm/${conv._id}`}
                className={({ isActive }) => `cx-nav-item ${isActive ? 'active' : ''}`}
                onClick={() => setMobileDrawerOpen(false)}
              >
                <Avatar
                  user={peer || { username: getConversationTitle(conv), status: 'online' }}
                  size={30}
                  showStatus={Boolean(peer)}
                />
                <div className="flex-grow-1 text-truncate">
                  <div className="text-truncate small">{getConversationTitle(conv)}</div>
                </div>
                {unread > 0 && <span className="badge bg-danger rounded-pill">{unread}</span>}
              </NavLink>
            );
          })
        )}
      </div>

      <UserProfile />

      <Modal
        isOpen={showGroupModal}
        onClose={() => setShowGroupModal(false)}
        title="Create Group Chat"
      >
        <form onSubmit={handleCreateGroup} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">Group Name</label>
            <input
              type="text"
              className="form-control cx-input"
              placeholder="Weekend Squad"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label small fw-semibold">Select Friends (min 2)</label>
            <div className="d-flex flex-column gap-2" style={{ maxHeight: 220, overflowY: 'auto' }}>
              {friendsData.friends.length === 0 ? (
                <div className="small text-secondary">Add friends first to create a group DM.</div>
              ) : (
                friendsData.friends.map((f) => (
                  <label
                    key={f.user._id}
                    className="d-flex align-items-center gap-2 p-2 rounded cx-card cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      className="form-check-input m-0"
                      checked={selectedFriends.includes(f.user._id)}
                      onChange={() => toggleFriendSelection(f.user._id)}
                    />
                    <Avatar user={f.user} size={28} />
                    <span className="small fw-medium">{f.user.displayName || f.user.username}</span>
                  </label>
                ))
              )}
            </div>
          </div>
          <button type="submit" className="btn cx-btn-gradient" disabled={creatingGroup}>
            {creatingGroup ? 'Creating...' : 'Create Group DM'}
          </button>
        </form>
      </Modal>
    </aside>
  );
}
