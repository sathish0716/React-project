import { useState } from 'react';
import { UserPlus, Search } from 'lucide-react';
import api from '../services/api';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import AppLayout from '../layouts/AppLayout';
import FriendList from '../components/FriendList';
import Avatar from '../components/Avatar';

export default function FriendsPage() {
  const { friendsData, loadFriends } = useApp();
  const toast = useToast();

  const [tab, setTab] = useState('online');
  const [searchTerm, setSearchTerm] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [userSearchResults, setUserSearchResults] = useState([]);

  const handleSendByUsername = async (e) => {
    e.preventDefault();
    if (!usernameInput.trim()) return;
    try {
      const { data } = await api.post('/friends/request', {
        username: usernameInput.trim(),
      });
      await loadFriends();
      toast.success(data.message);
      setUsernameInput('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'User not found');
    }
  };

  const handleUserLookup = async (q) => {
    setUsernameInput(q);
    if (!q.trim()) {
      setUserSearchResults([]);
      return;
    }
    try {
      const { data } = await api.get('/users/search', { params: { q: q.trim() } });
      setUserSearchResults(data.users || []);
    } catch {
      // ignore
    }
  };

  return (
    <AppLayout>
      <div className="p-4">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
          <h4 className="fw-bold mb-0">Friends</h4>
          <div className="btn-group flex-wrap">
            {[
              { id: 'online', label: 'Online' },
              { id: 'all', label: `All (${friendsData.friends.length})` },
              {
                id: 'pending',
                label: `Pending (${friendsData.incomingRequests.length + friendsData.outgoingRequests.length})`,
              },
              { id: 'blocked', label: 'Blocked' },
              { id: 'add', label: 'Add Friend' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                className={`btn btn-sm ${
                  tab === t.id ? 'cx-btn-gradient' : 'btn-outline-secondary'
                }`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {tab === 'add' ? (
          <div className="cx-card p-4">
            <h6 className="fw-bold mb-1">Add Friend</h6>
            <p className="small text-secondary mb-3">
              Search by username or send a friend request directly.
            </p>
            <form onSubmit={handleSendByUsername} className="d-flex gap-2 mb-3">
              <input
                type="text"
                className="form-control cx-input"
                placeholder="Enter a username (e.g. alice_dev)"
                value={usernameInput}
                onChange={(e) => handleUserLookup(e.target.value)}
              />
              <button type="submit" className="btn cx-btn-gradient text-nowrap">
                <UserPlus size={16} className="me-1" /> Send Request
              </button>
            </form>

            {userSearchResults.length > 0 && (
              <div className="d-flex flex-column gap-2">
                {userSearchResults.map((u) => (
                  <div
                    key={u._id}
                    className="p-2 rounded cx-input d-flex align-items-center justify-content-between"
                  >
                    <div className="d-flex align-items-center gap-2">
                      <Avatar user={u} size={32} />
                      <div>
                        <div className="small fw-semibold">{u.displayName || u.username}</div>
                        <div className="text-secondary" style={{ fontSize: '0.72rem' }}>
                          @{u.username}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-success"
                      onClick={async () => {
                        try {
                          const { data } = await api.post('/friends/request', {
                            recipientId: u._id,
                          });
                          await loadFriends();
                          toast.success(data.message);
                        } catch (err) {
                          toast.error(err.response?.data?.message || 'Failed');
                        }
                      }}
                    >
                      Add
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            {(tab === 'online' || tab === 'all') && (
              <div className="input-group mb-3" style={{ maxWidth: 360 }}>
                <span className="input-group-text cx-input border-end-0">
                  <Search size={15} className="text-secondary" />
                </span>
                <input
                  type="text"
                  className="form-control cx-input border-start-0"
                  placeholder="Filter friends..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            )}
            <FriendList filter={tab} searchTerm={searchTerm} />
          </>
        )}
      </div>
    </AppLayout>
  );
}
