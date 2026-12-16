import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPaginatedStage, computeGridGeometry, sortParticipantsForStage } from './meetLayout.ts';
import type { Participant } from '../shared/types.ts';

function makeParticipants(count: number): Participant[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p-${idx + 1}`,
    name: idx === 0 ? 'استاد راهنما' : `دانشجو ${idx}`,
    role: idx === 0 ? 'host' : 'student',
    micOn: idx % 2 === 0,
    canSpeak: idx === 0,
    camOn: true,
    handRaised: false,
    handRaisedAt: null,
    isPresenting: false,
    isSpeaking: false,
    avatarColor: '#1a73e8',
    joinedAt: 1000 + idx,
  }));
}

test('computeGridGeometry adapts columns cleanly for 1 to 25+ tiles', () => {
  assert.deepEqual(computeGridGeometry(1, 16), { columns: 1, rows: 1, pageSize: 16 });
  assert.deepEqual(computeGridGeometry(2, 16), { columns: 2, rows: 1, pageSize: 16 });
  assert.deepEqual(computeGridGeometry(6, 16), { columns: 3, rows: 2, pageSize: 16 });
  assert.deepEqual(computeGridGeometry(12, 16), { columns: 4, rows: 3, pageSize: 16 });
  assert.deepEqual(computeGridGeometry(16, 16), { columns: 4, rows: 4, pageSize: 16 });
});

test('buildPaginatedStage paginates 14 participants cleanly across maxTiles=9', () => {
  const list = makeParticipants(14);
  const page0 = buildPaginatedStage({
    participants: list,
    localId: 'p-14',
    pinnedId: null,
    layoutMode: 'tiled',
    maxTiles: 9,
    page: 0,
  });
  assert.equal(page0.visibleParticipants.length, 9);
  assert.equal(page0.overflowCount, 5);
  assert.equal(page0.totalPages, 2);

  const page1 = buildPaginatedStage({
    participants: list,
    localId: 'p-14',
    pinnedId: null,
    layoutMode: 'tiled',
    maxTiles: 9,
    page: 1,
  });
  assert.equal(page1.visibleParticipants.length, 5);
  assert.equal(page1.overflowCount, 0);
  assert.equal(page1.currentPage, 1);
});

test('sortParticipantsForStage prioritizes pinned, presenting, speaking, and raised hands', () => {
  const list = makeParticipants(5);
  list[3].handRaised = true;
  list[2].isSpeaking = true;
  const sorted = sortParticipantsForStage(list, 'p-1', 'p-5');
  assert.equal(sorted[0]?.id, 'p-5'); // pinned first
  assert.equal(sorted[1]?.id, 'p-3'); // speaking second
  assert.equal(sorted[2]?.id, 'p-4'); // hand raised third
});
