import React from 'react';

interface IconProps {
  className?: string;
}

export const MeetBrandLogo: React.FC<IconProps> = ({ className = 'w-9 h-9' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <rect x="4" y="8" width="28" height="32" rx="6" fill="#ffffff" fillOpacity="0.01" />
    <path d="M14.5 7.5L6.5 15.5H14.5V7.5Z" fill="#EA4335" />
    <path d="M6.5 15.5H14.5V32.5H6.5V15.5Z" fill="#1A73E8" />
    <path
      d="M6.5 32.5V37C6.5 39.2091 8.29086 41 10.5 41H14.5V32.5H6.5Z"
      fill="#1967D2"
    />
    <path
      d="M14.5 7.5H30.5C32.7091 7.5 34.5 9.29086 34.5 11.5V17.5L27 24L14.5 15.5V7.5Z"
      fill="#FBBC04"
    />
    <path d="M14.5 15.5H27.5V32.5H14.5V15.5Z" fill="#34A853" fillOpacity="0.14" />
    <path
      d="M27 24L34.5 30.5V37C34.5 39.2091 32.7091 41 30.5 41H14.5V32.5H27V24Z"
      fill="#34A853"
    />
    <path d="M27 24L34.5 17.5V30.5L27 24Z" fill="#188038" />
    <path
      d="M42.3 12.6C41.5 12 40.4 11.95 39.55 12.48L34.5 15.7V32.3L39.55 35.52C40.4 36.05 41.5 36 42.3 35.4C42.9 34.95 43.25 34.25 43.25 33.5V14.5C43.25 13.75 42.9 13.05 42.3 12.6Z"
      fill="#34A853"
    />
  </svg>
);

export const MicIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="9" y="2.5" width="6" height="11" rx="3" fill="currentColor" fillOpacity="0.18" />
    <path d="M5.5 10.5a6.5 6.5 0 0 0 13 0" />
    <path d="M12 17v4" />
    <path d="M8.5 21h7" />
  </svg>
);

export const MicOffIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M9 9.5v1a3 3 0 0 0 5.12 2.12" />
    <path d="M15 9.3V5.5a3 3 0 0 0-5.85-.9" />
    <path d="M18.3 11.5a6.5 6.5 0 0 1-.82 2.5" />
    <path d="M5.5 10.5a6.5 6.5 0 0 0 9.8 5.6" />
    <path d="M12 17v4" />
    <path d="M8.5 21h7" />
    <path d="M3.5 3.5l17 17" />
  </svg>
);

export const VideoCamIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="2.75" y="6" width="13.5" height="12" rx="2.75" fill="currentColor" fillOpacity="0.18" />
    <path d="M16.25 10.2l4.15-2.6a.9.9 0 0 1 1.35.78v7.24a.9.9 0 0 1-1.35.78l-4.15-2.6" />
  </svg>
);

export const VideoCamOffIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M10.5 6h3a2.75 2.75 0 0 1 2.75 2.75v3" />
    <path d="M16.25 15.25A2.75 2.75 0 0 1 13.5 18H5.5a2.75 2.75 0 0 1-2.75-2.75V8.75A2.75 2.75 0 0 1 5.5 6h.7" />
    <path d="M16.25 10.2l4.15-2.6a.9.9 0 0 1 1.35.78v7.24a.9.9 0 0 1-1.35.78l-4.15-2.6" />
    <path d="M3 3.5l18 17" />
  </svg>
);

export const CallEndIcon: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 8.75c-3.95 0-7.65 1.48-10.37 4.02-.54.5-.57 1.35-.05 1.88l1.94 1.97c.49.5 1.29.52 1.81.04l2.06-1.88c.35-.32.56-.77.56-1.25v-1.72c1.3-.36 2.66-.56 4.05-.56s2.75.2 4.05.56v1.72c0 .48.21.93.56 1.25l2.06 1.88c.52.48 1.32.46 1.81-.04l1.94-1.97c.52-.53.49-1.38-.05-1.88C19.65 10.23 15.95 8.75 12 8.75z" />
  </svg>
);

export const PresentToAllIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="2.75" y="4" width="18.5" height="14" rx="2.5" fill="currentColor" fillOpacity="0.1" />
    <path d="M12 14.5V8.5" />
    <path d="M9 11.2l3-3 3 3" />
    <path d="M8.5 20.5h7" />
  </svg>
);

