import { useNavigate, useParams } from 'react-router-dom';
import { useServerData } from '../hooks/useServerData';
import AppLayout from '../layouts/AppLayout';
import ChannelList from '../components/ChannelList';
import MemberListSidebar from '../components/MemberListSidebar';
import VoicePanel from '../components/VoicePanel';
import Loader from '../components/Loader';

export default function VoiceRoomPage() {
  const { serverId, channelId } = useParams();
  const navigate = useNavigate();
  const { server, permissions, isOwner, voiceSessions, loading, refreshServer } =
    useServerData(serverId);

  if (loading || !server) {
    return (
      <AppLayout>
        <Loader label="Joining voice room..." />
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
      <VoicePanel
        roomId={`channel-${channelId}`}
        roomType="channel_voice"
        roomTitle={`Voice: ${channel?.name || 'Lounge'}`}
        serverId={serverId}
        channelId={channelId}
        enableVideoDefault={false}
        onLeave={() => navigate(`/app/servers/${serverId}`)}
      />
    </AppLayout>
  );
}
