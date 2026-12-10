import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGroupShareLink,
  estimateDataUrlBytes,
  filterStudyGroupPosts,
  formatReadableDate,
  generateInviteCode,
  groupPostsBySubjectAndChapter,
  isValidInviteCode,
  normalizeInviteCode,
} from './studyGroup.ts';
import type { StudyGroupPost } from '../types.ts';

const SAMPLE_POSTS: StudyGroupPost[] = [
  {
    id: 'p1',
    groupId: 'g1',
    authorId: 'u1',
    authorName: 'Aarav',
    date: '2026-12-10',
    subject: 'Science',
    chapter: 'Crop Production',
    entryType: 'Question-Answer',
    title: 'What are Kharif and Rabi crops?',
    content: 'Kharif crops are sown in rainy season (June-Sept) like paddy and maize. Rabi crops are grown in winter (Oct-Mar) like wheat and gram.',
    photoDataUrl: '',
    isExamImportant: true,
    starCount: 3,
    createdAt: '2026-12-10T09:00:00.000Z',
    updatedAt: '2026-12-10T09:00:00.000Z',
  },
  {
    id: 'p2',
    groupId: 'g1',
    authorId: 'u2',
    authorName: 'Priya',
    date: '2026-12-09',
    subject: 'Mathematics',
    chapter: 'Linear Equations',
    entryType: 'Homework',
    title: 'Exercise 2.2 Q1 to Q5',
    content: 'Solve word problems on linear equations in one variable in fair notebook.',
    photoDataUrl: '',
    isExamImportant: false,
    starCount: 0,
    createdAt: '2026-12-09T14:00:00.000Z',
    updatedAt: '2026-12-09T14:00:00.000Z',
  },
  {
    id: 'p3',
    groupId: 'g1',
    authorId: 'u1',
    authorName: 'Aarav',
    date: '2026-12-09',
    subject: 'Science',
    chapter: 'Crop Production',
    entryType: 'Classwork Notes',
    title: 'Irrigation Methods',
    content: 'Sprinkler system and drip irrigation save water effectively.',
    photoDataUrl: '',
    isExamImportant: false,
    starCount: 1,
    createdAt: '2026-12-09T11:00:00.000Z',
    updatedAt: '2026-12-09T11:00:00.000Z',
  },
];

test('generateInviteCode and normalizeInviteCode produce valid 6-char uppercase codes', () => {
  const code = generateInviteCode();
  assert.equal(code.length, 6);
  assert.equal(isValidInviteCode(code), true);
  assert.equal(normalizeInviteCode('ab-9k 2z!!'), 'AB9K2Z');
  assert.equal(isValidInviteCode('ABC12'), false);
  assert.equal(buildGroupShareLink('ab12cd', 'https://studentai.app'), 'https://studentai.app/?joinGroup=AB12CD');
});

test('filterStudyGroupPosts filters by date, exam importance, subject, and search query', () => {
  const todayOnly = filterStudyGroupPosts(SAMPLE_POSTS, {
    tab: 'daily',
    selectedDate: '2026-12-10',
  });
  assert.equal(todayOnly.length, 1);
  assert.equal(todayOnly[0].id, 'p1');

  const examOnly = filterStudyGroupPosts(SAMPLE_POSTS, { tab: 'exam' });
  assert.equal(examOnly.length, 1);
  assert.equal(examOnly[0].id, 'p1');

  const byFriend = filterStudyGroupPosts(SAMPLE_POSTS, {
    tab: 'daily',
    searchQuery: 'priya',
  });
  assert.equal(byFriend.length, 1);
  assert.equal(byFriend[0].id, 'p2');

  const mathOnly = filterStudyGroupPosts(SAMPLE_POSTS, {
    tab: 'subject',
    selectedSubject: 'Mathematics',
  });
  assert.equal(mathOnly.length, 1);
  assert.equal(mathOnly[0].chapter, 'Linear Equations');
});

test('groupPostsBySubjectAndChapter organizes full-year archive cleanly under Subject -> Chapter', () => {
  const buckets = groupPostsBySubjectAndChapter(SAMPLE_POSTS);
  assert.equal(buckets.length, 2);
  assert.equal(buckets[0].subject, 'Mathematics');
  assert.equal(buckets[1].subject, 'Science');
  assert.equal(buckets[1].totalPosts, 2);
  assert.equal(buckets[1].chapters[0].chapter, 'Crop Production');
  assert.equal(buckets[1].chapters[0].posts.length, 2);
});

test('formatReadableDate and estimateDataUrlBytes work accurately', () => {
  assert.equal(formatReadableDate('2026-12-10', '2026-12-10'), 'Today');
  assert.equal(formatReadableDate('2026-12-09', '2026-12-10'), 'Yesterday');
  const sampleBase64 = 'data:image/jpeg;base64,' + 'A'.repeat(400);
  assert.equal(estimateDataUrlBytes(sampleBase64), 300);
});
