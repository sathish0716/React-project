import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Headphones,
  HeadphoneOff,
  Video,
  VideoOff,
  MonitorUp,
  PhoneOff,
  Users,
} from 'lucide-react';
import api from '../services/api';
import { getSocket } from '../sockets/socket';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Avatar from './Avatar';

export default function VoicePanel({
  roomId,
  roomType = 'channel_voice',
  roomTitle = 'Voice Room',
  serverId = null,
  channelId = null,
  conversationId = null,
  enableVideoDefault = false,
  onLeave,
}) {
  const { user } = useAuth();
  const toast = useToast();

  const [joined, setJoined] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isDeafened, setIsDeafened] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(enableVideoDefault);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [participants, setParticipants] = useState([]);
  const [remoteStreams, setRemoteStreams] = useState({}); // userId -> MediaStream

  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const localVideoRef = useRef(null);
  const peersRef = useRef({}); // userId -> RTCPeerConnection
  const pendingIceRef = useRef({}); // userId -> RTCIceCandidateInit[]
  const onLeaveRef = useRef(onLeave);
  const toastRef = useRef(toast);
  onLeaveRef.current = onLeave;
  toastRef.current = toast;
  const iceConfigRef = useRef({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  });

  const closePeer = useCallback((peerUserId) => {
    if (peersRef.current[peerUserId]) {
      peersRef.current[peerUserId].close();
      delete peersRef.current[peerUserId];
    }
    delete pendingIceRef.current[peerUserId];
    setRemoteStreams((prev) => {
      const next = { ...prev };
      delete next[peerUserId];
      return next;
    });
  }, []);

  const createPeerConnection = useCallback(
    (peerUserId) => {
      if (peersRef.current[peerUserId]) {
        return peersRef.current[peerUserId];
      }

      const pc = new RTCPeerConnection(iceConfigRef.current);
      peersRef.current[peerUserId] = pc;

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current);
        });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          getSocket()?.emit('webrtc:ice_candidate', {
            roomId,
            targetUserId: peerUserId,
            candidate: event.candidate,
          });
        }
      };

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (stream) {
          setRemoteStreams((prev) => ({ ...prev, [peerUserId]: stream }));
        }
      };

      pc.onconnectionstatechange = () => {
        if (['failed', 'closed'].includes(pc.connectionState)) {
          closePeer(peerUserId);
        }
      };

      return pc;
    },
    [closePeer, roomId]
  );

  const cleanupMediaAndPeers = useCallback(() => {
    Object.keys(peersRef.current).forEach(closePeer);
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
  }, [closePeer]);

  const joinRoom = useCallback(async () => {
    try {
      const { data } = await api.get('/voice/ice-servers');
      if (data.iceServers?.length) {
        iceConfigRef.current = { iceServers: data.iceServers };
      }
    } catch {
      // Fallback to default STUN
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: enableVideoDefault,
      });
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
    } catch {
      toastRef.current?.warning('Microphone/camera unavailable — joined in listen-only mode.');
    }

    const socket = getSocket();
    socket?.emit('voice:join', {
      roomId,
      roomType,
      serverId,
      channelId,
      conversationId,
      isMuted: false,
      isCameraOn: enableVideoDefault,
    });
    setJoined(true);
  }, [channelId, conversationId, enableVideoDefault, roomId, roomType, serverId]);

  const leaveRoom = useCallback(() => {
    getSocket()?.emit('voice:leave', { roomId });
    cleanupMediaAndPeers();
    setJoined(false);
    setParticipants([]);
    if (onLeaveRef.current) onLeaveRef.current();
  }, [cleanupMediaAndPeers, roomId]);

  useEffect(() => {
    joinRoom();
    return () => {
      getSocket()?.emit('voice:leave', { roomId });
      cleanupMediaAndPeers();
    };
  }, [cleanupMediaAndPeers, joinRoom, roomId]);

  // Socket signaling listeners
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onParticipants = async ({ roomId: rid, participants: list }) => {
      if (rid !== roomId) return;
      setParticipants(list || []);

      for (const p of list || []) {
        const peerId = p.user?._id;
        if (!peerId || peerId === user?._id) continue;
        const pc = createPeerConnection(peerId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('webrtc:offer', { roomId, targetUserId: peerId, offer });
      }
    };

    const onUserJoined = ({ roomId: rid, participant }) => {
      if (rid !== roomId || !participant) return;
      setParticipants((prev) => {
        if (prev.some((p) => p.user?._id === participant.user?._id)) return prev;
        return [...prev, participant];
      });
    };

    const onUserLeft = ({ roomId: rid, userId: leftId }) => {
      if (rid !== roomId) return;
      setParticipants((prev) => prev.filter((p) => p.user?._id !== leftId));
      closePeer(leftId);
    };

    const onStateChanged = ({ roomId: rid, userId: uid, ...state }) => {
      if (rid !== roomId) return;
      setParticipants((prev) =>
        prev.map((p) => (p.user?._id === uid ? { ...p, ...state } : p))
      );
    };

    const onOffer = async ({ roomId: rid, fromUserId, offer }) => {
      if (rid !== roomId) return;
      const pc = createPeerConnection(fromUserId);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));

      const queued = pendingIceRef.current[fromUserId] || [];
      for (const cand of queued) {
        await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      }
      pendingIceRef.current[fromUserId] = [];

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('webrtc:answer', { roomId, targetUserId: fromUserId, answer });
    };

    const onAnswer = async ({ roomId: rid, fromUserId, answer }) => {
      if (rid !== roomId) return;
      const pc = peersRef.current[fromUserId];
      if (!pc) return;
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
      const queued = pendingIceRef.current[fromUserId] || [];
      for (const cand of queued) {
        await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      }
      pendingIceRef.current[fromUserId] = [];
    };

    const onIceCandidate = async ({ roomId: rid, fromUserId, candidate }) => {
      if (rid !== roomId) return;
      const pc = peersRef.current[fromUserId];
      if (pc && pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
      } else {
        if (!pendingIceRef.current[fromUserId]) pendingIceRef.current[fromUserId] = [];
        pendingIceRef.current[fromUserId].push(candidate);
      }
    };

    const onCallRejected = ({ roomId: rid, reason }) => {
      if (rid !== roomId) return;
      toastRef.current?.info(reason || 'Call declined');
      leaveRoom();
    };

    const onCallEnded = ({ roomId: rid }) => {
      if (rid !== roomId) return;
      toastRef.current?.info('Call ended');
      leaveRoom();
    };

    socket.on('voice:participants', onParticipants);
    socket.on('voice:user_joined', onUserJoined);
    socket.on('voice:user_left', onUserLeft);
    socket.on('voice:state_changed', onStateChanged);
    socket.on('webrtc:offer', onOffer);
    socket.on('webrtc:answer', onAnswer);
    socket.on('webrtc:ice_candidate', onIceCandidate);
    socket.on('call:rejected', onCallRejected);
    socket.on('call:ended', onCallEnded);

    return () => {
      socket.off('voice:participants', onParticipants);
      socket.off('voice:user_joined', onUserJoined);
      socket.off('voice:user_left', onUserLeft);
      socket.off('voice:state_changed', onStateChanged);
      socket.off('webrtc:offer', onOffer);
      socket.off('webrtc:answer', onAnswer);
      socket.off('webrtc:ice_candidate', onIceCandidate);
      socket.off('call:rejected', onCallRejected);
      socket.off('call:ended', onCallEnded);
    };
  }, [closePeer, createPeerConnection, leaveRoom, roomId, user?._id]);

  const emitVoiceState = (patch) => {
    getSocket()?.emit('voice:state', { roomId, ...patch });
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    emitVoiceState({ isMuted: next });
  };

  const toggleDeafen = () => {
    const next = !isDeafened;
    setIsDeafened(next);
    emitVoiceState({ isDeafened: next });
  };

  const toggleCamera = async () => {
    const next = !isCameraOn;
    if (next) {
      try {
        let videoTrack = localStreamRef.current?.getVideoTracks()[0];
        if (!videoTrack) {
          const camStream = await navigator.mediaDevices.getUserMedia({ video: true });
          videoTrack = camStream.getVideoTracks()[0];
          if (!localStreamRef.current) localStreamRef.current = new MediaStream();
          localStreamRef.current.addTrack(videoTrack);
          Object.values(peersRef.current).forEach((pc) => {
            pc.addTrack(videoTrack, localStreamRef.current);
          });
        } else {
          videoTrack.enabled = true;
        }
        if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
      } catch {
        toast.error('Camera permission denied or unavailable');
        return;
      }
    } else {
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.enabled = false;
      });
    }
    setIsCameraOn(next);
    emitVoiceState({ isCameraOn: next });
  };

  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setIsScreenSharing(false);
      emitVoiceState({ isScreenSharing: false });
      const camTrack = localStreamRef.current?.getVideoTracks()[0] || null;
      Object.values(peersRef.current).forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender && camTrack) sender.replaceTrack(camTrack);
      });
      if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenStreamRef.current = displayStream;
      const screenTrack = displayStream.getVideoTracks()[0];

      Object.values(peersRef.current).forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) sender.replaceTrack(screenTrack);
        else pc.addTrack(screenTrack, displayStream);
      });

      if (localVideoRef.current) localVideoRef.current.srcObject = displayStream;

      screenTrack.onended = () => {
        setIsScreenSharing(false);
        emitVoiceState({ isScreenSharing: false });
        if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
      };

      setIsScreenSharing(true);
      emitVoiceState({ isScreenSharing: true });
    } catch {
      toast.info('Screen sharing cancelled');
    }
  };

  return (
    <div className="d-flex flex-column h-100 p-3">
      {/* Header */}
      <div className="d-flex align-items-center justify-content-between mb-3">
        <div>
          <h5 className="fw-bold mb-0">{roomTitle}</h5>
          <span className="small text-secondary">
            {joined ? 'Connected via WebRTC' : 'Connecting...'} • {participants.length} participant(s)
          </span>
        </div>
        <span className="badge bg-success bg-opacity-25 text-success px-3 py-2">
          <Users size={14} className="me-1" />
          Live Room
        </span>
      </div>

      {/* Video / Participant Grid */}
      <div className="flex-grow-1 overflow-y-auto">
        <div className="row g-3">
          {/* Local tile */}
          <div className="col-12 col-md-6 col-xl-4">
            <div
              className="cx-card p-3 h-100 d-flex flex-column align-items-center justify-content-center position-relative"
              style={{ minHeight: 220 }}
            >
              {(isCameraOn || isScreenSharing) ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-100 rounded"
                  style={{ maxHeight: 220, objectFit: 'cover', background: '#000' }}
                />
              ) : (
                <Avatar user={user} size={76} showStatus={false} />
              )}
              <div className="mt-2 fw-semibold small">
                {user?.displayName || user?.username} (You)
              </div>
              <div className="d-flex gap-2 mt-1">
                {isMuted && <span className="badge bg-danger">Muted</span>}
                {isDeafened && <span className="badge bg-warning text-dark">Deafened</span>}
                {isScreenSharing && <span className="badge bg-info text-dark">Sharing Screen</span>}
              </div>
            </div>
          </div>

          {/* Remote participant tiles */}
          {participants
            .filter((p) => p.user?._id !== user?._id)
            .map((p) => {
              const peerId = p.user?._id;
              const stream = remoteStreams[peerId];
              return (
                <div key={peerId} className="col-12 col-md-6 col-xl-4">
                  <RemoteParticipantTile
                    participant={p}
                    stream={stream}
                    isDeafened={isDeafened}
                  />
                </div>
              );
            })}
        </div>
      </div>

      {/* Control Dock */}
      <div className="cx-card p-3 mt-3 d-flex align-items-center justify-content-center gap-2 flex-wrap">
        <button
          type="button"
          className={`btn rounded-pill px-3 ${isMuted ? 'btn-danger' : 'btn-outline-light'}`}
          onClick={toggleMute}
        >
          {isMuted ? <MicOff size={18} /> : <Mic size={18} />}
          <span className="ms-2 small">{isMuted ? 'Unmute' : 'Mute'}</span>
        </button>

        <button
          type="button"
          className={`btn rounded-pill px-3 ${isDeafened ? 'btn-warning' : 'btn-outline-light'}`}
          onClick={toggleDeafen}
        >
          {isDeafened ? <HeadphoneOff size={18} /> : <Headphones size={18} />}
          <span className="ms-2 small">{isDeafened ? 'Undeafen' : 'Deafen'}</span>
        </button>

        <button
          type="button"
          className={`btn rounded-pill px-3 ${isCameraOn ? 'btn-primary' : 'btn-outline-light'}`}
          onClick={toggleCamera}
        >
          {isCameraOn ? <Video size={18} /> : <VideoOff size={18} />}
          <span className="ms-2 small">{isCameraOn ? 'Camera Off' : 'Camera On'}</span>
        </button>

        <button
          type="button"
          className={`btn rounded-pill px-3 ${isScreenSharing ? 'btn-info' : 'btn-outline-light'}`}
          onClick={toggleScreenShare}
        >
          <MonitorUp size={18} />
          <span className="ms-2 small">{isScreenSharing ? 'Stop Share' : 'Share Screen'}</span>
        </button>

        <button
          type="button"
          className="btn btn-danger rounded-pill px-4"
          onClick={leaveRoom}
        >
          <PhoneOff size={18} />
          <span className="ms-2 small">Leave</span>
        </button>
      </div>
    </div>
  );
}

