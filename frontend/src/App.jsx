import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Loader from './components/Loader';

import LandingPage from './pages/LandingPage';
import RegisterPage from './pages/RegisterPage';
import LoginPage from './pages/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import InviteJoinPage from './pages/InviteJoinPage';

import DashboardPage from './pages/DashboardPage';
import FriendsPage from './pages/FriendsPage';
import DirectMessagesPage from './pages/DirectMessagesPage';
import ServerDashboardPage from './pages/ServerDashboardPage';
import ChannelChatPage from './pages/ChannelChatPage';
import VoiceRoomPage from './pages/VoiceRoomPage';
import VideoCallPage from './pages/VideoCallPage';
import DiscoverServersPage from './pages/DiscoverServersPage';
import UserProfilePage from './pages/UserProfilePage';
import NotificationPage from './pages/NotificationPage';
import SettingsPage from './pages/SettingsPage';
import ServerAdminPage from './pages/ServerAdminPage';

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div className="vh-100 d-flex align-items-center justify-content-center">
        <Loader label="Loading ConnectX..." />
      </div>
    );
  }
  return isAuthenticated ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage mode="forgot" />} />
      <Route path="/reset-password" element={<ForgotPasswordPage mode="reset" />} />
      <Route path="/verify-email" element={<ForgotPasswordPage mode="verify" />} />
      <Route path="/invite/:code" element={<InviteJoinPage />} />

      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/friends"
        element={
          <ProtectedRoute>
            <FriendsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/dm/:conversationId"
        element={
          <ProtectedRoute>
            <DirectMessagesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/discover"
        element={
          <ProtectedRoute>
            <DiscoverServersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/notifications"
        element={
          <ProtectedRoute>
            <NotificationPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/settings"
        element={
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/profile"
        element={
          <ProtectedRoute>
            <UserProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/profile/:userId"
        element={
          <ProtectedRoute>
            <UserProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/call/:roomId"
        element={
          <ProtectedRoute>
            <VideoCallPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/servers/:serverId"
        element={
          <ProtectedRoute>
            <ServerDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/servers/:serverId/channels/:channelId"
        element={
          <ProtectedRoute>
            <ChannelChatPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/servers/:serverId/voice/:channelId"
        element={
          <ProtectedRoute>
            <VoiceRoomPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/servers/:serverId/video/:channelId"
        element={
          <ProtectedRoute>
            <VideoCallPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/servers/:serverId/admin"
        element={
          <ProtectedRoute>
            <ServerAdminPage />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
