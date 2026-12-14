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
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import api from '../services/api';
import { getSocket } from '../sockets/socket';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  checkSecureMediaContext,
  formatMediaError,
  inspectSelectedCandidateType,
  mapIceStateToStatus,
  stopMediaStream,
} from '../utils/media';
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

  const [joinStatus, setJoinStatus] = useState('joining'); // 'joining' | 'connected' | 'error'
  const [mediaError, setMediaError] = useState(null);
  const [turnWarning, setTurnWarning] = useState(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isDeafened, setIsDeafened] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(enableVideoDefault);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [participants, setParticipants] = useState([]);
  const [remoteStreams, setRemoteStreams] = useState({}); // userId -> MediaStream
  const [peerStates, setPeerStates] = useState({}); // userId -> { status, candidateType }

  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const localVideoRef = useRef(null);
  const peersRef = useRef({}); // userId -> RTCPeerConnection
  const pendingIceRef = useRef({}); // userId -> RTCIceCandidateInit[]
  const remoteStreamsRef = useRef({}); // mirror for synchronous cleanup
  const iceTimersRef = useRef({}); // userId -> { connectTimeout, disconnectTimer }
  const iceRestartCountRef = useRef({}); // userId -> number

  const isMountedRef = useRef(true);
  const callSessionIdRef = useRef(0);
  const hasJoinedRoomRef = useRef(false);
  const isRequestingMediaRef = useRef(false);
  const hasEndedCallRef = useRef(false);

  const onLeaveRef = useRef(onLeave);
  const toastRef = useRef(toast);
  onLeaveRef.current = onLeave;
  toastRef.current = toast;

  const iceConfigRef = useRef({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  });

  const attachLocalPreview = useCallback((stream) => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream || null;
    }
  }, []);

  const clearPeerTimers = useCallback((peerUserId) => {
    const timers = iceTimersRef.current[peerUserId];
    if (timers) {
      if (timers.connectTimeout) clearTimeout(timers.connectTimeout);
      if (timers.disconnectTimer) clearTimeout(timers.disconnectTimer);
      delete iceTimersRef.current[peerUserId];
    }
  }, []);

  const closePeer = useCallback(
    (peerUserId) => {
      clearPeerTimers(peerUserId);
      delete iceRestartCountRef.current[peerUserId];

      const pc = peersRef.current[peerUserId];
      if (pc) {
        try {
          pc.onicecandidate = null;
          pc.ontrack = null;
          pc.oniceconnectionstatechange = null;
          pc.onconnectionstatechange = null;
          pc.getSenders?.().forEach((sender) => {
            try {
              if (sender.track) sender.track.stop();
            } catch {
              // ignore
            }
          });
          pc.close();
        } catch {
          // ignore
        }
        delete peersRef.current[peerUserId];
      }
      delete pendingIceRef.current[peerUserId];

      if (remoteStreamsRef.current[peerUserId]) {
        stopMediaStream(remoteStreamsRef.current[peerUserId]);
        delete remoteStreamsRef.current[peerUserId];
      }

      if (isMountedRef.current) {
        setRemoteStreams((prev) => {
          if (!prev[peerUserId]) return prev;
          const next = { ...prev };
          delete next[peerUserId];
          return next;
        });
        setPeerStates((prev) => {
          if (!prev[peerUserId]) return prev;
          const next = { ...prev };
          delete next[peerUserId];
          return next;
        });
      }
    },
    [clearPeerTimers]
  );

  const cleanupAllMediaAndPeers = useCallback(
    (emitLeave = false) => {
      // Invalidate any pending getUserMedia / getDisplayMedia promises
      callSessionIdRef.current += 1;
      isRequestingMediaRef.current = false;

      if (emitLeave && hasJoinedRoomRef.current) {
        hasJoinedRoomRef.current = false;
        getSocket()?.emit('voice:leave', { roomId });
      }

      Object.keys(iceTimersRef.current).forEach(clearPeerTimers);
      Object.keys(peersRef.current).forEach(closePeer);
      Object.keys(remoteStreamsRef.current).forEach((uid) => {
        stopMediaStream(remoteStreamsRef.current[uid]);
        delete remoteStreamsRef.current[uid];
      });

      stopMediaStream(screenStreamRef.current, localVideoRef.current);
      screenStreamRef.current = null;

      stopMediaStream(localStreamRef.current, localVideoRef.current);
      localStreamRef.current = null;

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }

      if (isMountedRef.current) {
        setRemoteStreams({});
        setPeerStates({});
        setIsCameraOn(false);
        setIsScreenSharing(false);
        setIsMuted(false);
        setIsDeafened(false);
        setJoinStatus('joining');
        setParticipants([]);
      }
    },
    [clearPeerTimers, closePeer, roomId]
  );

  const updatePeerState = useCallback((peerUserId, patch) => {
    if (!isMountedRef.current) return;
    setPeerStates((prev) => ({
      ...prev,
      [peerUserId]: { status: 'Connecting', candidateType: null, ...prev[peerUserId], ...patch },
    }));
  }, []);

  const restartPeerIce = useCallback(
    async (peerUserId, manual = false) => {
      const pc = peersRef.current[peerUserId];
      const socket = getSocket();
      if (!pc || !socket || !isMountedRef.current) return;

      const attempts = iceRestartCountRef.current[peerUserId] || 0;
      if (!manual && attempts >= 3) {
        updatePeerState(peerUserId, { status: 'Failed' });
        return;
      }
      iceRestartCountRef.current[peerUserId] = manual ? 0 : attempts + 1;
      updatePeerState(peerUserId, { status: 'Reconnecting' });

      try {
        if (typeof pc.restartIce === 'function') {
          pc.restartIce();
        }
        if (pc.signalingState === 'stable') {
          const offer = await pc.createOffer({ iceRestart: true });
          await pc.setLocalDescription(offer);
          socket.emit('webrtc:offer', {
            roomId,
            targetUserId: peerUserId,
            offer,
            iceRestart: true,
          });
        } else {
          socket.emit('webrtc:ice_restart_request', { roomId, targetUserId: peerUserId });
        }
      } catch {
        socket.emit('webrtc:ice_restart_request', { roomId, targetUserId: peerUserId });
      }
    },
    [roomId, updatePeerState]
  );

  const createPeerConnection = useCallback(
    (peerUserId) => {
      if (peersRef.current[peerUserId]) {
        return peersRef.current[peerUserId];
      }

      const pc = new RTCPeerConnection(iceConfigRef.current);
      peersRef.current[peerUserId] = pc;
      iceRestartCountRef.current[peerUserId] = 0;
      updatePeerState(peerUserId, { status: 'Connecting', candidateType: null });

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          if (track.readyState === 'live') {
            pc.addTrack(track, localStreamRef.current);
          }
        });
      }

      // Connection timeout guard (15s): trigger ICE restart if peer hasn't connected
      iceTimersRef.current[peerUserId] = {
        connectTimeout: setTimeout(() => {
          const currentPc = peersRef.current[peerUserId];
          if (!currentPc || !isMountedRef.current) return;
          if (!['connected', 'completed'].includes(currentPc.iceConnectionState)) {
            restartPeerIce(peerUserId);
          }
        }, 15000),
      };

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
        const stream = event.streams?.[0] || new MediaStream([event.track]);
        remoteStreamsRef.current[peerUserId] = stream;
        if (isMountedRef.current) {
          setRemoteStreams((prev) => ({ ...prev, [peerUserId]: stream }));
        }
      };

      const syncConnectionStatus = async () => {
        if (!isMountedRef.current || peersRef.current[peerUserId] !== pc) return;
        const status = mapIceStateToStatus(pc.iceConnectionState, pc.connectionState);
        updatePeerState(peerUserId, { status });

        if (status === 'Connected') {
          clearPeerTimers(peerUserId);
          iceRestartCountRef.current[peerUserId] = 0;
          const candidateType = await inspectSelectedCandidateType(pc);
          if (candidateType && isMountedRef.current) {
            console.info(`[WebRTC] Peer connected via ICE candidate type: ${candidateType}`);
            updatePeerState(peerUserId, { status: 'Connected', candidateType });
          }
        } else if (pc.iceConnectionState === 'disconnected') {
          const timers = iceTimersRef.current[peerUserId] || {};
          if (!timers.disconnectTimer) {
            timers.disconnectTimer = setTimeout(() => {
              if (peersRef.current[peerUserId]?.iceConnectionState === 'disconnected') {
                restartPeerIce(peerUserId);
              }
            }, 2000);
            iceTimersRef.current[peerUserId] = timers;
          }
        } else if (pc.iceConnectionState === 'failed' || pc.connectionState === 'failed') {
          clearPeerTimers(peerUserId);
          restartPeerIce(peerUserId);
        }
      };

      pc.oniceconnectionstatechange = syncConnectionStatus;
      pc.onconnectionstatechange = syncConnectionStatus;

      return pc;
    },
    [clearPeerTimers, restartPeerIce, roomId, updatePeerState]
  );

  const renegotiateWithPeers = useCallback(async () => {
    const socket = getSocket();
    if (!socket) return;
    for (const [peerId, pc] of Object.entries(peersRef.current)) {
      try {
        if (pc.signalingState !== 'stable') continue;
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('webrtc:offer', { roomId, targetUserId: peerId, offer });
      } catch {
        // Ignore transient renegotiation failure
      }
    }
  }, [roomId]);

  const acquireInitialMedia = useCallback(
    async (wantVideo) => {
      const ctx = checkSecureMediaContext();
      if (!ctx.supported) {
        const err = new Error(
          ctx.reason === 'insecure_context'
            ? 'Insecure HTTP context'
            : 'navigator.mediaDevices unavailable'
        );
        err.name =
          ctx.reason === 'insecure_context' ? 'InsecureContextError' : 'SecurityError';
        err.origin = ctx.origin;
        throw err;
      }

      if (!wantVideo) {
        return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }

      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        });
      } catch (err) {
        if (err?.name === 'OverconstrainedError') {
          return navigator.mediaDevices.getUserMedia({ audio: true, video: true });
        }
        throw err;
      }
    },
    []
  );

  const joinRoom = useCallback(async () => {
    if (isRequestingMediaRef.current) return;

    const mySessionId = ++callSessionIdRef.current;
    isRequestingMediaRef.current = true;
    setJoinStatus('joining');
    setMediaError(null);

    try {
      const { data } = await api.get('/voice/ice-servers');
      if (mySessionId !== callSessionIdRef.current || !isMountedRef.current) return;
      const servers = [...(data.iceServers || [])];
      const extraTurnUrl = import.meta.env.VITE_TURN_URL;
      if (extraTurnUrl && !servers.some((s) => String(s.urls).includes(extraTurnUrl))) {
        servers.push({ urls: extraTurnUrl });
      }
      if (servers.length) {
        iceConfigRef.current = { iceServers: servers };
      }
      setTurnWarning(data.turnConfigured ? null : data.warning || 'TURN server not configured — cross-network calls may fail.');
    } catch {
      setTurnWarning('Unable to fetch ICE server config — using STUN only.');
    }

    let acquiredStream = null;
    let cameraActive = false;
    let audioActive = false;

    try {
      acquiredStream = await acquireInitialMedia(enableVideoDefault);
    } catch (err) {
      if (mySessionId !== callSessionIdRef.current || !isMountedRef.current) {
        return;
      }

      const formatted = formatMediaError(err);
      setMediaError(formatted);

      // If video failed (e.g. no webcam), try audio-only so voice still connects unless user denied all
      if (enableVideoDefault && (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError')) {
        try {
          acquiredStream = await acquireInitialMedia(false);
        } catch {
          // Continue in listen-only mode with clear error banner
        }
      }
    } finally {
      if (mySessionId === callSessionIdRef.current) {
        isRequestingMediaRef.current = false;
      }
    }

    // Critical async leak guard: if user left/unmounted while getUserMedia was pending, stop immediately!
    if (mySessionId !== callSessionIdRef.current || !isMountedRef.current) {
      stopMediaStream(acquiredStream);
      return;
    }

    if (acquiredStream) {
      localStreamRef.current = acquiredStream;
      cameraActive = acquiredStream.getVideoTracks().some((t) => t.readyState === 'live');
      audioActive = acquiredStream.getAudioTracks().some((t) => t.readyState === 'live');
      attachLocalPreview(cameraActive ? acquiredStream : null);

      if (Object.keys(peersRef.current).length > 0) {
        Object.values(peersRef.current).forEach((pc) => {
          acquiredStream.getTracks().forEach((track) => {
            pc.addTrack(track, acquiredStream);
          });
        });
        renegotiateWithPeers();
      }
    }

    setIsCameraOn(cameraActive);
    setIsMuted(!audioActive);

    const socket = getSocket();
    if (socket) {
      hasJoinedRoomRef.current = true;
      socket.emit('voice:join', {
        roomId,
        roomType,
        serverId,
        channelId,
        conversationId,
        isMuted: !audioActive,
        isCameraOn: cameraActive,
      });
    }
    setJoinStatus(acquiredStream ? 'connected' : 'error');
  }, [
    acquireInitialMedia,
    attachLocalPreview,
    channelId,
    conversationId,
    enableVideoDefault,
    renegotiateWithPeers,
    roomId,
    roomType,
    serverId,
  ]);

  const leaveRoom = useCallback(
    (isRemoteEnd = false) => {
      if (hasEndedCallRef.current) return;
      hasEndedCallRef.current = true;
      cleanupAllMediaAndPeers(true);
      if (onLeaveRef.current) onLeaveRef.current(isRemoteEnd);
    },
    [cleanupAllMediaAndPeers]
  );

  // Keep <video> preview bound whenever camera or screen share toggles
  useEffect(() => {
    if (isScreenSharing && screenStreamRef.current) {
      attachLocalPreview(screenStreamRef.current);
    } else if (isCameraOn && localStreamRef.current) {
      attachLocalPreview(localStreamRef.current);
    } else {
      attachLocalPreview(null);
    }
  }, [isCameraOn, isScreenSharing, attachLocalPreview]);

  // Lifecycle effect: deferred 0ms start avoids React StrictMode duplicate getUserMedia locks;
  // cleanup stops all tracks synchronously and handles pagehide/beforeunload.
  useEffect(() => {
    isMountedRef.current = true;
    hasEndedCallRef.current = false;

    const timer = setTimeout(() => {
      if (isMountedRef.current) {
        joinRoom();
      }
    }, 0);

    const handleUnload = () => {
      cleanupAllMediaAndPeers(true);
    };

    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);

    return () => {
      clearTimeout(timer);
      isMountedRef.current = false;
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);
      cleanupAllMediaAndPeers(true);
    };
  }, [cleanupAllMediaAndPeers, joinRoom, roomId]);

  // Socket signaling listeners
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onParticipants = async ({ roomId: rid, participants: list }) => {
      if (rid !== roomId || !isMountedRef.current) return;
      setParticipants(list || []);

      for (const p of list || []) {
        const peerId = p.user?._id;
        if (!peerId || peerId === user?._id) continue;
        const pc = createPeerConnection(peerId);
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('webrtc:offer', { roomId, targetUserId: peerId, offer });
        } catch {
          // ignore
        }
      }
    };

    const onUserJoined = ({ roomId: rid, participant }) => {
      if (rid !== roomId || !participant || !isMountedRef.current) return;
      setParticipants((prev) => {
        if (prev.some((p) => p.user?._id === participant.user?._id)) return prev;
        return [...prev, participant];
      });
    };

    const onUserLeft = ({ roomId: rid, userId: leftId }) => {
      if (rid !== roomId || !isMountedRef.current) return;
      setParticipants((prev) => prev.filter((p) => p.user?._id !== leftId));
      closePeer(leftId);
    };

    const onStateChanged = ({ roomId: rid, userId: uid, ...state }) => {
      if (rid !== roomId || !isMountedRef.current) return;
      setParticipants((prev) =>
        prev.map((p) => (p.user?._id === uid ? { ...p, ...state } : p))
      );
    };

    const onOffer = async ({ roomId: rid, fromUserId, offer }) => {
      if (rid !== roomId || !isMountedRef.current) return;
      try {
        const pc = createPeerConnection(fromUserId);
        const isPolite = (user?._id || '') < fromUserId;
        if (pc.signalingState !== 'stable') {
          if (!isPolite) return;
          await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
        }
        await pc.setRemoteDescription(new RTCSessionDescription(offer));

        const queued = pendingIceRef.current[fromUserId] || [];
        for (const cand of queued) {
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        pendingIceRef.current[fromUserId] = [];

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', { roomId, targetUserId: fromUserId, answer });
      } catch {
        // ignore stale offer
      }
    };

    const onIceRestartRequest = ({ roomId: rid, fromUserId }) => {
      if (rid !== roomId || !isMountedRef.current) return;
      restartPeerIce(fromUserId, true);
    };

    const handleNetworkOrSocketRecover = () => {
      if (!isMountedRef.current || !hasJoinedRoomRef.current) return;
      socket.emit('voice:join', {
        roomId,
        roomType,
        serverId,
        channelId,
        conversationId,
        isMuted: !localStreamRef.current?.getAudioTracks().some((t) => t.enabled && t.readyState === 'live'),
        isCameraOn: Boolean(localStreamRef.current?.getVideoTracks().some((t) => t.readyState === 'live')),
      });
      Object.entries(peersRef.current).forEach(([peerId, pc]) => {
        if (['disconnected', 'failed'].includes(pc.iceConnectionState)) {
          restartPeerIce(peerId, true);
        }
      });
    };

    const onAnswer = async ({ roomId: rid, fromUserId, answer }) => {
      if (rid !== roomId || !isMountedRef.current) return;
      const pc = peersRef.current[fromUserId];
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
        const queued = pendingIceRef.current[fromUserId] || [];
        for (const cand of queued) {
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        pendingIceRef.current[fromUserId] = [];
      } catch {
        // ignore
      }
    };

    const onIceCandidate = async ({ roomId: rid, fromUserId, candidate }) => {
      if (rid !== roomId || !isMountedRef.current) return;
      const pc = peersRef.current[fromUserId];
      if (pc && pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
      } else {
        if (!pendingIceRef.current[fromUserId]) pendingIceRef.current[fromUserId] = [];
        pendingIceRef.current[fromUserId].push(candidate);
      }
    };

    const onCallRejected = ({ roomId: rid, reason }) => {
      if (rid !== roomId || hasEndedCallRef.current) return;
      toastRef.current?.info(reason || 'Call declined');
      leaveRoom(true);
    };

    const onCallEnded = ({ roomId: rid, byUserId }) => {
      if (rid !== roomId || hasEndedCallRef.current || byUserId === user?._id) return;
      toastRef.current?.info('Call ended');
      leaveRoom(true);
    };

    socket.on('voice:participants', onParticipants);
    socket.on('voice:user_joined', onUserJoined);
    socket.on('voice:user_left', onUserLeft);
    socket.on('voice:state_changed', onStateChanged);
    socket.on('webrtc:offer', onOffer);
    socket.on('webrtc:answer', onAnswer);
    socket.on('webrtc:ice_candidate', onIceCandidate);
    socket.on('webrtc:ice_restart_request', onIceRestartRequest);
    socket.on('call:rejected', onCallRejected);
    socket.on('call:ended', onCallEnded);
    socket.on('connect', handleNetworkOrSocketRecover);
    window.addEventListener('online', handleNetworkOrSocketRecover);

    return () => {
      socket.off('voice:participants', onParticipants);
      socket.off('voice:user_joined', onUserJoined);
      socket.off('voice:user_left', onUserLeft);
      socket.off('voice:state_changed', onStateChanged);
      socket.off('webrtc:offer', onOffer);
      socket.off('webrtc:answer', onAnswer);
      socket.off('webrtc:ice_candidate', onIceCandidate);
      socket.off('webrtc:ice_restart_request', onIceRestartRequest);
      socket.off('call:rejected', onCallRejected);
      socket.off('call:ended', onCallEnded);
      socket.off('connect', handleNetworkOrSocketRecover);
      window.removeEventListener('online', handleNetworkOrSocketRecover);
    };
  }, [
    channelId,
    closePeer,
    conversationId,
    createPeerConnection,
    leaveRoom,
    restartPeerIce,
    roomId,
    roomType,
    serverId,
    user?._id,
  ]);

  const emitVoiceState = useCallback(
    (patch) => {
      getSocket()?.emit('voice:state', { roomId, ...patch });
    },
    [roomId]
  );

  const toggleMute = async () => {
    const next = !isMuted;
    if (!next && (!localStreamRef.current || localStreamRef.current.getAudioTracks().length === 0)) {
      const ctx = checkSecureMediaContext();
      if (!ctx.supported) {
        setMediaError(
          formatMediaError({
            name: ctx.reason === 'insecure_context' ? 'InsecureContextError' : 'SecurityError',
            origin: ctx.origin,
          })
        );
        return;
      }
      try {
        const mySessionId = callSessionIdRef.current;
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (mySessionId !== callSessionIdRef.current || !isMountedRef.current) {
          stopMediaStream(audioStream);
          return;
        }
        const audioTrack = audioStream.getAudioTracks()[0];
        if (!localStreamRef.current) localStreamRef.current = new MediaStream();
        localStreamRef.current.addTrack(audioTrack);
        Object.values(peersRef.current).forEach((pc) => {
          pc.addTrack(audioTrack, localStreamRef.current);
        });
        await renegotiateWithPeers();
        setMediaError(null);
      } catch (err) {
        const formatted = formatMediaError(err);
        setMediaError(formatted);
        toastRef.current?.error(formatted.message);
        return;
      }
    }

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
      const ctx = checkSecureMediaContext();
      if (!ctx.supported) {
        const formatted = formatMediaError({
          name: ctx.reason === 'insecure_context' ? 'InsecureContextError' : 'SecurityError',
          origin: ctx.origin,
        });
        setMediaError(formatted);
        toastRef.current?.error(formatted.message);
        return;
      }

      const mySessionId = callSessionIdRef.current;
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        });
        if (mySessionId !== callSessionIdRef.current || !isMountedRef.current) {
          stopMediaStream(camStream);
          return;
        }

        const videoTrack = camStream.getVideoTracks()[0];
        if (!localStreamRef.current) localStreamRef.current = new MediaStream();

        // Stop any stale video tracks first
        localStreamRef.current.getVideoTracks().forEach((oldTrack) => {
          oldTrack.stop();
          localStreamRef.current.removeTrack(oldTrack);
        });

        localStreamRef.current.addTrack(videoTrack);

        let needsRenegotiation = false;
        Object.values(peersRef.current).forEach((pc) => {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video' || s.track === null);
          if (sender && !isScreenSharing) {
            sender.replaceTrack(videoTrack).catch(() => {});
          } else if (!sender) {
            pc.addTrack(videoTrack, localStreamRef.current);
            needsRenegotiation = true;
          }
        });

        if (needsRenegotiation) {
          await renegotiateWithPeers();
        }

        if (!isScreenSharing) {
          attachLocalPreview(localStreamRef.current);
        }
        setMediaError(null);
        setIsCameraOn(true);
        emitVoiceState({ isCameraOn: true });
      } catch (err) {
        const formatted = formatMediaError(err);
        setMediaError(formatted);
        toastRef.current?.error(formatted.message);
      }
      return;
    }

    // Turning Camera OFF: actually stop & release the hardware camera track!
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((t) => {
        t.stop();
        localStreamRef.current.removeTrack(t);
      });
    }

    if (!isScreenSharing) {
      Object.values(peersRef.current).forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          sender.replaceTrack(null).catch(() => {});
        }
      });
      attachLocalPreview(null);
    }

    setIsCameraOn(false);
    emitVoiceState({ isCameraOn: false });
  };

  const stopScreenShareInternal = useCallback(() => {
    stopMediaStream(screenStreamRef.current);
    screenStreamRef.current = null;
    setIsScreenSharing(false);
    emitVoiceState({ isScreenSharing: false });

    const camTrack = localStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') || null;
    Object.values(peersRef.current).forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) {
        sender.replaceTrack(camTrack).catch(() => {});
      }
    });

    attachLocalPreview(camTrack ? localStreamRef.current : null);
  }, [attachLocalPreview, emitVoiceState]);

  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      stopScreenShareInternal();
      return;
    }

    const ctx = checkSecureMediaContext();
    if (!ctx.supported || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      toastRef.current?.error('Screen sharing requires HTTPS (or localhost) in a supported browser.');
      return;
    }

    const mySessionId = callSessionIdRef.current;
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      if (mySessionId !== callSessionIdRef.current || !isMountedRef.current) {
        stopMediaStream(displayStream);
        return;
      }

      screenStreamRef.current = displayStream;
      const screenTrack = displayStream.getVideoTracks()[0];

      let needsRenegotiation = false;
      Object.values(peersRef.current).forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video' || s.track === null);
        if (sender) {
          sender.replaceTrack(screenTrack).catch(() => {});
        } else {
          pc.addTrack(screenTrack, displayStream);
          needsRenegotiation = true;
        }
      });

      if (needsRenegotiation) {
        await renegotiateWithPeers();
      }

      attachLocalPreview(displayStream);

      screenTrack.onended = () => {
        if (isMountedRef.current) {
          stopScreenShareInternal();
        } else {
          stopMediaStream(displayStream);
        }
      };

      setIsScreenSharing(true);
      emitVoiceState({ isScreenSharing: true });
    } catch {
      toastRef.current?.info('Screen sharing cancelled');
    }
  };

  const handleRetryPermissions = () => {
    cleanupAllMediaAndPeers(true);
    joinRoom();
  };

  const hasLiveLocalVideo =
    (isCameraOn && Boolean(localStreamRef.current?.getVideoTracks().some((t) => t.readyState === 'live'))) ||
    (isScreenSharing && Boolean(screenStreamRef.current?.getVideoTracks().some((t) => t.readyState === 'live')));

  const peerStatusList = Object.values(peerStates).map((p) => p.status);
  const overallStatus =
    joinStatus === 'joining'
      ? 'Connecting'
      : peerStatusList.includes('Failed')
        ? 'Failed'
        : peerStatusList.includes('Reconnecting')
          ? 'Reconnecting'
          : peerStatusList.includes('Disconnected')
            ? 'Disconnected'
            : peerStatusList.includes('Connecting')
              ? 'Connecting'
              : 'Connected';

  const statusBadgeClass =
    overallStatus === 'Connected'
      ? 'bg-success bg-opacity-25 text-success'
      : overallStatus === 'Reconnecting' || overallStatus === 'Connecting'
        ? 'bg-warning bg-opacity-25 text-warning'
        : 'bg-danger bg-opacity-25 text-danger';

  return (
    <div className="d-flex flex-column h-100 p-3">
      {/* Header */}
      <div className="d-flex align-items-center justify-content-between mb-3">
        <div>
          <h5 className="fw-bold mb-0">{roomTitle}</h5>
          <span className="small text-secondary">
            {joinStatus === 'joining'
              ? 'Requesting device permissions & connecting...'
              : joinStatus === 'connected'
                ? `${overallStatus} via WebRTC`
                : 'Media permissions required'}{' '}
            • {participants.length} participant(s)
          </span>
        </div>
        <span className={`badge px-3 py-2 ${statusBadgeClass}`}>
          <Users size={14} className="me-1" />
          {overallStatus}
        </span>
      </div>

      {/* TURN Relay Unavailable Notice */}
      {turnWarning && (
        <div
          className="cx-card px-3 py-2 mb-3 border-info d-flex align-items-center gap-2 small"
          role="status"
        >
          <AlertTriangle size={16} className="text-info flex-shrink-0" />
          <span className="text-secondary">{turnWarning}</span>
        </div>
      )}

      {/* Permission / Secure Context / Device Error Banner */}
      {mediaError && (
        <div
          className="cx-card p-3 mb-3 border-warning d-flex flex-wrap align-items-center justify-content-between gap-3"
          role="alert"
        >
          <div className="d-flex align-items-start gap-2">
            <AlertTriangle size={20} className="text-warning flex-shrink-0 mt-1" />
            <div>
              <div className="fw-bold small text-warning">
                {mediaError.title} ({mediaError.code})
              </div>
              <div className="small">{mediaError.message}</div>
              <div className="small text-secondary mt-1">{mediaError.hint}</div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm cx-btn-gradient d-flex align-items-center gap-1"
            onClick={handleRetryPermissions}
          >
            <RefreshCw size={14} /> Retry Camera &amp; Mic
          </button>
        </div>
      )}

      {/* Video / Participant Grid */}
      <div className="flex-grow-1 overflow-y-auto">
        {joinStatus === 'joining' && participants.length === 0 && !mediaError ? (
          <div className="cx-card p-5 text-center mb-3">
            <div className="cx-loader-ring mx-auto mb-3" />
            <h6 className="fw-bold mb-1">Joining {roomTitle}...</h6>
            <p className="small text-secondary mb-0">
              Please allow camera and microphone access if prompted by your browser.
            </p>
          </div>
        ) : (
          <div className="row g-3">
            {/* Local tile */}
            <div className="col-12 col-md-6 col-xl-4">
              <div
                className="cx-card p-3 h-100 d-flex flex-column align-items-center justify-content-center position-relative"
                style={{ minHeight: 220 }}
              >
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={hasLiveLocalVideo ? 'w-100 rounded' : 'd-none'}
                  style={{ maxHeight: 220, objectFit: 'cover', background: '#000' }}
                />
                {!hasLiveLocalVideo && <Avatar user={user} size={76} showStatus={false} />}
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
                      peerState={peerStates[peerId]}
                      onReconnect={() => restartPeerIce(peerId, true)}
                    />
                  </div>
                );
              })}
          </div>
        )}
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

