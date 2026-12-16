import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Lock,
  Maximize2,
  Minimize2,
  PenSquare,
  Settings,
  Sparkles,
} from 'lucide-react';
import type {
  FloatingReaction,
  LayoutMode,
  Participant,
  RoomSettings,
  RoomSnapshot,
  SidebarTab,
  VisualEffectsConfig,
  WhiteboardStroke,
} from '../shared/types.ts';
import { canParticipantToggleMic } from '../shared/roomLogic.ts';
import { buildPaginatedStage } from '../utils/meetLayout.ts';
import { formatMeetClock, toPersianDigits } from '../utils/persianTime.ts';
import { ParticipantTile } from './ParticipantTile.tsx';
import { ClassroomSidebars } from './ClassroomSidebars.tsx';
import { WhiteboardStage } from './WhiteboardStage.tsx';
import { LayoutModal } from './MeetModals.tsx';
import {
  ActivitiesIcon,
  CallEndIcon,
  CaptionsIcon,
  ChatBubbleIcon,
  InfoOutlineIcon,
  LayoutGridIcon,
  MicIcon,
  MicOffIcon,
  MoodReactionIcon,
  MoreVertIcon,
  PeopleIcon,
  PresentToAllIcon,
  RaiseHandIcon,
  VideoCamIcon,
  VideoCamOffIcon,
} from './MeetIcons.tsx';

interface MeetRoomProps {
  room: RoomSnapshot;
  localParticipantId: string;
  localStream: MediaStream | null;
  screenStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  reactions: FloatingReaction[];
  visualEffects: VisualEffectsConfig;
  toastMessage: string | null;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onToggleHand: () => void;
  onToggleScreenShare: () => void;
  onSendReaction: (emoji: string) => void;
  onSendChat: (text: string) => void;
  onPinChat: (messageId: string | null) => void;
  onMuteAll: () => void;
  onGrantMic: (targetId: string) => void;
  onRevokeMic: (targetId: string) => void;
  onMuteParticipant: (targetId: string) => void;
  onLowerHand: (targetId: string) => void;
  onLowerAllHands: () => void;
  onRemoveParticipant: (targetId: string) => void;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
  onCreatePoll: (question: string, options: string[]) => void;
  onVotePoll: (pollId: string, optionId: string) => void;
  onClosePoll: (pollId: string) => void;
  onAskQuestion: (text: string) => void;
  onUpvoteQuestion: (questionId: string) => void;
  onToggleQuestionAnswered: (questionId: string) => void;
  onToggleWhiteboard: (active: boolean) => void;
  onAddWhiteboardStroke: (stroke: WhiteboardStroke) => void;
  onClearWhiteboard: () => void;
  onOpenEffects: () => void;
  onOpenSettings: () => void;
  onLeaveCall: () => void;
  onEndMeetingForAll: () => void;
}

const REACTION_EMOJIS = ['💖', '👍', '🎉', '👏', '😂', '😮', '😢', '🤔', '👎'];

