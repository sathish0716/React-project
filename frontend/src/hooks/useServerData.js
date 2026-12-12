import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import { getSocket } from '../sockets/socket';

export function useServerData(serverId) {
  const [server, setServer] = useState(null);
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState({});
  const [isOwner, setIsOwner] = useState(false);
  const [voiceSessions, setVoiceSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadServer = useCallback(async () => {
    if (!serverId) return;
    try {
      const [srvRes, voiceRes] = await Promise.all([
        api.get(`/servers/${serverId}`),
        api.get(`/servers/${serverId}/voice-sessions`),
      ]);
      setServer(srvRes.data.server);
      setRoles(srvRes.data.roles || []);
      setPermissions(srvRes.data.permissions || {});
      setIsOwner(Boolean(srvRes.data.isOwner));
      setVoiceSessions(voiceRes.data.sessions || []);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load server');
    } finally {
      setLoading(false);
    }
  }, [serverId]);

  useEffect(() => {
    setLoading(true);
    loadServer();
  }, [loadServer]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket || !serverId) return;

    socket.emit('server:join', { serverId });

    const refresh = (payload) => {
      if (!payload?.serverId || payload.serverId === serverId) {
        loadServer();
      }
    };

    const onVoiceUpdated = ({ serverId: sid, session }) => {
      if (sid !== serverId || !session) return;
      setVoiceSessions((prev) => {
        const filtered = prev.filter((s) => s.roomId !== session.roomId);
        return session.status === 'active' ? [...filtered, session] : filtered;
      });
    };

    socket.on('server:updated', refresh);
    socket.on('server:channel_created', refresh);
    socket.on('server:channel_updated', refresh);
    socket.on('server:channel_deleted', refresh);
    socket.on('server:member_joined', refresh);
    socket.on('server:member_left', refresh);
    socket.on('server:voice_updated', onVoiceUpdated);

    return () => {
      socket.off('server:updated', refresh);
      socket.off('server:channel_created', refresh);
      socket.off('server:channel_updated', refresh);
      socket.off('server:channel_deleted', refresh);
      socket.off('server:member_joined', refresh);
      socket.off('server:member_left', refresh);
      socket.off('server:voice_updated', onVoiceUpdated);
    };
  }, [serverId, loadServer]);

  return {
    server,
    roles,
    permissions,
    isOwner,
    voiceSessions,
    loading,
    error,
    refreshServer: loadServer,
  };
}
