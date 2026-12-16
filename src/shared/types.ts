export type ParticipantRole = 'host' | 'student';

export type LayoutMode = 'auto' | 'tiled' | 'spotlight' | 'sidebar';

export type SidebarTab = 'none' | 'details' | 'people' | 'chat' | 'activities';

export type BackgroundEffect =
  | 'none'
  | 'blur-light'
  | 'blur-strong'
  | 'classroom'
  | 'library'
  | 'aurora'
  | 'sunset';

export type VideoFilter = 'normal' | 'warm' | 'cool' | 'bw' | 'vivid';

export type VideoOverlayEffect = 'none' | 'sparkles' | 'confetti' | 'snow' | 'hearts' | 'studio-ring';

export interface VisualEffectsConfig {
  background: BackgroundEffect;
  filter: VideoFilter;
  overlay: VideoOverlayEffect;
  studioLight: boolean;
}

export interface Participant {
  id: string;
  name: string;
  role: ParticipantRole;
  micOn: boolean;
  canSpeak: boolean;
  camOn: boolean;
  handRaised: boolean;
  handRaisedAt: number | null;
  isPresenting: boolean;
  isSpeaking: boolean;
  avatarColor: string;
  joinedAt: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: ParticipantRole;
  text: string;
  timestamp: number;
  pinned?: boolean;
}

export interface PollOption {
  id: string;
  text: string;
  voterIds: string[];
}

export interface ClassroomPoll {
  id: string;
  question: string;
  options: PollOption[];
  createdBy: string;
  createdAt: number;
  isOpen: boolean;
}

export interface QuestionItem {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  upvoterIds: string[];
  answered: boolean;
  createdAt: number;
}

export interface WhiteboardPoint {
  x: number;
  y: number;
}

export interface WhiteboardStroke {
  id: string;
  authorId: string;
  color: string;
  width: number;
  tool: 'pen' | 'highlighter' | 'eraser';
  points: WhiteboardPoint[];
}

export interface RoomSettings {
  allowChat: boolean;
  allowScreenShare: boolean;
  allowMicToggle: boolean;
  isLocked: boolean;
  hostName: string;
}

export interface RoomSnapshot {
  roomId: string;
  title: string;
  participants: Participant[];
  chatMessages: ChatMessage[];
  polls: ClassroomPoll[];
  questions: QuestionItem[];
  whiteboardStrokes: WhiteboardStroke[];
  whiteboardActive: boolean;
  settings: RoomSettings;
  createdAt: number;
}

export interface FloatingReaction {
  id: string;
  senderId: string;
  senderName: string;
  emoji: string;
  timestamp: number;
  lane: number;
}

export interface RoomPreviewInfo {
  roomId: string;
  title: string;
  participantCount: number;
  participantsPreview: Array<{ id: string; name: string; avatarColor: string }>;
  isLocked: boolean;
}