function RemoteParticipantTile({ participant, stream, isDeafened, peerState, onReconnect }) {
  const mediaRef = useRef(null);

  useEffect(() => {
    const el = mediaRef.current;
    if (el) {
      el.srcObject = stream || null;
      el.muted = isDeafened;
    }
    return () => {
      if (el) {
        el.srcObject = null;
      }
    };
  }, [stream, isDeafened]);

  const hasVideo = Boolean(
    stream &&
      stream.getVideoTracks().some((t) => t.readyState === 'live') &&
      (participant.isCameraOn || participant.isScreenSharing)
  );

  const connStatus = peerState?.status || 'Connecting';
  const candLabel =
    peerState?.candidateType === 'relay'
      ? 'TURN Relay'
      : peerState?.candidateType === 'srflx'
        ? 'STUN'
        : peerState?.candidateType === 'host'
          ? 'Direct'
          : null;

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
      <div className="d-flex flex-wrap justify-content-center gap-1 mt-1">
        <span
          className={`badge ${
            connStatus === 'Connected'
              ? 'bg-success bg-opacity-25 text-success'
              : connStatus === 'Failed' || connStatus === 'Disconnected'
                ? 'bg-danger'
                : 'bg-warning text-dark'
          }`}
        >
          {connStatus}
        </span>
        {candLabel && <span className="badge bg-secondary">{candLabel}</span>}
        {participant.isMuted && <span className="badge bg-danger">Muted</span>}
        {participant.isScreenSharing && <span className="badge bg-info text-dark">Screen</span>}
      </div>
      {(connStatus === 'Failed' || connStatus === 'Disconnected') && onReconnect && (
        <button
          type="button"
          className="btn btn-sm btn-outline-warning mt-2"
          onClick={onReconnect}
        >
          <RefreshCw size={12} className="me-1" /> Reconnect
        </button>
      )}
    </div>
  );
}
