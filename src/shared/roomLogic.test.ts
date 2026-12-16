import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addOrUpdateParticipant,
  appendChatMessage,
  createInitialRoom,
  generateMeetCode,
  removeParticipantById,
  sanitizeRoomCode,
  toggleQuestionUpvote,
  voteInPoll,
} from './roomLogic.ts';
import type { ClassroomPoll, QuestionItem } from './types.ts';

test('generateMeetCode produces xxx-yyyy-zzz Google Meet format', () => {
  const code = generateMeetCode(() => 0.1);
  assert.match(code, /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
});

test('sanitizeRoomCode extracts code from full URL or raw code', () => {
  assert.equal(sanitizeRoomCode('https://example.com/?room=KLS-1234-ABC'), 'kls-1234-abc');
  assert.equal(sanitizeRoomCode('  abc-defg-hij  '), 'abc-defg-hij');
  assert.equal(sanitizeRoomCode('   '), '');
});

test('room supports 15+ simultaneous participants without conflict', () => {
  const room = createInitialRoom('kls-test-001', 'ریاضی پیشرفته');
  for (let i = 1; i <= 15; i += 1) {
    const res = addOrUpdateParticipant(
      room,
      {
        id: `user-${i}`,
        name: i === 1 ? 'استاد رضایی' : `دانشجو ${i}`,
        role: i === 1 ? 'host' : 'student',
        micOn: i === 1,
        camOn: true,
      },
      1000 + i,
    );
    assert.equal(res.ok, true);
  }
  assert.equal(room.participants.length, 15);
  assert.equal(room.participants[0]?.role, 'host');
  assert.equal(room.participants[14]?.role, 'student');

  assert.equal(removeParticipantById(room, 'user-5'), true);
  assert.equal(room.participants.length, 14);
});

test('locked room prevents students from joining while allowing host', () => {
  const room = createInitialRoom('kls-lock-001');
  room.settings.isLocked = true;
  const studentRes = addOrUpdateParticipant(room, {
    id: 's1',
    name: 'علی',
    role: 'student',
    micOn: false,
    camOn: false,
  });
  assert.equal(studentRes.ok, false);

  const hostRes = addOrUpdateParticipant(room, {
    id: 'h1',
    name: 'استاد',
    role: 'host',
    micOn: true,
    camOn: true,
  });
  assert.equal(hostRes.ok, true);
});

test('chat idempotency and host chat lock enforcement', () => {
  const room = createInitialRoom('kls-chat-001');
  const first = appendChatMessage(room, {
    id: 'm1',
    senderId: 's1',
    senderName: 'سارا',
    senderRole: 'student',
    text: 'سلام استاد',
    timestamp: 100,
  });
  assert.equal(first.ok, true);

  // Duplicate message id is idempotent
  const dup = appendChatMessage(room, {
    id: 'm1',
    senderId: 's1',
    senderName: 'سارا',
    senderRole: 'student',
    text: 'سلام استاد',
    timestamp: 100,
  });
  assert.equal(dup.ok, true);
  assert.equal(room.chatMessages.length, 1);

  room.settings.allowChat = false;
  const blocked = appendChatMessage(room, {
    id: 'm2',
    senderId: 's1',
    senderName: 'سارا',
    senderRole: 'student',
    text: 'پیام مسدود',
    timestamp: 200,
  });
  assert.equal(blocked.ok, false);
});

test('poll voting moves vote cleanly and Q&A upvote toggles', () => {
  const poll: ClassroomPoll = {
    id: 'p1',
    question: 'آیا مبحث واضح بود؟',
    options: [
      { id: 'o1', text: 'بله', voterIds: [] },
      { id: 'o2', text: 'نیاز به مثال بیشتر', voterIds: [] },
    ],
    createdBy: 'استاد',
    createdAt: 10,
    isOpen: true,
  };
  voteInPoll(poll, 'o1', 'u1');
  assert.deepEqual(poll.options[0]?.voterIds, ['u1']);
  voteInPoll(poll, 'o2', 'u1');
  assert.deepEqual(poll.options[0]?.voterIds, []);
  assert.deepEqual(poll.options[1]?.voterIds, ['u1']);

  const q: QuestionItem = {
    id: 'q1',
    authorId: 'u2',
    authorName: 'مریم',
    text: 'تمرین کی تحویل داده شود؟',
    upvoterIds: ['u2'],
    answered: false,
    createdAt: 20,
  };
  toggleQuestionUpvote(q, 'u1');
  assert.deepEqual(q.upvoterIds, ['u2', 'u1']);
  toggleQuestionUpvote(q, 'u1');
  assert.deepEqual(q.upvoterIds, ['u2']);
});

test('students cannot speak until host grants mic permission or allows open mic', () => {
  const room = createInitialRoom('kls-perm-001');
  assert.equal(room.settings.allowMicToggle, false);

  const host = addOrUpdateParticipant(room, {
    id: 'h1',
    name: 'استاد',
    role: 'host',
    micOn: true,
    camOn: false,
  });
  assert.equal(host.ok, true);
  if (host.ok) {
    assert.equal(host.participant.canSpeak, true);
    assert.equal(host.participant.micOn, true);
  }

  const student = addOrUpdateParticipant(room, {
    id: 's1',
    name: 'دانشجو',
    role: 'student',
    micOn: true, // attempted unmute on join should be clamped to false
    camOn: false,
  });
  assert.equal(student.ok, true);
  if (student.ok) {
    assert.equal(student.participant.canSpeak, false);
    assert.equal(student.participant.micOn, false);
  }
});