export const RaiseHandIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.85"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M18 11.5V6.8a1.3 1.3 0 0 0-2.6 0v4.2" />
    <path d="M15.4 10.5V4.8a1.3 1.3 0 0 0-2.6 0v6.2" />
    <path d="M12.8 10.5V4a1.3 1.3 0 0 0-2.6 0v7.5" />
    <path d="M10.2 11.5V6.3a1.3 1.3 0 0 0-2.6 0v7.2l-1.35-1.6a1.45 1.45 0 0 0-2.25 1.8l2.55 4.2A5.5 5.5 0 0 0 11.3 21h1.7a5 5 0 0 0 5-5v-4.5z" fill="currentColor" fillOpacity="0.14" />
  </svg>
);

export const CaptionsIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="2.75" y="4.75" width="18.5" height="14.5" rx="2.75" fill="currentColor" fillOpacity="0.1" />
    <path d="M10 10.2a1.7 1.7 0 0 0-1.5-.95 1.75 1.75 0 0 0-1.75 1.75v2a1.75 1.75 0 0 0 1.75 1.75 1.7 1.7 0 0 0 1.5-.95" />
    <path d="M17.25 10.2a1.7 1.7 0 0 0-1.5-.95A1.75 1.75 0 0 0 14 11v2a1.75 1.75 0 0 0 1.75 1.75 1.7 1.7 0 0 0 1.5-.95" />
  </svg>
);

export const MoodReactionIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9.25" fill="currentColor" fillOpacity="0.1" />
    <circle cx="9" cy="10" r="1" fill="currentColor" stroke="none" />
    <circle cx="15" cy="10" r="1" fill="currentColor" stroke="none" />
    <path d="M8.5 14.2a4.3 4.3 0 0 0 7 0" />
  </svg>
);

export const MoreVertIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <circle cx="12" cy="5.75" r="1.75" />
    <circle cx="12" cy="12" r="1.75" />
    <circle cx="12" cy="18.25" r="1.75" />
  </svg>
);

export const InfoOutlineIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9.25" />
    <path d="M12 11.5v4.75" />
    <circle cx="12" cy="8" r="1" fill="currentColor" stroke="none" />
  </svg>
);

export const PeopleIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="9.25" cy="8.25" r="3.25" fill="currentColor" fillOpacity="0.14" />
    <path d="M3.25 19.25a6 6 0 0 1 12 0" />
    <path d="M16 5.5a3 3 0 0 1 0 5.5" />
    <path d="M17.75 13.75a5 5 0 0 1 3 4.75" />
  </svg>
);

export const ChatBubbleIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M4.5 5.25h15a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2H8.5l-4.5 3.25V7.25a2 2 0 0 1 2-2z"
      fill="currentColor"
      fillOpacity="0.12"
    />
    <path d="M8.5 10.25h7" />
    <path d="M8.5 13.5h4.5" />
  </svg>
);

export const ActivitiesIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 3.25l4.75 8h-9.5L12 3.25z" fill="currentColor" fillOpacity="0.14" />
    <circle cx="17.25" cy="17" r="3.5" fill="currentColor" fillOpacity="0.14" />
    <rect x="3.5" y="13.75" width="6.5" height="6.5" rx="1.4" fill="currentColor" fillOpacity="0.14" />
  </svg>
);

export const PinIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M9 4.5h6v5.2l2.2 2.55v1.5H6.8v-1.5L9 9.7V4.5z" fill="currentColor" fillOpacity="0.16" />
    <path d="M12 13.75v6.75" />
  </svg>
);

export const ShieldHostIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M12 2.75l7.75 3.25v5.5c0 4.9-3.25 9.15-7.75 10.5-4.5-1.35-7.75-5.6-7.75-10.5V6L12 2.75z"
      fill="currentColor"
      fillOpacity="0.12"
    />
    <path d="M9.5 12l1.8 1.8 3.6-3.8" />
  </svg>
);

export const VisualEffectsIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3z"
      fill="currentColor"
      fillOpacity="0.18"
    />
    <path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z" />
    <path d="M5.5 16l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6.6-1.4z" />
  </svg>
);

export const LayoutGridIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.75" fill="currentColor" fillOpacity="0.12" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="1.75" fill="currentColor" fillOpacity="0.12" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="1.75" fill="currentColor" fillOpacity="0.12" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="1.75" fill="currentColor" fillOpacity="0.12" />
  </svg>
);
