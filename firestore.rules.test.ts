import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Static verification harness for the Dirty Dozen security invariants in firestore.rules.
 * Ensures every pillar and adversarial rejection gate is present in the deployed ruleset.
 */
const rulesPath = path.resolve(process.cwd(), 'firestore.rules');

test('firestore.rules enforces all Eight Pillars and Dirty Dozen rejections (including Study Groups)', () => {
  assert.ok(fs.existsSync(rulesPath), 'firestore.rules must exist');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  // Pillar 1 & Safety Net
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rules, /parentProfileExists\(userId\)/);
  assert.match(rules, /function isGroupMember\(groupId\)/);

  // Pillar 2 & 3: Path ID hardening & strict blueprint helpers
  assert.match(rules, /function isValidId\(id\)/);
  assert.match(rules, /function isValidInviteCode\(code\)/);
  assert.match(rules, /function isValidDateString\(val\)/);
  assert.match(rules, /function isValidProfile\(data, userId\)/);
  assert.match(rules, /function isValidNote\(data, userId\)/);
  assert.match(rules, /function isValidQuiz\(data, userId\)/);
  assert.match(rules, /function isValidPlannerTask\(data, userId\)/);
  assert.match(rules, /function isValidFlashcardDeck\(data, userId\)/);
  assert.match(rules, /function isValidActivity\(data, userId\)/);
  assert.match(rules, /function isValidUserGroupMembership\(data, userId, groupId\)/);
  assert.match(rules, /function isValidStudyGroup\(data, groupId\)/);
  assert.match(rules, /function isValidGroupInvite\(data, inviteCode\)/);
  assert.match(rules, /function isValidGroupMember\(data, groupId, memberId\)/);
  assert.match(rules, /function isValidGroupPost\(data, groupId\)/);

  // Verified user check (email spoofing protection)
  assert.match(rules, /request\.auth\.token\.email_verified == true/);

  // Shadow update & volumetric bounds (including 150KB compressed photo cap)
  assert.match(rules, /hasOnly\(/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rules, /data\.content\.size\(\) <= 25000/);
  assert.match(rules, /data\.photoDataUrl\.size\(\) <= 210000/);
  assert.match(rules, /data\.weakTopics\.size\(\) <= 10/);
  assert.match(rules, /data\.cards\.size\(\) <= 50/);

  // Temporal integrity & immutability
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rules, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);

  // Secure list queries (no blanket reads on users, studyGroups, or groupInvites)
  assert.match(rules, /allow list: if isSignedIn\(\) && isOwner\(userId\) && resource\.data\.ownerId == request\.auth\.uid;/);
  assert.match(rules, /match \/groupInvites\/\{inviteCode\}[\s\S]*allow list: if false;/);
  assert.match(rules, /match \/studyGroups\/\{groupId\}[\s\S]*allow list: if false;/);
});
