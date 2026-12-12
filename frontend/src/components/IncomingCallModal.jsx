import { useNavigate } from 'react-router-dom';
import { Phone, PhoneOff, Video } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getSocket } from '../sockets/socket';
import Avatar from './Avatar';

export default function IncomingCallModal() {
  const { incomingCall, setIncomingCall } = useApp();
  const navigate = useNavigate();

  if (!incomingCall) return null;

  const { caller, callType, roomId, conversationId } = incomingCall;

  const handleAccept = () => {
    const socket = getSocket();
    socket?.emit('call:accept', {
      targetUserId: caller._id,
      roomId,
      conversationId,
      callType,
    });
    setIncomingCall(null);
    navigate(`/app/call/${roomId}?type=${callType}&peer=${caller._id}&conv=${conversationId || ''}`);
  };

  const handleReject = () => {
    const socket = getSocket();
    socket?.emit('call:reject', {
      targetUserId: caller._id,
      roomId,
      reason: 'Call declined',
    });
    setIncomingCall(null);
  };

  return (
    <div
      className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style={{ background: 'rgba(5, 8, 15, 0.78)', backdropFilter: 'blur(6px)', zIndex: 1800 }}
    >
      <div className="cx-card p-4 text-center shadow-lg" style={{ maxWidth: 360, width: '100%' }}>
        <div className="mb-3 d-flex justify-content-center">
          <Avatar user={caller} size={76} showStatus={false} />
        </div>
        <h5 className="fw-bold mb-1">{caller?.displayName || caller?.username}</h5>
        <p className="text-secondary small mb-4">
          Incoming {callType === 'video' ? 'Video' : 'Voice'} Call...
        </p>
        <div className="d-flex justify-content-center gap-3">
          <button
            type="button"
            className="btn btn-danger rounded-pill px-4 py-2 d-flex align-items-center gap-2"
            onClick={handleReject}
          >
            <PhoneOff size={18} />
            Decline
          </button>
          <button
            type="button"
            className="btn btn-success rounded-pill px-4 py-2 d-flex align-items-center gap-2"
            onClick={handleAccept}
          >
            {callType === 'video' ? <Video size={18} /> : <Phone size={18} />}
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
