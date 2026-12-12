import { useNavigate, useParams } from 'react-router-dom';
import { Phone, Video } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { getSocket } from '../sockets/socket';
import AppLayout from '../layouts/AppLayout';
import ChatWindow from '../components/ChatWindow';
import Loader from '../components/Loader';

export default function DirectMessagesPage() {
  const { conversationId } = useParams();
  const { user } = useAuth();
  const { conversations } = useApp();
  const navigate = useNavigate();

  const conversation = conversations.find((c) => c._id === conversationId);

  if (!conversation && conversations.length === 0) {
    return (
      <AppLayout>
        <Loader label="Loading conversation..." />
      </AppLayout>
    );
  }

  const peer =
    conversation?.type === 'dm'
      ? conversation.participants?.find((p) => p._id !== user?._id)
      : null;

  const title = conversation
    ? conversation.type === 'group'
      ? conversation.name || 'Group Chat'
      : peer?.displayName || peer?.username || 'Direct Message'
    : 'Direct Message';

  const subtitle =
    conversation?.type === 'group'
      ? `${conversation.participants?.length || 0} members`
      : peer?.customStatus || (peer ? `@${peer.username} • ${peer.status}` : '');

  const startCall = (callType) => {
    const roomId = `dm-${conversationId}`;
    if (peer) {
      getSocket()?.emit('call:initiate', {
        targetUserId: peer._id,
        conversationId,
        callType,
        roomId,
      });
    }
    navigate(
      `/app/call/${roomId}?type=${callType}&peer=${peer?._id || ''}&conv=${conversationId}`
    );
  };

  return (
    <AppLayout>
      <ChatWindow
        mode="conversation"
        targetId={conversationId}
        title={title}
        subtitle={subtitle}
        headerActions={
          <div className="d-flex gap-1">
            <button
              type="button"
              className="btn btn-sm btn-outline-success"
              title="Start Voice Call"
              onClick={() => startCall('voice')}
            >
              <Phone size={15} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-info"
              title="Start Video Call"
              onClick={() => startCall('video')}
            >
              <Video size={15} />
            </button>
          </div>
        }
      />
    </AppLayout>
  );
}
