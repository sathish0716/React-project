import { io } from 'socket.io-client';

let socket = null;
let onlineListenerAttached = false;

export function connectSocket(token) {
  if (socket && socket.connected) {
    return socket;
  }
  if (socket) {
    socket.disconnect();
  }

  const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;

  socket = io(socketUrl, {
    auth: token ? { token } : undefined,
    withCredentials: true,
    transports: import.meta.env.PROD ? ['websocket'] : ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
  });

  if (!onlineListenerAttached && typeof window !== 'undefined') {
    onlineListenerAttached = true;
    window.addEventListener('online', () => {
      if (socket && !socket.connected) {
        socket.connect();
      }
    });
  }

  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
