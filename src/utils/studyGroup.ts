import type { StudentClass, StudyGroupEntryType, StudyGroupPost } from '../types';

export const STUDY_GROUP_STORAGE_KEY = 'student_ai_study_groups_v1';

// Safe unambiguous uppercase alphanumeric characters (excludes O/0/I/1 for easy classroom sharing)
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateInviteCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += INVITE_ALPHABET[Math.floor(Math.random() * INVITE_ALPHABET.length)];
  }
  return code;
}

export function normalizeInviteCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function isValidInviteCode(code: string): boolean {
  return /^[A-Z0-9]{6}$/.test(code);
}

export function getTodayDateString(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatReadableDate(dateStr: string, todayStr: string = getTodayDateString()): string {
  if (!dateStr) return '';
  if (dateStr === todayStr) return 'Today';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const dateObj = new Date(parts[0], parts[1] - 1, parts[2]);
  const todayParts = todayStr.split('-').map(Number);
  if (todayParts.length === 3 && !todayParts.some(Number.isNaN)) {
    const todayObj = new Date(todayParts[0], todayParts[1] - 1, todayParts[2]);
    const diffDays = Math.round((todayObj.getTime() - dateObj.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 1) return 'Yesterday';
  }
  return dateObj.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function buildGroupShareLink(inviteCode: string, origin?: string): string {
  const safeCode = normalizeInviteCode(inviteCode);
  const base =
    origin ||
    (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '');
  if (!base) return `?joinGroup=${safeCode}`;
  return `${base}/?joinGroup=${safeCode}`;
}

export function estimateDataUrlBytes(dataUrl: string): number {
  if (!dataUrl) return 0;
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export const MAX_COMPRESSED_PHOTO_BYTES = 150 * 1024; // Strict 150 KB Free-Tier cap

/**
 * Compresses a notebook or blackboard image client-side using HTML5 Canvas.
 * Max width 800px, starting at JPEG quality 0.6, iteratively reducing quality/scale
 * until strictly under 150 KB Base64 so it fits safely in Firestore Free Spark plan.
 */
export async function compressNotebookPhoto(
  file: File
): Promise<{ dataUrl: string; sizeKB: number; width: number; height: number }> {
  const imageDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the selected image file.'));
    el.src = imageDataUrl;
  });

  let maxWidth = 800;
  let quality = 0.6;
  let resultDataUrl = '';
  let finalW = img.naturalWidth || img.width;
  let finalH = img.naturalHeight || img.height;

  for (let attempt = 0; attempt < 6; attempt++) {
    const scale = finalW > maxWidth ? maxWidth / finalW : 1;
    const targetW = Math.max(1, Math.round(finalW * scale));
    const targetH = Math.max(1, Math.round(finalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image compression is not supported on this device.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    resultDataUrl = canvas.toDataURL('image/jpeg', quality);
    const byteSize = estimateDataUrlBytes(resultDataUrl);

    if (byteSize <= MAX_COMPRESSED_PHOTO_BYTES && resultDataUrl.length <= 205000) {
      return {
        dataUrl: resultDataUrl,
        sizeKB: Math.max(1, Math.round(byteSize / 1024)),
        width: targetW,
        height: targetH,
      };
    }

    if (quality > 0.35) {
      quality = Number((quality - 0.12).toFixed(2));
    } else {
      maxWidth = Math.round(maxWidth * 0.78);
      finalW = targetW;
      finalH = targetH;
    }
  }

  const finalBytes = estimateDataUrlBytes(resultDataUrl);
  if (finalBytes > MAX_COMPRESSED_PHOTO_BYTES || resultDataUrl.length > 205000) {
    throw new Error('Photo is still above 150 KB after compression. Please crop or take a simpler photo.');
  }

  return {
    dataUrl: resultDataUrl,
    sizeKB: Math.max(1, Math.round(finalBytes / 1024)),
    width: maxWidth,
    height: finalH,
  };
}

export interface StudyGroupFilterOptions {
  tab: 'daily' | 'subject' | 'exam';
  selectedDate?: string; // '' means all dates
  selectedSubject?: string; // 'All' or '' means all subjects
  searchQuery?: string;
}

export function filterStudyGroupPosts(
  posts: StudyGroupPost[],
  opts: StudyGroupFilterOptions
): StudyGroupPost[] {
  const q = (opts.searchQuery || '').trim().toLowerCase();

  return posts
    .filter((post) => {
      if (opts.tab === 'exam' && !post.isExamImportant && post.entryType !== 'Important for Exam') {
        return false;
      }
      if (opts.tab === 'daily' && opts.selectedDate && post.date !== opts.selectedDate) {
        return false;
      }
      if (opts.selectedSubject && opts.selectedSubject !== 'All' && post.subject !== opts.selectedSubject) {
        return false;
      }
      if (q) {
        const haystack = [
          post.title,
          post.content,
          post.subject,
          post.chapter,
          post.authorName,
          post.entryType,
          post.date,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });
}

export interface SubjectChapterBucket {
  subject: string;
  totalPosts: number;
  chapters: Array<{
    chapter: string;
    posts: StudyGroupPost[];
  }>;
}

export function groupPostsBySubjectAndChapter(posts: StudyGroupPost[]): SubjectChapterBucket[] {
  const subjectMap = new Map<string, Map<string, StudyGroupPost[]>>();

  for (const post of posts) {
    const subj = post.subject.trim() || 'General';
    const chap = post.chapter.trim() || 'General Notes';
    if (!subjectMap.has(subj)) {
      subjectMap.set(subj, new Map<string, StudyGroupPost[]>());
    }
    const chapMap = subjectMap.get(subj)!;
    if (!chapMap.has(chap)) {
      chapMap.set(chap, []);
    }
    chapMap.get(chap)!.push(post);
  }

  return Array.from(subjectMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([subject, chapMap]) => {
      const chapters = Array.from(chapMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([chapter, chapPosts]) => ({
          chapter,
          posts: chapPosts.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
        }));
      const totalPosts = chapters.reduce((acc, c) => acc + c.posts.length, 0);
      return { subject, totalPosts, chapters };
    });
}

export function getEntryTypeBadgeStyle(type: StudyGroupEntryType): string {
  switch (type) {
    case 'Question-Answer':
      return 'bg-[#E6F0FF] text-[#1E62FF] border-[#C5DCFF]';
    case 'Homework':
      return 'bg-[#FFF0DB] text-[#C2410C] border-[#FED7AA]';
    case 'Board/Notebook Photo':
      return 'bg-[#F3E8FF] text-[#7C3AED] border-[#E9D5FF]';
    case 'Important for Exam':
      return 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]';
    case 'Classwork Notes':
    default:
      return 'bg-[#DCFCE7] text-[#047857] border-[#BBF7D0]';
  }
}

export function createStarterGroupMeta(name: string, studentClass: StudentClass, creatorName: string, creatorId: string) {
  const now = new Date().toISOString();
  const groupId = `grp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const inviteCode = generateInviteCode();
  return {
    groupId,
    name: name.trim().slice(0, 80),
    studentClass,
    inviteCode,
    creatorId,
    creatorName: (creatorName || 'Student').trim().slice(0, 80),
    createdAt: now,
    updatedAt: now,
  };
}
