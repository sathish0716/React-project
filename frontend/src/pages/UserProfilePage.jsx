import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MessageSquare, UserPlus, Phone, Video, ShieldBan, Settings, Clock } from 'lucide-react';
import api from '../services/api';
import { getSocket } from '../sockets/socket';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { formatRelativeDate, getStatusLabel } from '../utils/format';
import AppLayout from '../layouts/AppLayout';
import Avatar from '../components/Avatar';
import Loader from '../components/Loader';

export default function UserProfilePage() {
  const { userId } = useParams();
  const { user: currentUser } = useAuth();
  const { loadFriends, loadConversations } = useApp();
  const toast = useToast();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [relationship, setRelationship] = useState({});
  const [loading, setLoading] = useState(true);

  const targetId = userId || currentUser?._id;
  const isSelf = targetId === currentUser?._id;

  useEffect(() => {
    if (!targetId) return;
    setLoading(true);
    api
      .get(`/users/${targetId}`)
      .then(({ data }) => {
        setProfile(data.user);
        setRelationship(data.relationship || {});
      })
      .catch(() => toast.error('User profile not found'))
      .finally(() => setLoading(false));
  }, [targetId, toast]);

  const startDM = async () => {
    try {
      const { data } = await api.post('/messages/conversations/dm', { targetUserId: targetId });
      await loadConversations();
      navigate(`/app/dm/${data.conversation._id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot start DM');
    }
  };

  const startCall = async (callType) => {
    try {
      const { data } = await api.post('/messages/conversations/dm', { targetUserId: targetId });
      const roomId = `dm-${data.conversation._id}`;
      getSocket()?.emit('call:initiate', {
        targetUserId: targetId,
        conversationId: data.conversation._id,
        callType,
        roomId,
      });
      navigate(`/app/call/${roomId}?type=${callType}&peer=${targetId}&conv=${data.conversation._id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot start call');
    }
  };

  const sendFriendRequest = async () => {
    try {
      const { data } = await api.post('/friends/request', { recipientId: targetId });
      await loadFriends();
      toast.success(data.message);
      const res = await api.get(`/users/${targetId}`);
      setRelationship(res.data.relationship || {});
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed');
    }
  };

  const toggleBlock = async () => {
    try {
      if (relationship.isBlocked) {
        await api.delete(`/friends/${targetId}/block`);
        toast.success('User unblocked');
      } else {
        await api.post(`/friends/${targetId}/block`);
        toast.warning('User blocked');
      }
      await loadFriends();
      const res = await api.get(`/users/${targetId}`);
      setRelationship(res.data.relationship || {});
    } catch (err) {
      toast.error(err.response?.data?.message || 'Action failed');
    }
  };

  return (
    <AppLayout>
      {loading ? (
        <Loader label="Loading profile..." />
      ) : !profile ? (
        <div className="p-5 text-center text-secondary">User not found.</div>
      ) : (
        <div className="p-4 mx-auto" style={{ maxWidth: 760 }}>
          <div className="cx-card overflow-hidden">
            <div
              style={{
                height: 130,
                background: `linear-gradient(135deg, ${profile.bannerColor || '#6366F1'}, #06b6d4)`,
              }}
            />
            <div className="p-4">
              <div className="d-flex flex-wrap align-items-end justify-content-between gap-3" style={{ marginTop: -56 }}>
                <div className="d-flex align-items-end gap-3">
                  <div className="p-1 rounded-circle" style={{ background: 'var(--cx-bg-elevated)' }}>
                    <Avatar user={profile} size={88} />
                  </div>
                  <div className="pb-1">
                    <h4 className="fw-bold mb-0">{profile.displayName || profile.username}</h4>
                    <div className="small text-secondary">
                      @{profile.username} • {getStatusLabel(profile.status)}
                    </div>
                  </div>
                </div>

                {isSelf ? (
                  <Link to="/app/settings" className="btn cx-btn-gradient btn-sm">
                    <Settings size={15} className="me-1" /> Edit Profile
                  </Link>
                ) : (
                  <div className="d-flex flex-wrap gap-2">
                    <button type="button" className="btn btn-sm cx-btn-gradient" onClick={startDM}>
                      <MessageSquare size={15} className="me-1" /> Message
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-success"
                      onClick={() => startCall('voice')}
                    >
                      <Phone size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-info"
                      onClick={() => startCall('video')}
                    >
                      <Video size={15} />
                    </button>
                    {!relationship.isFriend && !relationship.pendingRequest && !relationship.isBlocked && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={sendFriendRequest}
                      >
                        <UserPlus size={15} className="me-1" /> Add Friend
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={toggleBlock}
                    >
                      <ShieldBan size={15} className="me-1" />
                      {relationship.isBlocked ? 'Unblock' : 'Block'}
                    </button>
                  </div>
                )}
              </div>

              <hr className="my-4" style={{ borderColor: 'var(--cx-border)' }} />

              {profile.customStatus && (
                <div className="mb-3">
                  <div className="small text-uppercase fw-bold text-secondary mb-1">Status</div>
                  <div>{profile.customStatus}</div>
                </div>
              )}

              <div className="mb-3">
                <div className="small text-uppercase fw-bold text-secondary mb-1">About Me</div>
                <div className="text-secondary">
                  {profile.bio || 'This user has not added a bio yet.'}
                </div>
              </div>

              <div className="d-flex gap-4 flex-wrap small text-secondary pt-2">
                <span>
                  <Clock size={14} className="me-1" />
                  Joined {new Date(profile.createdAt).toLocaleDateString()}
                </span>
                {profile.lastSeen && (
                  <span>Last seen: {formatRelativeDate(profile.lastSeen)}</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
