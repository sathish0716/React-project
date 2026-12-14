import { useEffect, useRef } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useServerData } from '../hooks/useServerData';
import { getSocket } from '../sockets/socket';
import AppLayout from '../layouts/AppLayout';
import ChannelList from '../components/ChannelList';
import MemberListSidebar from '../components/MemberListSidebar';
import VideoCall from '../components/VideoCall';
import Loader from '../components/Loader';

export default function VideoCallPage() {
  const { serverId, channelId, roomId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const callEndSentRef = useRef(false);

  // Mode A: Server video channel
  const isChannelVideo = Boolean(serverId && channelId);
  const { server, permissions, isOwner, voiceSessions, loading, refreshServer } = useServerData(
    isChannelVideo ? serverId : null
  );

  // Mode B: Direct 1:1 / Conversation Voice or Video Call
  const callType = searchParams.get('type') || 'video';
  const peerId = searchParams.get('peer') || '';
  const convId = searchParams.get('conv') || '';

  useEffect(() => {
    callEndSentRef.current = false;
    if (isChannelVideo || !roomId) return undefined;
    return () => {
      if (!callEndSentRef.current) {
        callEndSentRef.current = true;
        getSocket()?.emit('call:end', { targetUserId: peerId, roomId });
      }
    };
  }, [isChannelVideo, peerId, roomId]);

  if (isChannelVideo && (loading || !server)) {
    return (
      <AppLayout>
        <Loader label="Joining video room..." />
      </AppLayout>
    );
  }

  if (isChannelVideo && server) {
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
        <VideoCall
          roomId={`channel-${channelId}`}
          roomType="channel_video"
          roomTitle={`Video: ${channel?.name || 'Video Stage'}`}
          serverId={serverId}
          channelId={channelId}
          enableVideoDefault
          onLeave={() => navigate(`/app/servers/${serverId}`)}
        />
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <VideoCall
        roomId={roomId}
        roomType={callType === 'video' ? 'dm_video' : 'dm_voice'}
        roomTitle={callType === 'video' ? 'Direct Video Call' : 'Direct Voice Call'}
        conversationId={convId || null}
        enableVideoDefault={callType === 'video'}
        onLeave={(isRemoteEnd) => {
          if (!isRemoteEnd && !callEndSentRef.current) {
            callEndSentRef.current = true;
            getSocket()?.emit('call:end', { targetUserId: peerId, roomId });
          } else {
            callEndSentRef.current = true;
          }
          navigate(convId ? `/app/dm/${convId}` : '/app');
        }}
      />
    </AppLayout>
  );
}
