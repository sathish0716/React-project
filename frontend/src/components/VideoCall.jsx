import VoicePanel from './VoicePanel';

export default function VideoCall(props) {
  return <VoicePanel {...props} enableVideoDefault={props.enableVideoDefault ?? true} />;
}
