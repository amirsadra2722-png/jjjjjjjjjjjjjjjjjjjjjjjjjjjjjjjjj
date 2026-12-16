import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Check,
  Copy,
  HelpCircle,
  Lock,
  MessageSquare,
  MicOff,
  PenSquare,
  Pin,
  Plus,
  Search,
  Send,
  Shield,
  ThumbsUp,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  ClassroomPoll,
  Participant,
  QuestionItem,
  RoomSettings,
  RoomSnapshot,
  SidebarTab,
} from '../shared/types.ts';
import { MicIcon, MicOffIcon, RaiseHandIcon } from './MeetIcons.tsx';
import { formatChatTimestamp, getInitialChar, toPersianDigits } from '../utils/persianTime.ts';

interface ClassroomSidebarsProps {
  activeTab: SidebarTab;
  room: RoomSnapshot;
  localParticipant: Participant;
  onClose: () => void;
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
}

export const ClassroomSidebars: React.FC<ClassroomSidebarsProps> = ({
  activeTab,
  room,
  localParticipant,
  onClose,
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
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [chatText, setChatText] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [activitySubTab, setActivitySubTab] = useState<'menu' | 'polls' | 'qa'>('menu');

  // Poll form state
  const [creatingPoll, setCreatingPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);

  // Q&A input state
  const [qaInput, setQaInput] = useState('');

  const isHost = localParticipant.role === 'host';

  const raisedHands = useMemo(
    () =>
      room.participants
        .filter((p) => p.handRaised)
        .sort((a, b) => (a.handRaisedAt ?? 0) - (b.handRaisedAt ?? 0)),
    [room.participants],
  );

  const filteredParticipants = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = q
      ? room.participants.filter((p) => p.name.toLowerCase().includes(q))
      : room.participants;
    return [...list].sort((a, b) => {
      if (a.role !== b.role) return a.role === 'host' ? -1 : 1;
      if (a.handRaised !== b.handRaised) return a.handRaised ? -1 : 1;
      return a.joinedAt - b.joinedAt;
    });
  }, [room.participants, searchTerm]);

  const pinnedMessage = useMemo(
    () => room.chatMessages.find((m) => m.pinned) ?? null,
    [room.chatMessages],
  );

  const inviteUrl = `${window.location.origin}/?room=${room.roomId}`;

  const copyInvite = () => {
    navigator.clipboard?.writeText(inviteUrl).catch(() => {});
    setCopiedInvite(true);
    window.setTimeout(() => setCopiedInvite(false), 2000);
  };

  const titleByTab: Record<Exclude<SidebarTab, 'none'>, string> = {
    details: 'جزئیات کلاس',
    people: `افراد (${toPersianDigits(room.participants.length)})`,
    chat: 'پیام‌های داخل کلاس',
    activities: 'فعالیت‌های کلاس',
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText.trim());
    setChatText('');
  };

  const handleCreatePollSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!pollQuestion.trim() || cleanOpts.length < 2) return;
    onCreatePoll(pollQuestion.trim(), cleanOpts);
    setPollQuestion('');
    setPollOptions(['', '']);
    setCreatingPoll(false);
  };

  const handleAskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaInput.trim()) return;
    onAskQuestion(qaInput.trim());
    setQaInput('');
  };

  return (
    <AnimatePresence>
      {activeTab !== 'none' && (
        <motion.aside
          key="classroom-sidebar"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
          aria-label={titleByTab[activeTab]}
          className="fixed inset-x-0 bottom-0 top-14 z-40 rounded-t-3xl sm:static sm:inset-auto sm:w-[360px] sm:h-full bg-white text-[#202124] sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden shrink-0"
        >
      {/* Sidebar Header */}
      <div className="px-5 py-4 flex items-center justify-between border-b border-[#e8eaed] shrink-0">
        <h2 className="text-lg font-medium text-[#202124]">{titleByTab[activeTab]}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="بستن پنل کناری"
          className="w-9 h-9 rounded-full hover:bg-[#f1f3f4] text-[#5f6368] flex items-center justify-center transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* TAB 1: DETAILS */}
      {activeTab === 'details' && (
        <div className="flex-1 overflow-y-auto meet-scroll p-5 space-y-5">
          <div>
            <h3 className="text-sm font-medium text-[#202124] mb-1">عنوان جلسه</h3>
            <p className="text-sm text-[#5f6368]">{room.title}</p>
          </div>

          <div className="pt-4 border-t border-[#e8eaed]">
            <h3 className="text-sm font-medium text-[#202124] mb-2">اطلاعات پیوستن</h3>
            <p dir="ltr" className="text-xs font-mono-code text-[#5f6368] bg-[#f1f3f4] p-3 rounded-lg break-all mb-3">
              {inviteUrl}
            </p>
            <button
              type="button"
              onClick={copyInvite}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#1a73e8] hover:bg-[#e8f0fe] px-3.5 py-2 rounded-lg transition-colors"
            >
              {copiedInvite ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedInvite ? 'لینک دعوت کپی شد' : 'کپی اطلاعات پیوستن'}</span>
            </button>
          </div>

          <div className="pt-4 border-t border-[#e8eaed] space-y-2 text-xs text-[#5f6368] leading-6">
            <p className="font-medium text-[#202124] text-sm">وضعیت کلاس مجازی</p>
            <p>
              تعداد افراد حاضر:{' '}
              <strong className="text-[#202124] tabular-nums">
                {toPersianDigits(room.participants.length)} نفر
              </strong>{' '}
              (ظرفیت تا ۱۰۰ شرکت‌کننده همزمان)
            </p>
            <p>
              میزبان فعلی:{' '}
              <strong className="text-[#202124]">{room.settings.hostName || 'تعیین نشده'}</strong>
            </p>
          </div>
        </div>
      )}

      {/* TAB 2: PEOPLE & HOST CONTROLS */}
      {activeTab === 'people' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-4 space-y-3 border-b border-[#e8eaed] shrink-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={copyInvite}
                className="flex-1 h-9 px-3 rounded-full bg-[#e8f0fe] hover:bg-[#d2e3fc] text-[#1967d2] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                <span>{copiedInvite ? 'لینک کپی شد' : 'دعوت افراد'}</span>
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={onMuteAll}
                  className="h-9 px-3 rounded-full bg-[#fce8e6] hover:bg-[#fad2cf] text-[#c5221f] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <MicOff className="w-3.5 h-3.5" />
                  <span>بستن صدای همه</span>
                </button>
              )}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#5f6368] absolute right-3 top-1/2 -translate-y-1/2" />
              <label htmlFor="search-people-input" className="sr-only">
                جستجوی شرکت‌کننده
              </label>
              <input
                id="search-people-input"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="جستجوی افراد..."
                className="w-full h-10 pr-9 pl-3 rounded-lg border border-[#dadce0] text-sm focus:outline-none focus:border-[#1a73e8]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto meet-scroll p-4 space-y-5">
            {/* Raised Hands Queue */}
            {raisedHands.length > 0 && (
              <section aria-label="دست‌های بالا رفته" className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#b06000] flex items-center gap-1.5">
                    <RaiseHandIcon className="w-4 h-4" />
                    دست‌های بالا رفته ({toPersianDigits(raisedHands.length)})
                  </span>
                  {isHost && (
                    <button
                      type="button"
                      onClick={onLowerAllHands}
                      className="text-xs text-[#1a73e8] hover:underline font-medium"
                    >
                      پایین آوردن همه
                    </button>
                  )}
                </div>
                <div className="space-y-2 bg-[#fef7e0] rounded-xl p-2.5">
                  {raisedHands.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-medium text-[#202124] truncate">{p.name}</span>
                      {isHost && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onGrantMic(p.id)}
                            className="px-2.5 py-1 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-medium transition-colors"
                          >
                            اجازه صحبت
                          </button>
                          <button
                            type="button"
                            onClick={() => onLowerHand(p.id)}
                            className="px-2 py-1 rounded-lg text-xs text-[#b06000] hover:bg-black/5"
                          >
                            رد
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Host Controls */}
            {isHost && (
              <section aria-label="کنترل‌های میزبان" className="bg-[#f8f9fa] rounded-xl p-3.5 space-y-3 border border-[#e8eaed]">
                <div className="flex items-center gap-2 text-xs font-medium text-[#1a73e8]">
                  <Shield className="w-4 h-4" />
                  <span>مدیریت دسترسی دانشجویان (استاد)</span>
                </div>
                <label className="flex items-center justify-between gap-2 text-xs text-[#3c4043] cursor-pointer">
                  <span>صحبت آزاد همه (بدون نیاز به اجازه دست)</span>
                  <input
                    type="checkbox"
                    checked={room.settings.allowMicToggle}
                    onChange={(e) => onUpdateSettings({ allowMicToggle: e.target.checked })}
                    className="accent-[#1a73e8] w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-xs text-[#3c4043] cursor-pointer">
                  <span>اجازه ارسال پیام در چت</span>
                  <input
                    type="checkbox"
                    checked={room.settings.allowChat}
                    onChange={(e) => onUpdateSettings({ allowChat: e.target.checked })}
                    className="accent-[#1a73e8] w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-xs text-[#3c4043] cursor-pointer">
                  <span>اجازه اشتراک صفحه نمایش</span>
                  <input
                    type="checkbox"
                    checked={room.settings.allowScreenShare}
                    onChange={(e) => onUpdateSettings({ allowScreenShare: e.target.checked })}
                    className="accent-[#1a73e8] w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-xs text-[#3c4043] cursor-pointer">
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 text-[#5f6368]" />
                    قفل کردن ورود افراد جدید
                  </span>
                  <input
                    type="checkbox"
                    checked={room.settings.isLocked}
                    onChange={(e) => onUpdateSettings({ isLocked: e.target.checked })}
                    className="accent-[#1a73e8] w-4 h-4"
                  />
                </label>
              </section>
            )}

            {/* Participants List */}
            <section aria-label="فهرست افراد حاضر" className="space-y-2">
              <p className="text-xs font-medium text-[#5f6368]">
                در کلاس ({toPersianDigits(filteredParticipants.length)})
              </p>
              <div className="space-y-1">
                {filteredParticipants.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2.5 py-2 px-2 rounded-lg hover:bg-[#f1f3f4] transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-8 h-8 rounded-full text-white text-xs font-medium flex items-center justify-center shrink-0"
                        style={{ backgroundColor: p.avatarColor }}
                      >
                        {getInitialChar(p.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#202124] truncate">
                          {p.name}
                          {p.id === localParticipant.id ? ' (شما)' : ''}
                        </p>
                        {p.role === 'host' ? (
                          <p className="text-[11px] text-[#1a73e8]">استاد / میزبان</p>
                        ) : p.canSpeak ? (
                          <p className="text-[11px] text-[#137333]">دارای اجازه صحبت</p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {p.handRaised && (
                        <span className="text-[#b06000]" title="دست بالا">
                          <RaiseHandIcon className="w-4 h-4" />
                        </span>
                      )}
                      {p.micOn ? (
                        <span className="w-7 h-7 rounded-full text-[#1a73e8] flex items-center justify-center">
                          <MicIcon className="w-4 h-4" />
                        </span>
                      ) : (
                        <span className="w-7 h-7 rounded-full text-[#5f6368] flex items-center justify-center">
                          <MicOffIcon className="w-4 h-4" />
                        </span>
                      )}
                      {isHost && p.id !== localParticipant.id && (
                        <>
                          {p.role === 'student' && (
                            <button
                              type="button"
                              onClick={() => (p.canSpeak ? onRevokeMic(p.id) : onGrantMic(p.id))}
                              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                                p.canSpeak
                                  ? 'bg-[#fce8e6] text-[#c5221f] hover:bg-[#fad2cf]'
                                  : 'bg-[#e8f0fe] text-[#1967d2] hover:bg-[#d2e3fc]'
                              }`}
                            >
                              {p.canSpeak ? 'لغو صدا' : 'اجازه صحبت'}
                            </button>
                          )}
                          {p.micOn && (
                            <button
                              type="button"
                              onClick={() => onMuteParticipant(p.id)}
                              aria-label={`بستن صدای ${p.name}`}
                              className="w-8 h-8 rounded-full hover:bg-white text-[#5f6368] flex items-center justify-center"
                            >
                              <MicOff className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRemoveParticipant(p.id)}
                            aria-label={`اخراج ${p.name}`}
                            className="w-8 h-8 rounded-full hover:bg-[#fce8e6] text-[#d93025] flex items-center justify-center"
                          >
                            <UserX className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 3: IN-CALL CHAT */}
      {activeTab === 'chat' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {isHost && (
            <div className="px-4 py-2.5 bg-[#f8f9fa] border-b border-[#e8eaed] flex items-center justify-between text-xs text-[#3c4043] shrink-0">
              <span>اجازه ارسال پیام برای همه</span>
              <input
                type="checkbox"
                aria-label="اجازه ارسال پیام برای همه"
                checked={room.settings.allowChat}
                onChange={(e) => onUpdateSettings({ allowChat: e.target.checked })}
                className="accent-[#1a73e8] w-4 h-4"
              />
            </div>
          )}

          {pinnedMessage && (
            <div className="px-4 py-2.5 bg-[#e8f0fe] border-b border-[#d2e3fc] text-xs text-[#1967d2] flex items-start justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <p className="font-medium flex items-center gap-1 mb-0.5">
                  <Pin className="w-3 h-3" />
                  پیام سنجاق‌شده ({pinnedMessage.senderName})
                </p>
                <p className="text-[#202124] break-words">{pinnedMessage.text}</p>
              </div>
              {isHost && (
                <button
                  type="button"
                  onClick={() => onPinChat(null)}
                  className="text-[#1967d2] hover:underline shrink-0"
                >
                  برداشتن
                </button>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto meet-scroll p-4 space-y-3">
            {room.chatMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 text-[#5f6368]">
                <MessageSquare className="w-10 h-10 text-[#dadce0] mb-3" />
                <p className="text-sm font-medium text-[#3c4043] mb-1">پیامی ثبت نشده است</p>
                <p className="text-xs leading-5">
                  پیام‌های ارسالی برای همه حاضران در این جلسه کلاس مجازی نمایش داده می‌شوند.
                </p>
              </div>
            ) : (
              room.chatMessages.map((msg: ChatMessage) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                  className="group space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-medium text-[#202124] truncate">
                        {msg.senderName}
                      </span>
                      {msg.senderRole === 'host' && (
                        <span className="text-[10px] text-[#1a73e8] font-medium">میزبان</span>
                      )}
                      <span className="text-[11px] text-[#5f6368] tabular-nums">
                        {formatChatTimestamp(msg.timestamp)}
                      </span>
                    </div>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => onPinChat(msg.id)}
                        aria-label="سنجاق کردن پیام"
                        className="opacity-0 group-hover:opacity-100 text-[#5f6368] hover:text-[#1a73e8] transition-opacity"
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-[#3c4043] leading-6 bg-[#f1f3f4] rounded-xl px-3.5 py-2 break-words">
                    {msg.text}
                  </p>
                </motion.div>
              ))
            )}
          </div>

          <form onSubmit={handleChatSubmit} className="p-3 border-t border-[#e8eaed] shrink-0">
            {!room.settings.allowChat && !isHost ? (
              <p className="text-xs text-center text-[#5f6368] py-2">
                ارسال پیام توسط میزبان بسته شده است.
              </p>
            ) : (
              <div className="flex items-center gap-2 bg-[#f1f3f4] rounded-full px-4 py-1.5">
                <label htmlFor="in-call-chat-input" className="sr-only">
                  ارسال پیام به همه
                </label>
                <input
                  id="in-call-chat-input"
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="ارسال پیام به همه..."
                  className="flex-1 bg-transparent text-sm text-[#202124] placeholder:text-[#5f6368] focus:outline-none py-1.5"
                />
                <button
                  type="submit"
                  disabled={!chatText.trim()}
                  aria-label="ارسال پیام"
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                    chatText.trim()
                      ? 'text-[#1a73e8] hover:bg-[#e8f0fe]'
                      : 'text-[#80868b]/50'
                  }`}
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* TAB 4: ACTIVITIES (Whiteboard, Polls, Q&A) */}
      {activeTab === 'activities' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {activitySubTab !== 'menu' && (
            <div className="px-4 py-2.5 bg-[#f8f9fa] border-b border-[#e8eaed] flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setActivitySubTab('menu')}
                className="text-xs font-medium text-[#1a73e8] hover:underline"
              >
                بازگشت به فهرست فعالیت‌ها
              </button>
              <span className="text-xs font-medium text-[#5f6368]">
                {activitySubTab === 'polls' ? 'نظرسنجی‌ها' : 'پرسش و پاسخ'}
              </span>
            </div>
          )}

          <div className="flex-1 overflow-y-auto meet-scroll p-4 space-y-3">
            {activitySubTab === 'menu' && (
              <>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => onToggleWhiteboard(!room.whiteboardActive)}
                    className="w-full p-4 rounded-xl border border-[#dadce0] hover:bg-[#f8f9fa] text-right flex items-center gap-3.5 transition-colors"
                  >
                    <div className="w-11 h-11 rounded-full bg-[#e8f0fe] text-[#1a73e8] flex items-center justify-center shrink-0">
                      <PenSquare className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[#202124]">
                        {room.whiteboardActive ? 'بستن تخته سفید استاد' : 'تخته سفید استاد'}
                      </p>
                      <p className="text-xs text-[#5f6368] mt-0.5">
                        تدریس و رسم زنده توسط استاد روی تخته (نمایش زنده برای دانشجویان)
                      </p>
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setActivitySubTab('polls')}
                  className="w-full p-4 rounded-xl border border-[#dadce0] hover:bg-[#f8f9fa] text-right flex items-center gap-3.5 transition-colors"
                >
                  <div className="w-11 h-11 rounded-full bg-[#e6f4ea] text-[#137333] flex items-center justify-center shrink-0">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#202124]">
                      نظرسنجی کلاسی ({toPersianDigits(room.polls.length)})
                    </p>
                    <p className="text-xs text-[#5f6368] mt-0.5">
                      سنجش سریع یادگیری دانشجویان با نمایش زنده درصد آرا
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActivitySubTab('qa')}
                  className="w-full p-4 rounded-xl border border-[#dadce0] hover:bg-[#f8f9fa] text-right flex items-center gap-3.5 transition-colors"
                >
                  <div className="w-11 h-11 rounded-full bg-[#fef7e0] text-[#b06000] flex items-center justify-center shrink-0">
                    <HelpCircle className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#202124]">
                      پرسش و پاسخ ({toPersianDigits(room.questions.length)})
                    </p>
                    <p className="text-xs text-[#5f6368] mt-0.5">
                      ثبت سوالات کلاسی و رای مثبت به سوالات مهم
                    </p>
                  </div>
                </button>
              </>
            )}

            {/* POLLS SUB-VIEW */}
            {activitySubTab === 'polls' && (
              <div className="space-y-4">
                {isHost && !creatingPoll && (
                  <button
                    type="button"
                    onClick={() => setCreatingPoll(true)}
                    className="w-full h-10 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-sm font-medium inline-flex items-center justify-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>ایجاد نظرسنجی جدید</span>
                  </button>
                )}

                {creatingPoll && (
                  <form
                    onSubmit={handleCreatePollSubmit}
                    className="p-3.5 rounded-xl border border-[#dadce0] bg-[#f8f9fa] space-y-2.5"
                  >
                    <input
                      type="text"
                      value={pollQuestion}
                      onChange={(e) => setPollQuestion(e.target.value)}
                      placeholder="سوال نظرسنجی..."
                      className="w-full h-9 px-3 rounded-lg border border-[#dadce0] bg-white text-sm"
                    />
                    {pollOptions.map((opt, idx) => (
                      <input
                        key={idx}
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const next = [...pollOptions];
                          next[idx] = e.target.value;
                          setPollOptions(next);
                        }}
                        placeholder={`گزینه ${toPersianDigits(idx + 1)}`}
                        className="w-full h-9 px-3 rounded-lg border border-[#dadce0] bg-white text-sm"
                      />
                    ))}
                    {pollOptions.length < 5 && (
                      <button
                        type="button"
                        onClick={() => setPollOptions([...pollOptions, ''])}
                        className="text-xs text-[#1a73e8] font-medium hover:underline"
                      >
                        + افزودن گزینه
                      </button>
                    )}
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setCreatingPoll(false)}
                        className="px-3 py-1.5 rounded-md text-xs text-[#5f6368] hover:bg-white"
                      >
                        انصراف
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 rounded-md text-xs font-medium bg-[#1a73e8] text-white"
                      >
                        انتشار نظرسنجی
                      </button>
                    </div>
                  </form>
                )}

                {room.polls.length === 0 ? (
                  <p className="text-xs text-center text-[#5f6368] py-8">
                    هنوز نظرسنجی‌ای ایجاد نشده است.
                  </p>
                ) : (
                  room.polls.map((poll: ClassroomPoll) => {
                    const totalVotes = poll.options.reduce(
                      (sum, o) => sum + o.voterIds.length,
                      0,
                    );
                    return (
                      <div
                        key={poll.id}
                        className="p-3.5 rounded-xl border border-[#dadce0] space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-[#202124]">{poll.question}</p>
                          <span className="text-[11px] text-[#5f6368] shrink-0">
                            {poll.isOpen ? 'فعال' : 'بسته شده'}
                          </span>
                        </div>
                        <div className="space-y-2">
                          {poll.options.map((opt) => {
                            const voted = opt.voterIds.includes(localParticipant.id);
                            const pct =
                              totalVotes > 0
                                ? Math.round((opt.voterIds.length / totalVotes) * 100)
                                : 0;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={!poll.isOpen}
                                onClick={() => onVotePoll(poll.id, opt.id)}
                                className={`w-full text-right rounded-lg border px-3 py-2 text-xs relative overflow-hidden transition-colors ${
                                  voted
                                    ? 'border-[#1a73e8] bg-[#e8f0fe]/60'
                                    : 'border-[#dadce0] hover:bg-[#f8f9fa]'
                                }`}
                              >
                                <motion.div
                                  className="absolute inset-y-0 right-0 bg-[#1a73e8]/15 pointer-events-none"
                                  initial={{ width: 0 }}
                                  animate={{ width: `${pct}%` }}
                                  transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                                />
                                <div className="relative flex items-center justify-between gap-2">
                                  <span className="font-medium text-[#202124]">{opt.text}</span>
                                  <span className="tabular-nums text-[#5f6368]">
                                    {toPersianDigits(pct)}٪ ({toPersianDigits(opt.voterIds.length)})
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                        {isHost && poll.isOpen && (
                          <button
                            type="button"
                            onClick={() => onClosePoll(poll.id)}
                            className="text-xs text-[#d93025] hover:underline"
                          >
                            بستن نظرسنجی
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Q&A SUB-VIEW */}
            {activitySubTab === 'qa' && (
              <div className="space-y-4">
                <form onSubmit={handleAskSubmit} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={qaInput}
                    onChange={(e) => setQaInput(e.target.value)}
                    placeholder="سوال خود را بپرسید..."
                    className="flex-1 h-10 px-3 rounded-lg border border-[#dadce0] text-sm focus:outline-none focus:border-[#1a73e8]"
                  />
                  <button
                    type="submit"
                    disabled={!qaInput.trim()}
                    className="h-10 px-4 rounded-lg bg-[#1a73e8] text-white text-xs font-medium disabled:opacity-50"
                  >
                    ثبت
                  </button>
                </form>

                {room.questions.length === 0 ? (
                  <p className="text-xs text-center text-[#5f6368] py-8">
                    هنوز سوالی پرسیده نشده است.
                  </p>
                ) : (
                  room.questions.map((q: QuestionItem) => {
                    const upvoted = q.upvoterIds.includes(localParticipant.id);
                    return (
                      <div
                        key={q.id}
                        className={`p-3 rounded-xl border space-y-2 ${
                          q.answered ? 'border-[#ceead6] bg-[#e6f4ea]/40' : 'border-[#dadce0]'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs text-[#5f6368]">
                          <span>{q.authorName}</span>
                          {q.answered && (
                            <span className="text-[#137333] font-medium">پاسخ داده شد</span>
                          )}
                        </div>
                        <p className="text-sm text-[#202124] leading-6">{q.text}</p>
                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() => onUpvoteQuestion(q.id)}
                            className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-md border ${
                              upvoted
                                ? 'border-[#1a73e8] bg-[#e8f0fe] text-[#1a73e8]'
                                : 'border-[#dadce0] text-[#5f6368]'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                            <span className="tabular-nums">
                              {toPersianDigits(q.upvoterIds.length)}
                            </span>
                          </button>
                          {isHost && (
                            <button
                              type="button"
                              onClick={() => onToggleQuestionAnswered(q.id)}
                              className="text-xs text-[#1a73e8] hover:underline"
                            >
                              {q.answered ? 'علامت به عنوان بی‌پاسخ' : 'علامت پاسخ داده شد'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
