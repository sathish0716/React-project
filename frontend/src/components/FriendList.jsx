import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageSquare, Phone, Video, UserMinus, ShieldBan, Check, X } from 'lucide-react';
import api from '../services/api';
import { getSocket } from '../sockets/socket';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { getStatusLabel } from '../utils/format';
import Avatar from './Avatar';

export default function FriendList({ filter = 'all', searchTerm = '' }) {
  const { friendsData, loadFriends, loadConversations } = useApp();
  const toast = useToast();
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState(null);

  const startDM = async (targetUserId) => {
    setBusyId(targetUserId);
    try {
      const { data } = await api.post('/messages/conversations/dm', { targetUserId });
      await loadConversations();
      navigate(`/app/dm/${data.conversation._id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot start direct message');
    } finally {
      setBusyId(null);
    }
  };

  const startCall = async (targetUserId, callType) => {
    try {
      const { data } = await api.post('/messages/conversations/dm', { targetUserId });
      await loadConversations();
      const roomId = `dm-${data.conversation._id}`;
      getSocket()?.emit('call:initiate', {
        targetUserId,
        conversationId: data.conversation._id,
        callType,
        roomId,
      });
      navigate(`/app/call/${roomId}?type=${callType}&peer=${targetUserId}&conv=${data.conversation._id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not start call');
    }
  };

  const handleAccept = async (reqId) => {
    try {
      await api.post(`/friends/request/${reqId}/accept`);
      await loadFriends();
      toast.success('Friend request accepted');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Action failed');
    }
  };

  const handleReject = async (reqId) => {
    try {
      await api.post(`/friends/request/${reqId}/reject`);
      await loadFriends();
      toast.info('Request declined');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Action failed');
    }
  };

  const handleCancel = async (reqId) => {
    try {
      await api.post(`/friends/request/${reqId}/cancel`);
      await loadFriends();
      toast.info('Request cancelled');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Action failed');
    }
  };

  const handleRemoveFriend = async (userId) => {
    try {
      await api.delete(`/friends/${userId}`);
      await loadFriends();
      toast.info('Friend removed');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not remove friend');
    }
  };

  const handleBlock = async (userId) => {
    try {
      await api.post(`/friends/${userId}/block`);
      await loadFriends();
      toast.warning('User blocked');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not block user');
    }
  };

  const handleUnblock = async (userId) => {
    try {
      await api.delete(`/friends/${userId}/block`);
      await loadFriends();
      toast.success('User unblocked');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not unblock user');
    }
  };

  if (filter === 'pending') {
    const incoming = friendsData.incomingRequests || [];
    const outgoing = friendsData.outgoingRequests || [];
    return (
      <div className="d-flex flex-column gap-3">
        <div>
          <h6 className="text-secondary small text-uppercase fw-bold mb-2">
            Incoming Requests ({incoming.length})
          </h6>
          {incoming.length === 0 ? (
            <div className="cx-card p-3 small text-secondary">No incoming friend requests.</div>
          ) : (
            <div className="d-flex flex-column gap-2">
              {incoming.map((r) => (
                <div key={r._id} className="cx-card p-3 d-flex align-items-center justify-content-between">
                  <div className="d-flex align-items-center gap-3">
                    <Avatar user={r.sender} size={40} />
                    <div>
                      <div className="fw-semibold">{r.sender?.displayName || r.sender?.username}</div>
                      <div className="small text-secondary">@{r.sender?.username}</div>
                    </div>
                  </div>
                  <div className="d-flex gap-2">
                    <button
                      type="button"
                      className="btn btn-sm btn-success"
                      onClick={() => handleAccept(r._id)}
                    >
                      <Check size={15} className="me-1" /> Accept
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => handleReject(r._id)}
                    >
                      <X size={15} className="me-1" /> Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <h6 className="text-secondary small text-uppercase fw-bold mb-2">
            Sent Requests ({outgoing.length})
          </h6>
          {outgoing.length === 0 ? (
            <div className="cx-card p-3 small text-secondary">No outgoing friend requests.</div>
          ) : (
            <div className="d-flex flex-column gap-2">
              {outgoing.map((r) => (
                <div key={r._id} className="cx-card p-3 d-flex align-items-center justify-content-between">
                  <div className="d-flex align-items-center gap-3">
                    <Avatar user={r.recipient} size={40} />
                    <div>
                      <div className="fw-semibold">
                        {r.recipient?.displayName || r.recipient?.username}
                      </div>
                      <div className="small text-secondary">Pending acceptance</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => handleCancel(r._id)}
                  >
                    Cancel
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (filter === 'blocked') {
    const blocked = friendsData.blockedUsers || [];
    return blocked.length === 0 ? (
      <div className="cx-card p-4 text-center text-secondary small">You have not blocked anyone.</div>
    ) : (
      <div className="d-flex flex-column gap-2">
        {blocked.map((b) => (
          <div key={b._id} className="cx-card p-3 d-flex align-items-center justify-content-between">
            <div className="d-flex align-items-center gap-3">
              <Avatar user={b.blocked} size={38} showStatus={false} />
              <div>
                <div className="fw-semibold">{b.blocked?.displayName || b.blocked?.username}</div>
                <div className="small text-secondary">@{b.blocked?.username}</div>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-outline-light"
              onClick={() => handleUnblock(b.blocked?._id)}
            >
              Unblock
            </button>
          </div>
        ))}
      </div>
    );
  }

  const list = (friendsData.friends || []).filter((f) => {
    if (filter === 'online' && f.user.status === 'offline') return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      return (
        f.user.username?.toLowerCase().includes(q) ||
        f.user.displayName?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  if (list.length === 0) {
    return (
      <div className="cx-card p-4 text-center text-secondary small">
        {filter === 'online' ? 'No friends are currently online.' : 'No friends found yet.'}
      </div>
    );
  }

  return (
    <div className="d-flex flex-column gap-2">
      {list.map(({ user }) => (
        <div
          key={user._id}
          className="cx-card cx-card-hover p-3 d-flex align-items-center justify-content-between flex-wrap gap-2"
        >
          <div
            className="d-flex align-items-center gap-3 cursor-pointer"
            onClick={() => navigate(`/app/profile/${user._id}`)}
          >
            <Avatar user={user} size={42} />
            <div>
              <div className="fw-semibold">{user.displayName || user.username}</div>
              <div className="small text-secondary">
                {getStatusLabel(user.status)}
                {user.customStatus ? ` • ${user.customStatus}` : ''}
              </div>
            </div>
          </div>

          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-primary"
              title="Direct Message"
              disabled={busyId === user._id}
              onClick={() => startDM(user._id)}
            >
              <MessageSquare size={15} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-success"
              title="Voice Call"
              onClick={() => startCall(user._id, 'voice')}
            >
              <Phone size={15} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-info"
              title="Video Call"
              onClick={() => startCall(user._id, 'video')}
            >
              <Video size={15} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              title="Remove Friend"
              onClick={() => handleRemoveFriend(user._id)}
            >
              <UserMinus size={15} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-danger"
              title="Block User"
              onClick={() => handleBlock(user._id)}
            >
              <ShieldBan size={15} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