function RemoteParticipantTile({ participant, stream, isDeafened }) {
  const mediaRef = useRef(null);

  useEffect(() => {
    if (mediaRef.current && stream) {
      mediaRef.current.srcObject = stream;
      mediaRef.current.muted = isDeafened;
    }
  }, [stream, isDeafened]);

  const hasVideo = Boolean(stream && stream.getVideoTracks().length > 0 && (participant.isCameraOn || participant.isScreenSharing));

  return (
    <div
      className="cx-card p-3 h-100 d-flex flex-column align-items-center justify-content-center"
      style={{ minHeight: 220 }}
    >
      {stream && (
        <video
          ref={mediaRef}
          autoPlay
          playsInline
          className={hasVideo ? 'w-100 rounded' : 'd-none'}
          style={{ maxHeight: 220, objectFit: 'cover', background: '#000' }}
        />
      )}
      {!hasVideo && <Avatar user={participant.user} size={76} showStatus={false} />}
      <div className="mt-2 fw-semibold small">
        {participant.user?.displayName || participant.user?.username}
      </div>
      <div className="d-flex gap-2 mt-1">
        {participant.isMuted && <span className="badge bg-danger">Muted</span>}
        {participant.isScreenSharing && <span className="badge bg-info text-dark">Screen</span>}
      </div>
    </div>
  );
}
