import { useParams } from 'react-router-dom';
import { useServerData } from '../hooks/useServerData';
import AppLayout from '../layouts/AppLayout';
import ChannelList from '../components/ChannelList';
import MemberListSidebar from '../components/MemberListSidebar';
import ChatWindow from '../components/ChatWindow';
import Loader from '../components/Loader';

export default function ChannelChatPage() {
  const { serverId, channelId } = useParams();
  const { server, permissions, isOwner, voiceSessions, loading, refreshServer } =
    useServerData(serverId);

  if (loading || !server) {
    return (
      <AppLayout>
        <Loader label="Loading channel..." />
      </AppLayout>
    );
  }

  const channel = (server.channels || []).find((c) => c._id === channelId);

  return (
    <AppLayout
      customSidebar={
        <ChannelList
          server={server}
          permissions={permissions}
          isOwner={isOwner}
          voiceSessions={voiceSessions}
          onRefreshServer={refreshServer}
        />
      }
      rightPanel={<MemberListSidebar server={server} />}
    >
      <ChatWindow
        mode="channel"
        targetId={channelId}
        title={`# ${channel?.name || 'channel'}`}
        subtitle={channel?.topic || server.name}
        canModerate={Boolean(isOwner || permissions.manageMessages)}
      />
    </AppLayout>
  );
}
