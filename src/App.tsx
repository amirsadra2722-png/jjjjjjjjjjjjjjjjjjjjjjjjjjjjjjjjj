import { useCallback, useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import type { ParticipantRole, VisualEffectsConfig } from './shared/types.ts';
import {
  canParticipantToggleMic,
  generateMeetCode,
  sanitizeRoomCode,
} from './shared/roomLogic.ts';
import { meetSounds } from './utils/meetSounds.ts';
import { useClassroomSocket } from './hooks/useClassroomSocket.ts';
import { MeetLanding } from './components/MeetLanding.tsx';
import { PreJoinLobby } from './components/PreJoinLobby.tsx';
import { MeetRoom } from './components/MeetRoom.tsx';
import { PostCallScreen } from './components/PostCallScreen.tsx';
import { SettingsModal } from './components/MeetModals.tsx';
import { VisualEffectsModal } from './components/VisualEffectsModal.tsx';
import { useEffectsStream } from './hooks/useEffectsStream.ts';

type AppScreen = 'landing' | 'lobby' | 'room' | 'postcall';

function getInitialParticipantId(): string {
  try {
    const existing = window.sessionStorage.getItem('kls_participant_id');
    if (existing) return existing;
    const next = `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    window.sessionStorage.setItem('kls_participant_id', next);
    return next;
  } catch {
    return `u-${Math.random().toString(36).slice(2, 9)}`;
  }
}

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('landing');
  const [roomId, setRoomId] = useState<string>('');
  const [roomTitle, setRoomTitle] = useState<string>('کلاس مجازی');
  const [defaultAsHost, setDefaultAsHost] = useState(false);
  const [participantId] = useState<string>(getInitialParticipantId);
  const [userName, setUserName] = useState<string>(() => {
    try {
      return window.localStorage.getItem('kls_user_name') ?? '';
    } catch {
      return '';
    }
  });
  const [userRole, setUserRole] = useState<ParticipantRole>('student');

  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [visualEffects, setVisualEffects] = useState<VisualEffectsConfig>({
    background: 'none',
    filter: 'normal',
    overlay: 'none',
    studioLight: false,
  });
  const [effectsOpen, setEffectsOpen] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioInput, setSelectedAudioInput] = useState('');
  const [selectedVideoInput, setSelectedVideoInput] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [leaveReason, setLeaveReason] = useState<'left' | 'removed' | 'ended'>('left');
  const [endedByName, setEndedByName] = useState<string | undefined>(undefined);

  const toastTimerRef = useRef<number | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const micOnRef = useRef(micOn);
  const camOnRef = useRef(camOn);

  micOnRef.current = micOn;
  camOnRef.current = camOn;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  }, []);

  const stopMediaStream = useCallback((stream: MediaStream | null) => {
    if (!stream) return;
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }, []);

  const acquireUserMedia = useCallback(
    async (wantMic: boolean, wantCam: boolean) => {
      if (!wantMic && !wantCam) {
        stopMediaStream(localStreamRef.current);
        localStreamRef.current = null;
        setLocalStream(null);
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError('دسترسی به دوربین یا میکروفون در این مرورگر در دسترس نیست.');
        return;
      }

      try {
        stopMediaStream(localStreamRef.current);
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: wantMic
            ? selectedAudioInput
              ? { deviceId: { exact: selectedAudioInput } }
              : true
            : false,
          video: wantCam
            ? selectedVideoInput
              ? { deviceId: { exact: selectedVideoInput }, width: { ideal: 1280 }, height: { ideal: 720 } }
              : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }
            : false,
        });
        localStreamRef.current = stream;
        setLocalStream(stream);
        setMediaError(null);

        const list = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        setDevices(list);
      } catch {
        setMediaError('اجازه دسترسی به دوربین/میکروفون داده نشد؛ در حالت آواتار شرکت می‌کنید.');
      }
    },
    [selectedAudioInput, selectedVideoInput, stopMediaStream],
  );

  // Clean up streams on unmount
  useEffect(() => {
    return () => {
      stopMediaStream(localStreamRef.current);
      stopMediaStream(screenStreamRef.current);
    };
  }, [stopMediaStream]);

  // Real microphone level analyzer for speaking rings
  const socketRefUpdateSpeaking = useRef<(speaking: boolean) => void>(() => {});
  useEffect(() => {
    if (!localStream || !micOn) {
      setAudioLevel(0);
      socketRefUpdateSpeaking.current(false);
      return;
    }
    const audioTracks = localStream.getAudioTracks();
    if (audioTracks.length === 0) return;

    let rafId = 0;
    let ctx: AudioContext | null = null;
    let lastSpeaking = false;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(localStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const sample = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) sum += data[i] ?? 0;
        const avg = sum / data.length / 255;
        setAudioLevel(Math.min(1, avg * 3.5));

        const speakingNow = avg > 0.045;
        if (speakingNow !== lastSpeaking) {
          lastSpeaking = speakingNow;
          socketRefUpdateSpeaking.current(speakingNow);
        }
        rafId = window.requestAnimationFrame(sample);
      };
      rafId = window.requestAnimationFrame(sample);
    } catch {
      // ignore audio context restriction
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (ctx) ctx.close().catch(() => {});
    };
  }, [localStream, micOn]);

  // تصویر دوربین بعد از اعمال افکت‌های واقعی (محو/پس‌زمینه/فیلتر/انیمیشن)
  const effectsStream = useEffectsStream(localStream, visualEffects, camOn);

  const socket = useClassroomSocket({
    localStream: screenStream ?? effectsStream,
    onForceMuted: (byHostName) => {
      setMicOn(false);
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
      showToast(`میکروفون شما توسط ${byHostName} بسته شد`);
    },
    onMicGranted: (byHostName) => {
      showToast(`${byHostName} به شما اجازه صحبت داد — اکنون می‌توانید میکروفون را باز کنید`);
    },
    onRemovedFromRoom: (reason, byName) => {
      stopMediaStream(localStreamRef.current);
      stopMediaStream(screenStreamRef.current);
      localStreamRef.current = null;
      screenStreamRef.current = null;
      setLocalStream(null);
      setScreenStream(null);
      setLeaveReason(reason);
      setEndedByName(byName);
      setScreen('postcall');
    },
    onToast: showToast,
  });

  useEffect(() => {
    socketRefUpdateSpeaking.current = (speaking: boolean) => {
      if (screen === 'room') {
        socket.updateSelf({ isSpeaking: speaking });
      }
    };
  }, [screen, socket]);

  // URL query parameter routing (?room=xxx & ?autostart=1)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paramRoom = sanitizeRoomCode(params.get('room') ?? '');
    const autostart = params.get('autostart') === '1';

    if (paramRoom) {
      setRoomId(paramRoom);
      if (autostart) {
        const autoName = userName.trim() || 'استاد کلاس';
        setUserName(autoName);
        setUserRole('host');
        setScreen('room');
        socket.connectAndJoin({
          roomId: paramRoom,
          participantId,
          name: autoName,
          role: 'host',
          micOn: false,
          camOn: false,
          title: 'کلاس مجازی',
        });
      } else {
        setScreen('lobby');
      }
    } else if (autostart) {
      const code = generateMeetCode();
      const autoName = userName.trim() || 'استاد کلاس';
      setRoomId(code);
      setUserName(autoName);
      setUserRole('host');
      setScreen('room');
      socket.connectAndJoin({
        roomId: code,
        participantId,
        name: autoName,
        role: 'host',
        micOn: false,
        camOn: false,
        title: 'کلاس مجازی',
      });
    }
    // Run only once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enterLobby = (nextRoomId: string, options: { asHost: boolean; title?: string }) => {
    setRoomId(nextRoomId);
    setDefaultAsHost(options.asHost);
    if (options.title) setRoomTitle(options.title);
    const url = new URL(window.location.href);
    url.searchParams.set('room', nextRoomId);
    window.history.replaceState({}, '', url.toString());
    setScreen('lobby');
  };

  useEffect(() => {
    if (screen !== 'room' || !socket.room) return;
    const me = socket.room.participants.find((p) => p.id === participantId);
    if (me && !me.micOn && micOnRef.current) {
      setMicOn(false);
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
    }
  }, [screen, socket.room, participantId]);

  const handleToggleMic = async () => {
    const next = !micOnRef.current;
    if (next && screen === 'room' && socket.room) {
      const me = socket.room.participants.find((p) => p.id === participantId);
      if (me && !canParticipantToggleMic(socket.room, me)) {
        meetSounds.play('micOff');
        showToast('ابتدا دست خود را بلند کنید تا استاد اجازه صحبت بدهد.');
        return;
      }
    }
    meetSounds.play(next ? 'micOn' : 'micOff');
    setMicOn(next);
    if (next && (!localStreamRef.current || localStreamRef.current.getAudioTracks().length === 0)) {
      await acquireUserMedia(true, camOnRef.current);
    } else {
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = next;
      });
    }
    if (screen === 'room') {
      socket.updateSelf({ micOn: next, isSpeaking: next ? undefined : false });
    }
  };

  const handleToggleCam = async () => {
    const next = !camOnRef.current;
    setCamOn(next);
    if (next && (!localStreamRef.current || localStreamRef.current.getVideoTracks().length === 0)) {
      await acquireUserMedia(micOnRef.current, true);
    } else {
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.enabled = next;
      });
    }
    if (screen === 'room') {
      socket.updateSelf({ camOn: next });
    }
  };

  const handleToggleHand = () => {
    const me = socket.room?.participants.find((p) => p.id === participantId);
    const next = !(me?.handRaised ?? false);
    if (next) meetSounds.play('handRaise');
    socket.updateSelf({ handRaised: next });
  };

  const handleToggleScreenShare = async () => {
    if (screenStreamRef.current) {
      stopMediaStream(screenStreamRef.current);
      screenStreamRef.current = null;
      setScreenStream(null);
      socket.updateSelf({ isPresenting: false });
      return;
    }

    if (socket.room && !socket.room.settings.allowScreenShare && userRole !== 'host') {
      showToast('اشتراک صفحه نمایش توسط میزبان محدود شده است.');
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      showToast('اشتراک صفحه در این مرورگر پشتیبانی نمی‌شود.');
      return;
    }

    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screenStreamRef.current = display;
      setScreenStream(display);
      meetSounds.play('present');
      socket.updateSelf({ isPresenting: true });

      const videoTrack = display.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          screenStreamRef.current = null;
          setScreenStream(null);
          socket.updateSelf({ isPresenting: false });
        };
      }
    } catch {
      showToast('اشتراک صفحه لغو شد.');
    }
  };

  const handleJoinRoom = async ({
    name,
    role,
    presentImmediately,
  }: {
    name: string;
    role: ParticipantRole;
    presentImmediately: boolean;
  }) => {
    setUserName(name);
    setUserRole(role);
    try {
      window.localStorage.setItem('kls_user_name', name);
    } catch {
      // ignore
    }
    const joinMicOn = role === 'host' ? micOn : false;
    if (role === 'student' && micOn) {
      setMicOn(false);
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
    }
    meetSounds.play('join');
    setScreen('room');
    socket.connectAndJoin({
      roomId,
      participantId,
      name,
      role,
      micOn: joinMicOn,
      camOn,
      title: roomTitle,
    });
    if (presentImmediately) {
      window.setTimeout(() => {
        void handleToggleScreenShare();
      }, 250);
    }
  };

  const handleLeaveCall = () => {
    meetSounds.play('leave');
    socket.leaveRoom();
    stopMediaStream(localStreamRef.current);
    stopMediaStream(screenStreamRef.current);
    localStreamRef.current = null;
    screenStreamRef.current = null;
    setLocalStream(null);
    setScreenStream(null);
    setLeaveReason('left');
    setEndedByName(undefined);
    setScreen('postcall');
  };

  const handleEndMeetingForAll = () => {
    meetSounds.play('leave');
    socket.endMeetingForAll();
    socket.leaveRoom();
    stopMediaStream(localStreamRef.current);
    stopMediaStream(screenStreamRef.current);
    localStreamRef.current = null;
    screenStreamRef.current = null;
    setLocalStream(null);
    setScreenStream(null);
    setLeaveReason('ended');
    setEndedByName(userName);
    setScreen('postcall');
  };

  return (
    <MotionConfig reducedMotion="user">
      {screen === 'landing' && (
        <MeetLanding
          initialRoomCode={roomId}
          onEnterLobby={enterLobby}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {screen === 'lobby' && (
        <PreJoinLobby
          roomId={roomId}
          initialTitle={roomTitle}
          defaultAsHost={defaultAsHost}
          defaultName={userName}
          micOn={micOn}
          camOn={camOn}
          visualEffects={visualEffects}
          localStream={effectsStream}
          mediaError={mediaError}
          audioLevel={audioLevel}
          onToggleMic={() => void handleToggleMic()}
          onToggleCam={() => void handleToggleCam()}
          onOpenEffects={() => setEffectsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onBackHome={() => {
            stopMediaStream(localStreamRef.current);
            localStreamRef.current = null;
            setLocalStream(null);
            setScreen('landing');
          }}
          onJoin={(payload) => void handleJoinRoom(payload)}
        />
      )}

      {screen === 'room' && (
        <MeetRoom
          room={
            socket.room ?? {
              roomId,
              title: roomTitle,
              participants: [
                {
                  id: participantId,
                  name: userName || 'شما',
                  role: userRole,
                  micOn: userRole === 'host' ? micOn : false,
                  canSpeak: userRole === 'host',
                  camOn,
                  handRaised: false,
                  handRaisedAt: null,
                  isPresenting: false,
                  isSpeaking: false,
                  avatarColor: '#1a73e8',
                  joinedAt: Date.now(),
                },
              ],
              chatMessages: [],
              polls: [],
              questions: [],
              whiteboardStrokes: [],
              whiteboardActive: false,
              settings: {
                allowChat: true,
                allowScreenShare: true,
                allowMicToggle: false,
                isLocked: false,
                hostName: userRole === 'host' ? userName : '',
              },
              createdAt: Date.now(),
            }
          }
          localParticipantId={participantId}
          localStream={effectsStream}
          screenStream={screenStream}
          remoteStreams={socket.remoteStreams}
          reactions={socket.reactions}
          visualEffects={visualEffects}
          toastMessage={toastMessage ?? socket.errorMessage}
          onToggleMic={() => void handleToggleMic()}
          onToggleCam={() => void handleToggleCam()}
          onToggleHand={handleToggleHand}
          onToggleScreenShare={() => void handleToggleScreenShare()}
          onSendReaction={socket.sendReaction}
          onSendChat={socket.sendChat}
          onPinChat={socket.pinChat}
          onMuteAll={socket.muteAll}
          onGrantMic={socket.grantMic}
          onRevokeMic={socket.revokeMic}
          onMuteParticipant={socket.muteParticipant}
          onLowerHand={socket.lowerHand}
          onLowerAllHands={socket.lowerAllHands}
          onRemoveParticipant={socket.removeParticipant}
          onUpdateSettings={socket.updateSettings}
          onCreatePoll={socket.createPoll}
          onVotePoll={socket.votePoll}
          onClosePoll={socket.closePoll}
          onAskQuestion={socket.askQuestion}
          onUpvoteQuestion={socket.upvoteQuestion}
          onToggleQuestionAnswered={socket.toggleQuestionAnswered}
          onToggleWhiteboard={socket.toggleWhiteboard}
          onAddWhiteboardStroke={socket.sendWhiteboardStroke}
          onClearWhiteboard={socket.clearWhiteboard}
          onOpenEffects={() => setEffectsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onLeaveCall={handleLeaveCall}
          onEndMeetingForAll={handleEndMeetingForAll}
        />
      )}

      {screen === 'postcall' && (
        <PostCallScreen
          roomId={roomId}
          leaveReason={leaveReason}
          endedByName={endedByName}
          onRejoin={() => setScreen('lobby')}
          onReturnHome={() => {
            const url = new URL(window.location.href);
            url.searchParams.delete('room');
            window.history.replaceState({}, '', url.toString());
            setRoomId('');
            setScreen('landing');
          }}
        />
      )}

      <SettingsModal
        open={settingsOpen}
        devices={devices}
        selectedAudioInput={selectedAudioInput}
        selectedVideoInput={selectedVideoInput}
        bgEffect={visualEffects.background}
        onSelectAudioInput={(id) => {
          setSelectedAudioInput(id);
          if (micOn) void acquireUserMedia(true, camOn);
        }}
        onSelectVideoInput={(id) => {
          setSelectedVideoInput(id);
          if (camOn) void acquireUserMedia(micOn, true);
        }}
        onChangeBgEffect={(background) =>
          setVisualEffects((prev) => ({ ...prev, background }))
        }
        onClose={() => setSettingsOpen(false)}
      />

      <VisualEffectsModal
        open={effectsOpen}
        effects={visualEffects}
        userName={userName || 'شما'}
        onChangeEffects={setVisualEffects}
        onClose={() => setEffectsOpen(false)}
      />
    </MotionConfig>
  );
}
