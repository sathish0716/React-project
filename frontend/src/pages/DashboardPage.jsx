import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Users, Compass, MessageSquare, UserPlus, Sparkles } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import AppLayout from '../layouts/AppLayout';
import Avatar from '../components/Avatar';
import FriendList from '../components/FriendList';

export default function DashboardPage() {
  const { user } = useAuth();
  const { servers, friendsData, conversations, loadFriends, loadConversations } = useApp();
  const toast = useToast();
  const navigate = useNavigate();

  const [recentUsers, setRecentUsers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);

  useEffect(() => {
    api
      .get('/users/recent')
      .then(({ data }) => setRecentUsers(data.users || []))
      .catch(() => {});
  }, []);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      const [uRes, sRes] = await Promise.all([
        api.get('/users/search', { params: { q: searchQuery.trim() } }),
        api.get('/servers/discover', { params: { q: searchQuery.trim() } }),
      ]);
      setSearchResults({
        users: uRes.data.users || [],
        servers: sRes.data.servers || [],
      });
    } catch {
      toast.error('Search failed');
    }
  };

  const handleQuickAddFriend = async (recipientId) => {
    try {
      const { data } = await api.post('/friends/request', { recipientId });
      await loadFriends();
      toast.success(data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not send request');
    }
  };

  const handleQuickDM = async (targetUserId) => {
    try {
      const { data } = await api.post('/messages/conversations/dm', { targetUserId });
      await loadConversations();
      navigate(`/app/dm/${data.conversation._id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot start DM');
    }
  };

  const onlineFriendsCount = (friendsData.friends || []).filter(
    (f) => f.user.status !== 'offline'
  ).length;

  return (
    <AppLayout>
      <div className="p-4">
        {/* Hero Greeting & Search */}
        <div className="cx-card p-4 mb-4 d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3">
          <div>
            <div className="d-flex align-items-center gap-2 text-info small fw-semibold mb-1">
              <Sparkles size={15} /> ConnectX Workspace
            </div>
            <h4 className="fw-bold mb-1">
              Welcome back, {user?.displayName || user?.username}
            </h4>
            <p className="text-secondary small mb-0">
              {onlineFriendsCount} friend(s) online • {friendsData.incomingRequests.length} pending
              request(s) • {servers.length} server(s) joined
            </p>
          </div>

          <form onSubmit={handleSearch} className="d-flex gap-2" style={{ minWidth: 300 }}>
            <div className="input-group">
              <span className="input-group-text cx-input border-end-0">
                <Search size={16} className="text-secondary" />
              </span>
              <input
                type="text"
                className="form-control cx-input border-start-0"
                placeholder="Search users or public servers..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <button type="submit" className="btn cx-btn-gradient">
              Search
            </button>
          </form>
        </div>

        {/* Search Results Drawer */}
        {searchResults && (
          <div className="cx-card p-4 mb-4">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Search Results for &ldquo;{searchQuery}&rdquo;</h6>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={() => {
                  setSearchResults(null);
                  setSearchQuery('');
                }}
              >
                Clear
              </button>
            </div>
            <div className="row g-3">
              <div className="col-md-6">
                <div className="small text-secondary fw-bold mb-2">Users</div>
                {searchResults.users.length === 0 ? (
                  <div className="small text-secondary">No users matched.</div>
                ) : (
                  searchResults.users.map((u) => (
                    <div
                      key={u._id}
                      className="d-flex align-items-center justify-content-between py-2 border-bottom"
                      style={{ borderColor: 'var(--cx-border)' }}
                    >
                      <div className="d-flex align-items-center gap-2">
                        <Avatar user={u} size={32} />
                        <span className="small fw-semibold">{u.displayName || u.username}</span>
                      </div>
                      <div className="d-flex gap-1">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          onClick={() => handleQuickDM(u._id)}
                        >
                          <MessageSquare size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-success"
                          onClick={() => handleQuickAddFriend(u._id)}
                        >
                          <UserPlus size={14} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="col-md-6">
                <div className="small text-secondary fw-bold mb-2">Public Servers</div>
                {searchResults.servers.length === 0 ? (
                  <div className="small text-secondary">No servers matched.</div>
                ) : (
                  searchResults.servers.map((s) => (
                    <div
                      key={s._id}
                      className="d-flex align-items-center justify-content-between py-2 border-bottom"
                      style={{ borderColor: 'var(--cx-border)' }}
                    >
                      <div>
                        <div className="small fw-semibold">{s.name}</div>
                        <div className="text-secondary" style={{ fontSize: '0.72rem' }}>
                          {s.memberCount} members • {s.category}
                        </div>
                      </div>
                      <Link to="/app/discover" className="btn btn-sm btn-outline-info">
                        View
                      </Link>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        <div className="row g-4">
          {/* Online Friends & Pending */}
          <div className="col-12 col-xl-7 d-flex flex-column gap-4">
            <div>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <h6 className="fw-bold mb-0 d-flex align-items-center gap-2">
                  <Users size={17} className="text-success" />
                  Online Friends
                </h6>
                <Link to="/app/friends" className="small text-decoration-none">
                  Manage Friends
                </Link>
              </div>
              <FriendList filter="online" />
            </div>

            {friendsData.incomingRequests.length > 0 && (
              <div>
                <h6 className="fw-bold mb-2 text-warning">Pending Friend Requests</h6>
                <FriendList filter="pending" />
              </div>
            )}
          </div>

          {/* Right column: Recent Users & Quick Links */}
          <div className="col-12 col-xl-5 d-flex flex-column gap-4">
            <div className="cx-card p-3">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h6 className="fw-bold mb-0">Recently Active People</h6>
                <Link to="/app/friends" className="small text-decoration-none">
                  Find more
                </Link>
              </div>
              {recentUsers.length === 0 ? (
                <div className="small text-secondary">No other users online yet.</div>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {recentUsers.slice(0, 6).map((u) => (
                    <div
                      key={u._id}
                      className="d-flex align-items-center justify-content-between p-2 rounded"
                      style={{ background: 'var(--cx-bg-sidebar)' }}
                    >
                      <div
                        className="d-flex align-items-center gap-2 cursor-pointer"
                        onClick={() => navigate(`/app/profile/${u._id}`)}
                      >
                        <Avatar user={u} size={34} />
                        <div>
                          <div className="small fw-semibold">{u.displayName || u.username}</div>
                          <div className="text-secondary" style={{ fontSize: '0.72rem' }}>
                            @{u.username}
                          </div>
                        </div>
                      </div>
                      <div className="d-flex gap-1">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          title="Direct Message"
                          onClick={() => handleQuickDM(u._id)}
                        >
                          <MessageSquare size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-success"
                          title="Add Friend"
                          onClick={() => handleQuickAddFriend(u._id)}
                        >
                          <UserPlus size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="cx-card p-3">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <h6 className="fw-bold mb-0">Recent Conversations</h6>
                <span className="small text-secondary">{conversations.length}</span>
              </div>
              {conversations.length === 0 ? (
                <div className="small text-secondary">
                  Start a DM from your friends list or discover a community!
                </div>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {conversations.slice(0, 4).map((c) => {
                    const peer =
                      c.type === 'dm' ? c.participants?.find((p) => p._id !== user?._id) : null;
                    return (
                      <Link
                        key={c._id}
                        to={`/app/dm/${c._id}`}
                        className="cx-nav-item mx-0 border"
                        style={{ borderColor: 'var(--cx-border)' }}
                      >
                        <Avatar
                          user={peer || { username: c.name || 'GC', status: 'online' }}
                          size={30}
                          showStatus={Boolean(peer)}
                        />
                        <div className="flex-grow-1 text-truncate">
                          <div className="small fw-semibold text-truncate">
                            {c.type === 'group' ? c.name : peer?.displayName || peer?.username}
                          </div>
                          <div className="text-secondary text-truncate" style={{ fontSize: '0.72rem' }}>
                            {c.lastMessage?.content || 'Open conversation'}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
              <Link
                to="/app/discover"
                className="btn btn-sm cx-btn-gradient w-100 mt-3 d-flex align-items-center justify-content-center gap-2"
              >
                <Compass size={15} /> Explore Public Servers
              </Link>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
