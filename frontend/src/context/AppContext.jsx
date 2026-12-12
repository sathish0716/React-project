import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';
import { getSocket } from '../sockets/socket';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();

  const [servers, setServers] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [friendsData, setFriendsData] = useState({
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
    blockedUsers: [],
  });
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [incomingCall, setIncomingCall] = useState(null);
  const [activeVoiceRoom, setActiveVoiceRoom] = useState(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const loadServers = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const { data } = await api.get('/servers');
      setServers(data.servers || []);
    } catch {
      // handled gracefully
    }
  }, [isAuthenticated]);

  const loadConversations = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const { data } = await api.get('/messages/conversations');
      setConversations(data.conversations || []);
    } catch {
      // handled gracefully
    }
  }, [isAuthenticated]);

  const loadFriends = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const { data } = await api.get('/friends');
      setFriendsData({
        friends: data.friends || [],
        incomingRequests: data.incomingRequests || [],
        outgoingRequests: data.outgoingRequests || [],
        blockedUsers: data.blockedUsers || [],
      });
    } catch {
      // handled gracefully
    }
  }, [isAuthenticated]);

  const loadNotifications = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data.notifications || []);
      setUnreadNotifications(data.unreadCount || 0);
    } catch {
      // handled gracefully
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      loadServers();
      loadConversations();
      loadFriends();
      loadNotifications();
    } else {
      setServers([]);
      setConversations([]);
      setNotifications([]);
      setUnreadNotifications(0);
    }
  }, [isAuthenticated, loadServers, loadConversations, loadFriends, loadNotifications]);

  // Real-time Socket.IO event listeners
  useEffect(() => {
    if (!isAuthenticated) return;
    const socket = getSocket();
    if (!socket) return;

    const onNotification = (notif) => {
      setNotifications((prev) => [notif, ...prev]);
      setUnreadNotifications((c) => c + 1);
      if (notif.type !== 'new_message') {
        toast.info(notif.title);
      }
    };

    const onFriendUpdate = () => {
      loadFriends();
    };

    const onFriendRequest = (req) => {
      loadFriends();
      toast.info(`Friend request from ${req?.sender?.displayName || req?.sender?.username}`);
    };

    const onConvUpdated = () => {
      loadConversations();
    };

    const onServerUpdated = () => {
      loadServers();
    };

    const onKickedOrBanned = ({ serverName }) => {
      loadServers();
      toast.warning(`You were removed from ${serverName || 'a server'}`);
    };

    const onIncomingCall = (payload) => {
      setIncomingCall(payload);
    };

    const onCallEnded = () => {
      setIncomingCall(null);
    };

    const onUserStatus = ({ userId, status, customStatus, lastSeen }) => {
      setFriendsData((prev) => ({
        ...prev,
        friends: prev.friends.map((f) =>
          f.user._id === userId ? { ...f, user: { ...f.user, status, customStatus, lastSeen } } : f
        ),
      }));
      setConversations((prev) =>
        prev.map((conv) => ({
          ...conv,
          participants: conv.participants.map((p) =>
            p._id === userId ? { ...p, status, customStatus, lastSeen } : p
          ),
        }))
      );
    };

    socket.on('notification:new', onNotification);
    socket.on('friend:updated', onFriendUpdate);
    socket.on('friend:request_received', onFriendRequest);
    socket.on('conversation:updated', onConvUpdated);
    socket.on('conversation:created', onConvUpdated);
    socket.on('server:updated', onServerUpdated);
    socket.on('server:deleted', onServerUpdated);
    socket.on('server:channel_created', onServerUpdated);
    socket.on('server:channel_updated', onServerUpdated);
    socket.on('server:channel_deleted', onServerUpdated);
    socket.on('server:kicked', onKickedOrBanned);
    socket.on('server:banned', onKickedOrBanned);
    socket.on('call:incoming', onIncomingCall);
    socket.on('call:ended', onCallEnded);
    socket.on('user:status_changed', onUserStatus);

    return () => {
      socket.off('notification:new', onNotification);
      socket.off('friend:updated', onFriendUpdate);
      socket.off('friend:request_received', onFriendRequest);
      socket.off('conversation:updated', onConvUpdated);
      socket.off('conversation:created', onConvUpdated);
      socket.off('server:updated', onServerUpdated);
      socket.off('server:deleted', onServerUpdated);
      socket.off('server:channel_created', onServerUpdated);
      socket.off('server:channel_updated', onServerUpdated);
      socket.off('server:channel_deleted', onServerUpdated);
      socket.off('server:kicked', onKickedOrBanned);
      socket.off('server:banned', onKickedOrBanned);
      socket.off('call:incoming', onIncomingCall);
      socket.off('call:ended', onCallEnded);
      socket.off('user:status_changed', onUserStatus);
    };
  }, [isAuthenticated, user?._id, loadFriends, loadConversations, loadServers, toast]);

  return (
    <AppContext.Provider
      value={{
        servers,
        setServers,
        loadServers,
        conversations,
        setConversations,
        loadConversations,
        friendsData,
        loadFriends,
        notifications,
        setNotifications,
        unreadNotifications,
        setUnreadNotifications,
        loadNotifications,
        incomingCall,
        setIncomingCall,
        activeVoiceRoom,
        setActiveVoiceRoom,
        mobileDrawerOpen,
        setMobileDrawerOpen,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