export const MeetRoom: React.FC<MeetRoomProps> = ({
  room,
  localParticipantId,
  localStream,
  screenStream,
  remoteStreams,
  reactions,
  visualEffects,
  toastMessage,
  onToggleMic,
  onToggleCam,
  onToggleHand,
  onToggleScreenShare,
  onSendReaction,
  onSendChat,
  onPinChat,
  onMuteAll,
  onGrantMic,
  onRevokeMic,
  onMuteParticipant,
  onLowerHand,
  onLowerAllHands,
  onRemoveParticipant,
  onUpdateSettings,
  onCreatePoll,
  onVotePoll,
  onClosePoll,
  onAskQuestion,
  onUpvoteQuestion,
  onToggleQuestionAnswered,
  onToggleWhiteboard,
  onAddWhiteboardStroke,
  onClearWhiteboard,
  onOpenEffects,
  onOpenSettings,
  onLeaveCall,
  onEndMeetingForAll,
}) => {
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('none');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('auto');
  const [maxTiles, setMaxTiles] = useState<number>(16);
  const [page, setPage] = useState<number>(0);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [layoutModalOpen, setLayoutModalOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [reactionBarOpen, setReactionBarOpen] = useState(false);
  const [leaveMenuOpen, setLeaveMenuOpen] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [captionLine, setCaptionLine] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [clock, setClock] = useState(() => formatMeetClock(new Date()));
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [unreadChats, setUnreadChats] = useState(0);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );
  const lastSeenMsgCountRef = useRef(room.chatMessages.length);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const localParticipant: Participant = useMemo(
    () =>
      room.participants.find((p) => p.id === localParticipantId) ?? {
        id: localParticipantId,
        name: 'شما',
        role: 'student',
        micOn: false,
        canSpeak: false,
        camOn: false,
        handRaised: false,
        handRaisedAt: null,
        isPresenting: false,
        isSpeaking: false,
        avatarColor: '#1a73e8',
        joinedAt: Date.now(),
      },
    [room.participants, localParticipantId],
  );

  // Clock ticker
  useEffect(() => {
    const timer = window.setInterval(() => setClock(formatMeetClock(new Date())), 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Track unread chat messages when chat drawer is closed
  useEffect(() => {
    if (sidebarTab === 'chat') {
      lastSeenMsgCountRef.current = room.chatMessages.length;
      setUnreadChats(0);
    } else if (room.chatMessages.length > lastSeenMsgCountRef.current) {
      setUnreadChats(room.chatMessages.length - lastSeenMsgCountRef.current);
    }
  }, [room.chatMessages.length, sidebarTab]);

  // Keyboard shortcuts (Ctrl+D mic, Ctrl+E camera)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        onToggleMic();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        onToggleCam();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onToggleMic, onToggleCam]);

  // Live Captions via Web Speech API
  useEffect(() => {
    if (!captionsOn) {
      setCaptionLine('');
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    if (!SpeechRec) {
      setCaptionLine('زیرنویس زنده فعال شد (در این مرورگر تشخیص گفتار پشتیبانی نمی‌شود).');
      return;
    }
    type SpeechRecInstance = {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
      onerror: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    const recognition = new (SpeechRec as new () => SpeechRecInstance)();
    recognition.lang = 'fa-IR';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      const idx = event.results.length - 1;
      const transcript = event.results[idx]?.[0]?.transcript ?? '';
      if (transcript) setCaptionLine(transcript);
    };
    recognition.onerror = () => {
      setCaptionLine('در انتظار دریافت صدا برای زیرنویس زنده...');
    };
    try {
      recognition.start();
    } catch {
      // ignore
    }
    return () => {
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    };
  }, [captionsOn]);

  const effectiveMaxTiles = isMobile ? Math.min(maxTiles, 6) : maxTiles;

  const stage = useMemo(
    () =>
      buildPaginatedStage({
        participants: room.participants,
        localId: localParticipantId,
        pinnedId,
        layoutMode,
        maxTiles: effectiveMaxTiles,
        page,
      }),
    [room.participants, localParticipantId, pinnedId, layoutMode, effectiveMaxTiles, page],
  );

  const displayColumns = isMobile
    ? stage.visibleParticipants.length <= 2
      ? 1
      : 2
    : stage.grid.columns;
  const displayRows = isMobile
    ? Math.max(1, Math.ceil(stage.visibleParticipants.length / Math.max(1, displayColumns)))
    : stage.grid.rows;

  // Clamp page if participants leave
  useEffect(() => {
    if (page > stage.totalPages - 1) {
      setPage(Math.max(0, stage.totalPages - 1));
    }
  }, [page, stage.totalPages]);

  const toggleTab = (tab: Exclude<SidebarTab, 'none'>) => {
    setSidebarTab((prev) => (prev === tab ? 'none' : tab));
  };

  const handleTogglePin = (id: string) => {
    setPinnedId((prev) => (prev === id ? null : id));
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(room.roomId).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const getStreamForParticipant = (p: Participant): MediaStream | null => {
    if (p.id === localParticipantId) {
      return p.isPresenting && screenStream ? screenStream : localStream;
    }
    return remoteStreams[p.id] ?? null;
  };

  const isHost = localParticipant.role === 'host';
  const canToggleMic = canParticipantToggleMic(room, localParticipant);

  return (
    <div
      ref={containerRef}
      data-testid="meet-room"
      className="h-[100dvh] w-screen bg-[#16181a] text-white flex flex-col overflow-hidden select-none pb-[env(safe-area-inset-bottom)]"
    >
      {/* Compact Top Bar for Mobile & Desktop Status */}
      <header className="h-12 px-3 sm:px-5 border-b border-white/5 flex items-center justify-between gap-2 sm:gap-3 shrink-0 bg-[#16181a]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-sm font-medium text-[#e8eaed] truncate">{room.title}</span>
          <span className="text-[#5f6368] hidden sm:inline">·</span>
          <span dir="ltr" className="hidden sm:inline font-mono-code text-xs text-[#9aa0a6]">
            {room.roomId}
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {!isHost && (
            <span
              className={`text-[11px] sm:text-xs font-medium truncate max-w-[175px] sm:max-w-none ${
                canToggleMic ? 'text-[#81c995]' : 'text-[#fdd663]'
              }`}
            >
              {canToggleMic
                ? localParticipant.micOn
                  ? 'میکروفون باز است'
                  : 'استاد اجازه صحبت داد — میکروفون را بزنید'
                : localParticipant.handRaised
                  ? 'در انتظار اجازه استاد...'
                  : 'برای صحبت دست خود را بلند کنید'}
            </span>
          )}
          <button
            type="button"
            onClick={handleCopyCode}
            className="sm:hidden text-[11px] font-mono-code text-[#9aa0a6] hover:text-white px-2 py-1 rounded bg-white/5 shrink-0"
            title="کپی کد کلاس"
          >
            {copiedCode ? 'کپی شد' : room.roomId}
          </button>
        </div>
      </header>

      {/* Top Active Presentation / Toast Overlay */}
      <div className="relative z-30 shrink-0">
        {localParticipant.isPresenting && (
          <div className="bg-[#1a73e8] text-white px-4 sm:px-5 py-2 flex items-center justify-between text-xs sm:text-sm">
            <span className="font-medium truncate">در حال اشتراک‌گذاری صفحه با کلاس هستید</span>
            <button
              type="button"
              onClick={onToggleScreenShare}
              className="px-3 py-1 rounded-md bg-white text-[#1a73e8] font-medium text-xs hover:bg-[#f1f3f4] shrink-0"
            >
              توقف ارائه
            </button>
          </div>
        )}

        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-[#2d2f34] text-[#e8eaed] px-4 py-2.5 rounded-xl shadow-xl text-xs sm:text-sm border border-white/10 w-max max-w-[92vw] text-center leading-5"
            >
              {toastMessage}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Main Stage + Optional Floating Right/Left Sidebar */}
      <main className="flex-1 min-h-0 flex items-stretch gap-3 sm:gap-4 p-2 sm:p-4 overflow-hidden relative">
        {/* Video / Whiteboard Canvas Area */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col relative">
          {room.whiteboardActive ? (
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2.5 sm:gap-3">
              <div className="flex-1 min-h-0">
                <WhiteboardStage
                  strokes={room.whiteboardStrokes}
                  localId={localParticipantId}
                  canControl={isHost}
                  onAddStroke={onAddWhiteboardStroke}
                  onClearBoard={onClearWhiteboard}
                  onCloseBoard={() => onToggleWhiteboard(false)}
                />
              </div>
              <div className="h-28 lg:h-auto lg:w-60 shrink-0 grid grid-cols-3 lg:grid-cols-1 gap-2 overflow-y-auto meet-scroll">
                {room.participants.slice(0, 6).map((p) => (
                  <div key={p.id} className="min-h-[96px] lg:h-36">
                    <ParticipantTile
                      participant={p}
                      isLocal={p.id === localParticipantId}
                      isViewerHost={isHost}
                      isPinned={pinnedId === p.id}
                      stream={getStreamForParticipant(p)}
                      visualEffects={visualEffects}
                      compact
                      onTogglePin={handleTogglePin}
                      onHostMute={onMuteParticipant}
                      onHostGrantMic={onGrantMic}
                      onHostRevokeMic={onRevokeMic}
                      onHostRemove={onRemoveParticipant}
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : stage.stageParticipant ? (
            /* Spotlight or Sidebar Mode */
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2.5 sm:gap-3">
              <div className="flex-1 min-h-0">
                <ParticipantTile
                  participant={stage.stageParticipant}
                  isLocal={stage.stageParticipant.id === localParticipantId}
                  isViewerHost={isHost}
                  isPinned={pinnedId === stage.stageParticipant.id}
                  stream={getStreamForParticipant(stage.stageParticipant)}
                  visualEffects={visualEffects}
                  onTogglePin={handleTogglePin}
                  onHostMute={onMuteParticipant}
                  onHostGrantMic={onGrantMic}
                  onHostRevokeMic={onRevokeMic}
                  onHostRemove={onRemoveParticipant}
                />
              </div>

              {stage.visibleParticipants.length > 0 && (
                <div className="h-28 lg:h-auto lg:w-64 shrink-0 flex lg:flex-col gap-2 overflow-auto meet-scroll">
                  {stage.visibleParticipants.map((p) => (
                    <div key={p.id} className="w-40 lg:w-full h-full lg:h-36 shrink-0">
                      <ParticipantTile
                        participant={p}
                        isLocal={p.id === localParticipantId}
                        isViewerHost={isHost}
                        isPinned={pinnedId === p.id}
                        stream={getStreamForParticipant(p)}
                        visualEffects={visualEffects}
                        compact
                        onTogglePin={handleTogglePin}
                        onHostMute={onMuteParticipant}
                        onHostGrantMic={onGrantMic}
                        onHostRevokeMic={onRevokeMic}
                        onHostRemove={onRemoveParticipant}
                      />
                    </div>
                  ))}
                  {stage.overflowCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setPage((p) => (p + 1) % stage.totalPages)}
                      className="w-36 lg:w-full h-full lg:h-20 shrink-0 rounded-2xl bg-[#2c2e33] hover:bg-[#3c4043] text-sm font-medium text-[#e8eaed] flex items-center justify-center transition-colors"
                    >
                      +{toPersianDigits(stage.overflowCount)} نفر دیگر
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* Adaptive Tiled Grid for 1 to 49+ Participants */
            <div
              data-testid="participant-grid"
              className="flex-1 min-h-0 grid gap-2 sm:gap-3"
              style={{
                gridTemplateColumns: `repeat(${displayColumns}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${displayRows}, minmax(0, 1fr))`,
              }}
            >
              <AnimatePresence mode="popLayout">
                {stage.visibleParticipants.map((p) => (
                  <ParticipantTile
                    key={p.id}
                    participant={p}
                    isLocal={p.id === localParticipantId}
                    isViewerHost={isHost}
                    isPinned={pinnedId === p.id}
                    stream={getStreamForParticipant(p)}
                    visualEffects={visualEffects}
                    compact={stage.visibleParticipants.length > 9 || isMobile}
                    onTogglePin={handleTogglePin}
                    onHostMute={onMuteParticipant}
                    onHostGrantMic={onGrantMic}
                    onHostRevokeMic={onRevokeMic}
                    onHostRemove={onRemoveParticipant}
                  />
                ))}
              </AnimatePresence>
            </div>
          )}

          {/* Pagination Pill for 10+ / Overflow Participants */}
          {stage.totalPages > 1 && !room.whiteboardActive && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-[#202124]/90 border border-white/15 px-3 py-1.5 rounded-full shadow-lg">
              <button
                type="button"
                aria-label="صفحه قبلی شرکت‌کنندگان"
                disabled={stage.currentPage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="w-7 h-7 rounded-full hover:bg-white/10 disabled:opacity-30 flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-[#e8eaed] tabular-nums px-1">
                صفحه {toPersianDigits(stage.currentPage + 1)} از {toPersianDigits(stage.totalPages)}
              </span>
              <button
                type="button"
                aria-label="صفحه بعدی شرکت‌کنندگان"
                disabled={stage.currentPage >= stage.totalPages - 1}
                onClick={() => setPage((p) => Math.min(stage.totalPages - 1, p + 1))}
                className="w-7 h-7 rounded-full hover:bg-white/10 disabled:opacity-30 flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Floating Emoji Reactions */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden z-30">
            {reactions.map((rx) => (
              <div
                key={rx.id}
                className="animate-float-reaction absolute bottom-4 flex flex-col items-center"
                style={{ left: `${rx.lane}%` }}
              >
                <span className="text-3xl sm:text-4xl drop-shadow-md">{rx.emoji}</span>
                <span className="mt-1 px-2 py-0.5 rounded-full bg-[#202124]/85 text-[11px] text-white whitespace-nowrap">
                  {rx.senderName}
                </span>
              </div>
            ))}
          </div>

          {/* Live Captions Bar */}
          {captionsOn && (
            <div className="pointer-events-none absolute bottom-4 inset-x-4 flex justify-center z-20">
              <div className="max-w-2xl bg-[#202124]/90 border border-white/15 rounded-xl px-4 py-2.5 text-sm text-[#e8eaed] shadow-lg text-center">
                {captionLine || 'در حال گوش دادن برای نمایش زیرنویس زنده...'}
              </div>
            </div>
          )}
        </div>

        {/* Google Meet Floating Side Panel */}
        <ClassroomSidebars
          activeTab={sidebarTab}
          room={room}
          localParticipant={localParticipant}
          onClose={() => setSidebarTab('none')}
          onSendChat={onSendChat}
          onPinChat={onPinChat}
          onMuteAll={onMuteAll}
          onGrantMic={onGrantMic}
          onRevokeMic={onRevokeMic}
          onMuteParticipant={onMuteParticipant}
          onLowerHand={onLowerHand}
          onLowerAllHands={onLowerAllHands}
          onRemoveParticipant={onRemoveParticipant}
          onUpdateSettings={onUpdateSettings}
          onCreatePoll={onCreatePoll}
          onVotePoll={onVotePoll}
          onClosePoll={onClosePoll}
          onAskQuestion={onAskQuestion}
          onUpvoteQuestion={onUpvoteQuestion}
          onToggleQuestionAnswered={onToggleQuestionAnswered}
          onToggleWhiteboard={onToggleWhiteboard}
        />
      </main>

      {/* Bottom Google Meet Control Dock */}
      <footer className="h-[74px] sm:h-20 px-2 sm:px-6 flex items-center justify-center sm:justify-between gap-2 shrink-0 relative z-30 bg-[#16181a]">
        {/* Start Zone: Clock & Meeting Code */}
        <div className="hidden md:flex items-center gap-3 min-w-0 text-sm text-[#e8eaed]">
          <span className="tabular-nums font-medium">{clock}</span>
          <span className="text-[#5f6368]">·</span>
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1.5 hover:bg-[#2c2e33] px-2.5 py-1.5 rounded-lg transition-colors"
            title="کپی کد کلاس"
          >
            <span dir="ltr" className="font-mono-code text-sm">
              {room.roomId}
            </span>
            {copiedCode ? (
              <Check className="w-3.5 h-3.5 text-[#81c995]" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[#9aa0a6]" />
            )}
          </button>
        </div>

        {/* Center Zone: Ergonomic Meet Control Dock */}
        <div className="flex items-center justify-center gap-1.5 sm:gap-2.5 relative px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-full bg-[#222428] border border-white/10 shadow-xl">
          {/* Reaction Picker Popover */}
          <AnimatePresence>
            {reactionBarOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.92 }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                className="absolute -top-16 left-1/2 -translate-x-1/2 bg-[#2d2e30] border border-white/10 rounded-full px-2.5 py-1.5 shadow-2xl flex items-center gap-1 z-40 max-w-[92vw] overflow-x-auto"
              >
                {REACTION_EMOJIS.map((emoji) => (
                  <motion.button
                    key={emoji}
                    type="button"
                    whileHover={{ scale: 1.25 }}
                    whileTap={{ scale: 0.9 }}
                    aria-label={`ارسال واکنش ${emoji}`}
                    onClick={() => onSendReaction(emoji)}
                    className="w-9 h-9 rounded-full hover:bg-white/15 text-xl flex items-center justify-center shrink-0"
                  >
                    {emoji}
                  </motion.button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* 1. Microphone (Enforces Raise-Hand Permission for Students) */}
          <button
            type="button"
            onClick={onToggleMic}
            aria-label={
              !canToggleMic
                ? 'میکروفون قفل است — ابتدا دست خود را بلند کنید'
                : localParticipant.micOn
                  ? 'خاموش کردن میکروفون'
                  : 'روشن کردن میکروفون'
            }
            title={
              !canToggleMic
                ? 'برای صحبت ابتدا دست خود را بلند کنید تا استاد اجازه بدهد'
                : localParticipant.micOn
                  ? 'بستن میکروفون (Ctrl+D)'
                  : 'باز کردن میکروفون (Ctrl+D)'
            }
            className={`relative min-w-[44px] min-h-[44px] w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center transition-all ${
              !canToggleMic
                ? 'rounded-2xl bg-[#32343a] text-[#9aa0a6] border border-white/10'
                : localParticipant.micOn
                  ? 'rounded-full bg-[#3c4043] hover:bg-[#4a4e52] text-white'
                  : localParticipant.role === 'student' && localParticipant.canSpeak
                    ? 'rounded-full bg-[#1e8e3e] hover:bg-[#188038] text-white ring-2 ring-[#81c995]'
                    : 'rounded-2xl bg-[#ea4335] hover:bg-[#d93025] text-white'
            }`}
          >
            {localParticipant.micOn ? (
              <MicIcon className="w-5 h-5" />
            ) : (
              <MicOffIcon className="w-5 h-5" />
            )}
            {!canToggleMic && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#202124] border border-white/20 flex items-center justify-center">
                <Lock className="w-2.5 h-2.5 text-[#fdd663]" />
              </span>
            )}
          </button>

          {/* 2. Camera */}
          <button
            type="button"
            onClick={onToggleCam}
            aria-label={localParticipant.camOn ? 'خاموش کردن دوربین' : 'روشن کردن دوربین'}
            title={localParticipant.camOn ? 'بستن دوربین (Ctrl+E)' : 'باز کردن دوربین (Ctrl+E)'}
            className={`min-w-[44px] min-h-[44px] w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center transition-all ${
              localParticipant.camOn
                ? 'rounded-full bg-[#3c4043] hover:bg-[#4a4e52] text-white'
                : 'rounded-2xl bg-[#ea4335] hover:bg-[#d93025] text-white'
            }`}
          >
            {localParticipant.camOn ? (
              <VideoCamIcon className="w-5 h-5" />
            ) : (
              <VideoCamOffIcon className="w-5 h-5" />
            )}
          </button>

          {/* 3. Captions (Desktop) */}
          <button
            type="button"
            onClick={() => setCaptionsOn((prev) => !prev)}
            aria-label="زیرنویس زنده"
            aria-pressed={captionsOn}
            title="زیرنویس زنده"
            className={`hidden sm:flex w-11 h-11 rounded-full items-center justify-center transition-colors ${
              captionsOn
                ? 'bg-[#8ab4f8] text-[#202124]'
                : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
            }`}
          >
            <CaptionsIcon className="w-5 h-5" />
          </button>

          {/* 4. Emoji Reactions */}
          <button
            type="button"
            onClick={() => setReactionBarOpen((prev) => !prev)}
            aria-label="ارسال واکنش"
            aria-expanded={reactionBarOpen}
            title="ارسال واکنش"
            className={`hidden sm:flex w-11 h-11 rounded-full items-center justify-center transition-colors ${
              reactionBarOpen
                ? 'bg-[#8ab4f8] text-[#202124]'
                : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
            }`}
          >
            <MoodReactionIcon className="w-5 h-5" />
          </button>

          {/* 5. Present Screen */}
          <button
            type="button"
            onClick={onToggleScreenShare}
            aria-label={localParticipant.isPresenting ? 'توقف اشتراک صفحه' : 'اشتراک صفحه نمایش'}
            title="اشتراک صفحه نمایش"
            className={`hidden sm:flex w-11 h-11 rounded-full items-center justify-center transition-colors ${
              localParticipant.isPresenting
                ? 'bg-[#8ab4f8] text-[#202124]'
                : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
            }`}
          >
            <PresentToAllIcon className="w-5 h-5" />
          </button>

          {/* 6. Raise Hand */}
          <button
            type="button"
            onClick={onToggleHand}
            aria-label={localParticipant.handRaised ? 'پایین آوردن دست' : 'بلند کردن دست'}
            aria-pressed={localParticipant.handRaised}
            title={localParticipant.handRaised ? 'پایین آوردن دست' : 'بلند کردن دست'}
            className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
              localParticipant.handRaised
                ? 'bg-[#fdd663] text-[#202124] shadow-md'
                : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
            }`}
          >
            <RaiseHandIcon className="w-5 h-5" />
          </button>

          {/* Mobile Quick People Button inside Dock */}
          <button
            type="button"
            onClick={() => toggleTab('people')}
            aria-label={`نمایش همه افراد (${room.participants.length})`}
            className={`sm:hidden relative min-w-[44px] min-h-[44px] w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
              sidebarTab === 'people'
                ? 'bg-[#8ab4f8] text-[#202124]'
                : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
            }`}
          >
            <PeopleIcon className="w-5 h-5" />
            <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#1a73e8] text-white text-[10px] font-medium flex items-center justify-center tabular-nums">
              {toPersianDigits(room.participants.length)}
            </span>
          </button>

          {/* 7. More Options */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((prev) => !prev)}
              aria-label="گزینه‌های بیشتر"
              aria-expanded={moreMenuOpen}
              title="گزینه‌های بیشتر"
              className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-[#3c4043] hover:bg-[#4a4e52] text-white flex items-center justify-center transition-colors"
            >
              <MoreVertIcon className="w-5 h-5" />
            </button>

            <AnimatePresence>
              {moreMenuOpen && (
                <motion.div
                  role="menu"
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.95 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  className="absolute bottom-14 left-1/2 -translate-x-1/2 w-60 bg-[#2d2e30] border border-white/10 rounded-2xl shadow-2xl py-2 z-40"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      toggleTab('chat');
                    }}
                    className="sm:hidden w-full px-4 py-2.5 text-right text-sm text-[#e8eaed] hover:bg-white/10 flex items-center gap-3"
                  >
                    <ChatBubbleIcon className="w-4 h-4 text-[#8ab4f8]" />
                    <span>پیام‌های کلاس ({toPersianDigits(room.chatMessages.length)})</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setReactionBarOpen(true);
                    }}
                    className="sm:hidden w-full px-4 py-2.5 text-right text-sm text-[#e8eaed] hover:bg-white/10 flex items-center gap-3"
                  >
                    <MoodReactionIcon className="w-4 h-4 text-[#fdd663]" />
                    <span>ارسال واکنش</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      toggleTab('activities');
                    }}
                    className="sm:hidden w-full px-4 py-2.5 text-right text-sm text-[#e8eaed] hover:bg-white/10 flex items-center gap-3"
                  >
                    <ActivitiesIcon className="w-4 h-4 text-[#8ab4f8]" />
                    <span>نظرسنجی و پرسش و پاسخ</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenEffects();
                    }}
                    className="w-full px-4 py-2.5 text-right text-sm text-[#e8eaed] hover:bg-white/10 flex items-center gap-3"
                  >
                    <Sparkles className="w-4 h-4 text-[#fdd663]" />
                    <span>جلوه‌های بصری و انیمیشن‌ها</span>
                  </button>
                  {isHost && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onToggleWhiteboard(!room.whiteboardActive);
                      }}
                      className="w-full px-4 py-2.5 text-right text-sm text-[#e8eaed] hover:bg-white/10 flex items-center gap-3"
                    >
                      <PenSquare className="w-4 h-4 text-[#8ab4f8]" />
                      <span>{room.whiteboardActive ? 'بستن تخته سفید استاد' : 'تخته سفید استاد'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setLayoutModalOpen(true);
                    }}
                    className="w-full px-4 py-2.5 text-right text-sm text-[#e8eaed] hover:bg-white/10 flex items-center gap-3"
                  >
                    <LayoutGridIcon className="w-4 h-4 text-[#9aa0a6]" />
                    <span>تغییر چیدمان ({toPersianDigits(maxTiles)} کاشی)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      toggleFullscreen();
                    }}
                    className="w-full px-4 py-2.5 text-right text-sm text-[#e8eaed] hover:bg-white/10 flex items-center gap-3"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="w-4 h-4 text-[#9aa0a6]" />
                    ) : (
                      <Maximize2 className="w-4 h-4 text-[#9aa0a6]" />
                    )}
                    <span>{isFullscreen ? 'خروج از تمام صفحه' : 'تمام صفحه'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="w-full px-4 py-2.5 text-right text-sm text-[#e8eaed] hover:bg-white/10 flex items-center gap-3"
                  >
                    <Settings className="w-4 h-4 text-[#9aa0a6]" />
                    <span>تنظیمات و افکت‌های صوتی</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 8. Leave Call (Exact Meet Red Pill) */}
          <div className="relative">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                if (isHost && room.participants.length > 1) {
                  setLeaveMenuOpen((prev) => !prev);
                } else {
                  onLeaveCall();
                }
              }}
              aria-label="خروج از تماس"
              title="ترک کلاس"
              className="min-w-[52px] min-h-[44px] w-14 sm:w-16 h-11 rounded-full bg-[#ea4335] hover:bg-[#d93025] text-white flex items-center justify-center shadow-md transition-colors"
            >
              <CallEndIcon className="w-6 h-6" />
            </motion.button>

            <AnimatePresence>
              {leaveMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.95 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  className="absolute bottom-14 left-0 w-52 bg-[#2d2e30] border border-white/10 rounded-xl shadow-2xl py-2 z-40"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setLeaveMenuOpen(false);
                      onLeaveCall();
                    }}
                    className="w-full px-4 py-2.5 text-right text-sm text-[#e8eaed] hover:bg-white/10"
                  >
                    فقط خروج من از کلاس
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLeaveMenuOpen(false);
                      onEndMeetingForAll();
                    }}
                    className="w-full px-4 py-2.5 text-right text-sm text-[#f28b82] hover:bg-[#ea4335]/20 font-medium"
                  >
                    پایان کلاس برای همه
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* End Zone: Desktop Meet Utility Icons (Hidden on Mobile where Dock/More handles them) */}
        <div className="hidden sm:flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => toggleTab('details')}
            aria-label="جزئیات جلسه"
            aria-pressed={sidebarTab === 'details'}
            title="جزئیات کلاس"
            className={`hidden sm:flex w-11 h-11 rounded-full items-center justify-center transition-colors ${
              sidebarTab === 'details'
                ? 'bg-[#8ab4f8]/20 text-[#8ab4f8]'
                : 'hover:bg-[#3c4043] text-[#e8eaed]'
            }`}
          >
            <InfoOutlineIcon className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => toggleTab('people')}
            aria-label={`نمایش همه افراد (${room.participants.length})`}
            aria-pressed={sidebarTab === 'people'}
            title="شرکت‌کنندگان"
            className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition-colors ${
              sidebarTab === 'people'
                ? 'bg-[#8ab4f8]/20 text-[#8ab4f8]'
                : 'hover:bg-[#3c4043] text-[#e8eaed]'
            }`}
          >
            <PeopleIcon className="w-5 h-5" />
            <span
              data-testid="participant-count-badge"
              className="absolute -top-0.5 -left-0.5 min-w-[20px] h-5 px-1 rounded-full bg-[#3c4043] text-[#e8eaed] text-[11px] font-medium flex items-center justify-center tabular-nums border border-[#202124]"
            >
              {toPersianDigits(room.participants.length)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => toggleTab('chat')}
            aria-label="چت با همه"
            aria-pressed={sidebarTab === 'chat'}
            title="پیام‌های کلاس"
            className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition-colors ${
              sidebarTab === 'chat'
                ? 'bg-[#8ab4f8]/20 text-[#8ab4f8]'
                : 'hover:bg-[#3c4043] text-[#e8eaed]'
            }`}
          >
            <ChatBubbleIcon className="w-5 h-5" />
            {unreadChats > 0 && (
              <span className="absolute top-1.5 left-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#1a73e8] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {toPersianDigits(unreadChats)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => toggleTab('activities')}
            aria-label="فعالیت‌ها"
            aria-pressed={sidebarTab === 'activities'}
            title="فعالیت‌ها (تخته سفید، نظرسنجی، پرسش و پاسخ)"
            className={`hidden sm:flex w-11 h-11 rounded-full items-center justify-center transition-colors ${
              sidebarTab === 'activities'
                ? 'bg-[#8ab4f8]/20 text-[#8ab4f8]'
                : 'hover:bg-[#3c4043] text-[#e8eaed]'
            }`}
          >
            <ActivitiesIcon className="w-5 h-5" />
          </button>
        </div>
      </footer>

      <LayoutModal
        open={layoutModalOpen}
        layoutMode={layoutMode}
        maxTiles={maxTiles}
        onChangeLayout={setLayoutMode}
        onChangeMaxTiles={setMaxTiles}
        onClose={() => setLayoutModalOpen(false)}
      />
    </div>
  );
};
