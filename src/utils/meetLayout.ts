import type { LayoutMode, Participant } from '../shared/types.ts';

export interface GridGeometry {
  columns: number;
  rows: number;
  pageSize: number;
}

export interface PaginatedStage {
  stageParticipant: Participant | null;
  visibleParticipants: Participant[];
  overflowCount: number;
  totalPages: number;
  currentPage: number;
  grid: GridGeometry;
}

export function sortParticipantsForStage(
  participants: Participant[],
  localId: string,
  pinnedId: string | null,
): Participant[] {
  return [...participants].sort((a, b) => {
    if (a.id === pinnedId) return -1;
    if (b.id === pinnedId) return 1;
    if (a.isPresenting !== b.isPresenting) return a.isPresenting ? -1 : 1;
    if (a.isSpeaking !== b.isSpeaking) return a.isSpeaking ? -1 : 1;
    if (a.handRaised !== b.handRaised) return a.handRaised ? -1 : 1;
    if (a.role !== b.role) return a.role === 'host' ? -1 : 1;
    if (a.id === localId) return 1;
    if (b.id === localId) return -1;
    return a.joinedAt - b.joinedAt;
  });
}

export function computeGridGeometry(count: number, maxTiles: number): GridGeometry {
  const effective = Math.max(1, Math.min(count, maxTiles));
  if (effective === 1) return { columns: 1, rows: 1, pageSize: maxTiles };
  if (effective === 2) return { columns: 2, rows: 1, pageSize: maxTiles };
  if (effective <= 4) return { columns: 2, rows: 2, pageSize: maxTiles };
  if (effective <= 6) return { columns: 3, rows: 2, pageSize: maxTiles };
  if (effective <= 9) return { columns: 3, rows: 3, pageSize: maxTiles };
  if (effective <= 12) return { columns: 4, rows: 3, pageSize: maxTiles };
  if (effective <= 16) return { columns: 4, rows: 4, pageSize: maxTiles };
  if (effective <= 25) return { columns: 5, rows: 5, pageSize: maxTiles };
  if (effective <= 36) return { columns: 6, rows: 6, pageSize: maxTiles };
  return { columns: 7, rows: 7, pageSize: maxTiles };
}

export function buildPaginatedStage(options: {
  participants: Participant[];
  localId: string;
  pinnedId: string | null;
  layoutMode: LayoutMode;
  maxTiles: number;
  page: number;
}): PaginatedStage {
  const { participants, localId, pinnedId, layoutMode, maxTiles, page } = options;
  const sorted = sortParticipantsForStage(participants, localId, pinnedId);

  if (sorted.length === 0) {
    return {
      stageParticipant: null,
      visibleParticipants: [],
      overflowCount: 0,
      totalPages: 1,
      currentPage: 0,
      grid: { columns: 1, rows: 1, pageSize: maxTiles },
    };
  }

  const presenter = sorted.find((p) => p.isPresenting) ?? null;
  const pinned = sorted.find((p) => p.id === pinnedId) ?? null;
  const effectiveMode: LayoutMode =
    layoutMode === 'auto' ? (presenter || pinned ? 'sidebar' : 'tiled') : layoutMode;

  if (effectiveMode === 'spotlight') {
    const spotlightTarget = pinned ?? presenter ?? sorted[0] ?? null;
    const rest = spotlightTarget ? sorted.filter((p) => p.id !== spotlightTarget.id) : [];
    return {
      stageParticipant: spotlightTarget,
      visibleParticipants: [],
      overflowCount: rest.length,
      totalPages: 1,
      currentPage: 0,
      grid: { columns: 1, rows: 1, pageSize: 1 },
    };
  }

  if (effectiveMode === 'sidebar') {
    const primary = pinned ?? presenter ?? sorted[0] ?? null;
    const stripPool = primary ? sorted.filter((p) => p.id !== primary.id) : [];
    const stripLimit = Math.min(8, Math.max(4, maxTiles - 1));
    const totalPages = Math.max(1, Math.ceil(stripPool.length / stripLimit));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const start = safePage * stripLimit;
    const visibleStrip = stripPool.slice(start, start + stripLimit);
    const overflowCount = Math.max(0, stripPool.length - (start + visibleStrip.length));
    return {
      stageParticipant: primary,
      visibleParticipants: visibleStrip,
      overflowCount,
      totalPages,
      currentPage: safePage,
      grid: { columns: 1, rows: visibleStrip.length || 1, pageSize: stripLimit },
    };
  }

  // Tiled mode (supports 10+ to 49+ participants with crisp Google Meet pagination)
  const clampedMax = Math.max(4, Math.min(49, maxTiles));
  const totalPages = Math.max(1, Math.ceil(sorted.length / clampedMax));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const start = safePage * clampedMax;
  const slice = sorted.slice(start, start + clampedMax);
  const overflowCount = Math.max(0, sorted.length - (start + slice.length));

  return {
    stageParticipant: null,
    visibleParticipants: slice,
    overflowCount,
    totalPages,
    currentPage: safePage,
    grid: computeGridGeometry(slice.length, clampedMax),
  };
}
