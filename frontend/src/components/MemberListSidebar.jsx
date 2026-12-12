import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Crown, User, MessageSquare, UserPlus } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import Avatar from './Avatar';
import ContextMenu from './ContextMenu';

export default function MemberListSidebar({ server }) {
  const { user: currentUser } = useAuth();
  const { loadConversations, loadFriends } = useApp();
  const toast = useToast();
  const navigate = useNavigate();
  const [ctxState, setCtxState] = useState(null);

  if (!server) return null;

  const members = server.members || [];
  const onlineMembers = members.filter((m) => m.user?.status && m.user.status !== 'offline');
  const offlineMembers = members.filter((m) => !m.user?.status || m.user.status === 'offline');

  const startDM = async (targetUserId) => {
    try {
      const { data } = await api.post('/messages/conversations/dm', { targetUserId });
      await loadConversations();
      navigate(`/app/dm/${data.conversation._id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot start DM');
    }
  };

  const addFriend = async (recipientId) => {
    try {
      const { data } = await api.post('/friends/request', { recipientId });
      await loadFriends();
      toast.success(data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not send request');
    }
  };

  const renderMember = (m) => {
    const u = m.user;
    if (!u) return null;
    const topRole = [...(m.roles || [])].sort((a, b) => (b.position || 0) - (a.position || 0))[0];
    const isOwner = server.owner === u._id || server.owner?._id === u._id;

    return (
      <div
        key={u._id}
        className="cx-nav-item mx-1 py-1"
        onClick={() => navigate(`/app/profile/${u._id}`)}
        onContextMenu={(e) => {
          e.preventDefault();
          setCtxState({ position: { x: e.clientX, y: e.clientY }, memberUser: u });
        }}
      >
        <Avatar user={u} size={30} />
        <div className="flex-grow-1 min-w-0">
          <div
            className="small fw-medium text-truncate d-flex align-items-center gap-1"
            style={{ color: topRole?.color || 'var(--cx-text)' }}
          >
            <span className="text-truncate">{m.nickname || u.displayName || u.username}</span>
            {isOwner && <Crown size={12} className="text-warning flex-shrink-0" />}
          </div>
          {u.customStatus && (
            <div className="text-secondary text-truncate" style={{ fontSize: '0.7rem' }}>
              {u.customStatus}
            </div>
          )}
        </div>
      </div>
    );
  };

  const ctxItems = ctxState?.memberUser
    ? [
        {
          label: 'View Profile',
          icon: <User size={14} />,
          onClick: () => navigate(`/app/profile/${ctxState.memberUser._id}`),
        },
        ...(ctxState.memberUser._id !== currentUser?._id
          ? [
              {
                label: 'Send Direct Message',
                icon: <MessageSquare size={14} />,
                onClick: () => startDM(ctxState.memberUser._id),
              },
              {
                label: 'Add Friend',
                icon: <UserPlus size={14} />,
                onClick: () => addFriend(ctxState.memberUser._id),
              },
            ]
          : []),
      ]
    : [];

  return (
    <aside className="cx-member-sidebar p-2">
      <div className="px-2 py-2 small fw-bold text-uppercase text-secondary">
        Online — {onlineMembers.length}
      </div>
      {onlineMembers.map(renderMember)}

      <div className="px-2 pt-3 pb-2 small fw-bold text-uppercase text-secondary">
        Offline — {offlineMembers.length}
      </div>
      {offlineMembers.map(renderMember)}

      <ContextMenu
        position={ctxState?.position}
        items={ctxItems}
        onClose={() => setCtxState(null)}
      />
    </aside>
  );
}
