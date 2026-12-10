import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  BookOpen,
  Brain,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Filter,
  FolderOpen,
  Hash,
  Image as ImageIcon,
  LogIn,
  LogOut,
  Plus,
  Search,
  Share2,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import {
  createCloudGroupPost,
  createCloudStudyGroup,
  deleteCloudGroupPost,
  joinCloudStudyGroupByCode,
  leaveCloudStudyGroup,
  loadCloudUserGroups,
  subscribeCloudGroupMembers,
  subscribeCloudGroupPosts,
  toggleCloudGroupPostImportant,
} from '../lib/firebase';
import {
  ALL_CLASSES,
  STUDY_GROUP_ENTRY_TYPES,
  SUBJECT_LIST,
  type QuizQuestion,
  type StudentClass,
  type StudyGroup,
  type StudyGroupEntryType,
  type StudyGroupMember,
  type StudyGroupPost,
} from '../types';
import { formatAcademicMarkdown } from '../utils/formatMarkdown';
import {
  STUDY_GROUP_STORAGE_KEY,
  buildGroupShareLink,
  compressNotebookPhoto,
  createStarterGroupMeta,
  filterStudyGroupPosts,
  formatReadableDate,
  getEntryTypeBadgeStyle,
  getTodayDateString,
  groupPostsBySubjectAndChapter,
  isValidInviteCode,
  normalizeInviteCode,
} from '../utils/studyGroup';
import { ErrorBanner, ModuleShell, ResponseActionBar, SkeletonLoader } from '../components/ModuleShell';

interface LocalStudyGroupStore {
  groups: StudyGroup[];
  postsByGroup: Record<string, StudyGroupPost[]>;
  activeGroupId: string | null;
}

const EMPTY_LOCAL_STORE: LocalStudyGroupStore = {
  groups: [],
  postsByGroup: {},
  activeGroupId: null,
};

function loadLocalGroups(): LocalStudyGroupStore {
  try {
    const raw = localStorage.getItem(STUDY_GROUP_STORAGE_KEY);
    if (!raw) return EMPTY_LOCAL_STORE;
    const parsed = JSON.parse(raw) as Partial<LocalStudyGroupStore>;
    return {
      groups: Array.isArray(parsed.groups) ? parsed.groups : [],
      postsByGroup:
        parsed.postsByGroup && typeof parsed.postsByGroup === 'object' ? parsed.postsByGroup : {},
      activeGroupId: typeof parsed.activeGroupId === 'string' ? parsed.activeGroupId : null,
    };
  } catch {
    return EMPTY_LOCAL_STORE;
  }
}

function saveLocalGroups(store: LocalStudyGroupStore) {
  try {
    localStorage.setItem(STUDY_GROUP_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore localStorage quota warnings
  }
}

interface StudyGroupModuleProps {
  initialJoinCode?: string | null;
  onConsumedJoinCode?: () => void;
  onBack: () => void;
  onOpenQuickSwitcher: () => void;
}

export const StudyGroupModule: React.FC<StudyGroupModuleProps> = ({
  initialJoinCode,
  onConsumedJoinCode,
  onBack,
  onOpenQuickSwitcher,
}) => {
  const { state, user, signInWithGoogle, logActivity, recordQuizAttempt } = useStudent();
  const todayStr = useMemo(() => getTodayDateString(), []);

  // Groups & posts state (localStorage + live Firestore sync when signed in)
  const [localStore, setLocalStore] = useState<LocalStudyGroupStore>(() => loadLocalGroups());
  const [cloudGroups, setCloudGroups] = useState<StudyGroup[]>([]);
  const [cloudPosts, setCloudPosts] = useState<StudyGroupPost[]>([]);
  const [cloudMembers, setCloudMembers] = useState<StudyGroupMember[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(() => loadLocalGroups().activeGroupId);
  const [cloudLoading, setCloudLoading] = useState(false);

  // Modals & composer
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  // Create group form
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupClass, setNewGroupClass] = useState<StudentClass>(state.profile.studentClass);
  const [groupBusy, setGroupBusy] = useState(false);
  const [groupFormError, setGroupFormError] = useState<string | null>(null);

  // Join group form
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  // Share feedback
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  // Post composer form
  const [postDate, setPostDate] = useState(todayStr);
  const [postSubject, setPostSubject] = useState('Science');
  const [postChapter, setPostChapter] = useState('');
  const [postEntryType, setPostEntryType] = useState<StudyGroupEntryType>('Question-Answer');
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [postAuthorName, setPostAuthorName] = useState(state.profile.displayName || 'Student');
  const [postImportant, setPostImportant] = useState(false);
  const [postPhotoUrl, setPostPhotoUrl] = useState('');
  const [postPhotoKB, setPostPhotoKB] = useState<number | null>(null);
  const [photoCompressing, setPhotoCompressing] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const [postSaving, setPostSaving] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Archive filters & tabs
  const [archiveTab, setArchiveTab] = useState<'daily' | 'subject' | 'exam'>('daily');
  const [dateFilter, setDateFilter] = useState<string>(todayStr);
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});

  // Built-in Gemini AI Assistant states (100% Free Tier)
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [daySummary, setDaySummary] = useState<{ date: string; markdown: string } | null>(null);

  const [explainingPostId, setExplainingPostId] = useState<string | null>(null);
  const [explanations, setExplanations] = useState<Record<string, string>>({});
  const [explainErrors, setExplainErrors] = useState<Record<string, string>>({});

  // Interactive Quiz from Group Notes modal
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [quizMeta, setQuizMeta] = useState<{ title: string; subject: string; chapter: string } | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  // Persist local store cleanly
  useEffect(() => {
    saveLocalGroups({ ...localStore, activeGroupId });
  }, [localStore, activeGroupId]);

  // Handle ?joinGroup=CODE deep link
  useEffect(() => {
    if (initialJoinCode) {
      const normalized = normalizeInviteCode(initialJoinCode);
      if (normalized) {
        setJoinCodeInput(normalized);
        setJoinModalOpen(true);
      }
      onConsumedJoinCode?.();
    }
  }, [initialJoinCode, onConsumedJoinCode]);

  // Sync user's joined cloud groups when signed in
  useEffect(() => {
    if (!user) {
      setCloudGroups([]);
      setCloudPosts([]);
      setCloudMembers([]);
      return;
    }
    let cancelled = false;
    setCloudLoading(true);
    loadCloudUserGroups(user.uid)
      .then((groups) => {
        if (!cancelled) {
          setCloudGroups(groups);
          if (groups.length > 0) {
            setActiveGroupId((prev) => prev || groups[0].id);
          }
        }
      })
      .catch(() => {
        // Fallback smoothly to localStorage
      })
      .finally(() => {
        if (!cancelled) setCloudLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Combined groups list (cloud + local deduplicated by id)
  const allGroups = useMemo(() => {
    const map = new Map<string, StudyGroup>();
    localStore.groups.forEach((g) => map.set(g.id, g));
    cloudGroups.forEach((g) => map.set(g.id, g));
    return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [localStore.groups, cloudGroups]);

  // Keep activeGroupId valid
  useEffect(() => {
    if (allGroups.length === 0) {
      if (activeGroupId !== null) setActiveGroupId(null);
      return;
    }
    if (!activeGroupId || !allGroups.some((g) => g.id === activeGroupId)) {
      setActiveGroupId(allGroups[0].id);
    }
  }, [allGroups, activeGroupId]);

  const activeGroup = useMemo(
    () => allGroups.find((g) => g.id === activeGroupId) || null,
    [allGroups, activeGroupId]
  );

  const isActiveGroupInCloud = useMemo(
    () => Boolean(user && activeGroup && cloudGroups.some((g) => g.id === activeGroup.id)),
    [user, activeGroup, cloudGroups]
  );

  // Live subscribe to active cloud group posts & members
  useEffect(() => {
    if (!user || !activeGroup || !isActiveGroupInCloud) {
      setCloudPosts([]);
      setCloudMembers([]);
      return;
    }
    const unsubPosts = subscribeCloudGroupPosts(activeGroup.id, (posts) => {
      setCloudPosts(posts);
    });
    const unsubMembers = subscribeCloudGroupMembers(activeGroup.id, (members) => {
      setCloudMembers(members);
    });
    return () => {
      unsubPosts();
      unsubMembers();
    };
  }, [user, activeGroup, isActiveGroupInCloud]);

  // Active group's merged posts
  const activePosts = useMemo(() => {
    if (!activeGroup) return [];
    const localList = localStore.postsByGroup[activeGroup.id] || [];
    if (!isActiveGroupInCloud) return localList;
    const map = new Map<string, StudyGroupPost>();
    localList.forEach((p) => map.set(p.id, p));
    cloudPosts.forEach((p) => map.set(p.id, p));
    return Array.from(map.values());
  }, [activeGroup, localStore.postsByGroup, isActiveGroupInCloud, cloudPosts]);

  // Reset per-group transient summaries when switching groups
  useEffect(() => {
    setDaySummary(null);
    setSummaryError(null);
  }, [activeGroupId]);

  const todayPosts = useMemo(
    () => activePosts.filter((p) => p.date === todayStr),
    [activePosts, todayStr]
  );

  const filteredPosts = useMemo(
    () =>
      filterStudyGroupPosts(activePosts, {
        tab: archiveTab,
        selectedDate: archiveTab === 'daily' ? dateFilter : '',
        selectedSubject: subjectFilter,
        searchQuery,
      }),
    [activePosts, archiveTab, dateFilter, subjectFilter, searchQuery]
  );

  const subjectBuckets = useMemo(
    () => groupPostsBySubjectAndChapter(filteredPosts),
    [filteredPosts]
  );

  const examImportantCount = useMemo(
    () => activePosts.filter((p) => p.isExamImportant || p.entryType === 'Important for Exam').length,
    [activePosts]
  );

  const availableDates = useMemo(() => {
    const set = new Set<string>(activePosts.map((p) => p.date));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [activePosts]);

  // Create a new Study Group
  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newGroupName.trim();
    if (cleanName.length < 2) {
      setGroupFormError('Please enter a group name (e.g., "Class 8 - School Friends").');
      return;
    }
    setGroupBusy(true);
    setGroupFormError(null);
    try {
      const displayName = user?.displayName?.split(' ')[0] || state.profile.displayName || 'Student';
      const starter = createStarterGroupMeta(cleanName, newGroupClass, displayName, user?.uid || 'local_student');

      let created: StudyGroup = {
        id: starter.groupId,
        name: starter.name,
        studentClass: starter.studentClass,
        inviteCode: starter.inviteCode,
        creatorId: starter.creatorId,
        creatorName: starter.creatorName,
        role: 'creator',
        createdAt: starter.createdAt,
        updatedAt: starter.updatedAt,
      };

      if (user) {
        try {
          created = await createCloudStudyGroup(user.uid, displayName, {
            id: starter.groupId,
            name: starter.name,
            studentClass: starter.studentClass,
            inviteCode: starter.inviteCode,
          });
          setCloudGroups((prev) => [created, ...prev.filter((g) => g.id !== created.id)]);
        } catch {
          // Graceful fallback to local device storage if Firestore is unreachable
        }
      }

      setLocalStore((prev) => ({
        ...prev,
        groups: [created, ...prev.groups.filter((g) => g.id !== created.id)],
        postsByGroup: {
          ...prev.postsByGroup,
          [created.id]: prev.postsByGroup[created.id] || [],
        },
        activeGroupId: created.id,
      }));
      setActiveGroupId(created.id);
      setNewGroupName('');
      setCreateModalOpen(false);
      logActivity('Study Group', 'Collaborative', `Created study group: ${created.name}`);
    } finally {
      setGroupBusy(false);
    }
  };

  // Join existing group via 6-char invite code
  const handleJoinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeInviteCode(joinCodeInput);
    if (!isValidInviteCode(code)) {
      setJoinError('Please enter a valid 6-character Group Invite Code.');
      return;
    }

    // Check if already joined locally
    const existingLocal = allGroups.find((g) => g.inviteCode === code);
    if (existingLocal) {
      setActiveGroupId(existingLocal.id);
      setJoinCodeInput('');
      setJoinError(null);
      setJoinModalOpen(false);
      return;
    }

    setGroupBusy(true);
    setJoinError(null);
    try {
      if (user) {
        const displayName = user.displayName?.split(' ')[0] || state.profile.displayName || 'Student';
        const joined = await joinCloudStudyGroupByCode(user.uid, displayName, code);
        if (!joined) {
          setJoinError(`No Study Group found with code "${code}". Double-check the 6 characters with your friend.`);
          return;
        }
        setCloudGroups((prev) => [joined, ...prev.filter((g) => g.id !== joined.id)]);
        setLocalStore((prev) => ({
          ...prev,
          groups: [joined, ...prev.groups.filter((g) => g.id !== joined.id)],
          activeGroupId: joined.id,
        }));
        setActiveGroupId(joined.id);
        setJoinCodeInput('');
        setJoinModalOpen(false);
        logActivity('Study Group', 'Collaborative', `Joined study group: ${joined.name}`);
      } else {
        setJoinError(
          'Sign in with Google to join a classmate\'s live synced group using their invite code, or create a group right here on your device.'
        );
      }
    } catch {
      setJoinError('Could not join this group right now. Please check your internet connection and try again.');
    } finally {
      setGroupBusy(false);
    }
  };

  // Copy 6-char invite code or Share Link
  const handleCopyInviteCode = async () => {
    if (!activeGroup) return;
    try {
      await navigator.clipboard.writeText(activeGroup.inviteCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleShareInviteLink = async () => {
    if (!activeGroup) return;
    const shareUrl = buildGroupShareLink(activeGroup.inviteCode);
    const shareText = `Join our "${activeGroup.name}" (${activeGroup.studentClass}) Study Group on Student AI! Use invite code: ${activeGroup.inviteCode}\n${shareUrl}`;
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: `${activeGroup.name} — Student AI Study Group`,
          text: shareText,
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(shareText);
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2000);
    } catch {
      try {
        await navigator.clipboard.writeText(shareText);
        setCopiedShareLink(true);
        setTimeout(() => setCopiedShareLink(false), 2000);
      } catch {
        // Ignore
      }
    }
  };

  // Handle compressed notebook/blackboard photo upload (< 150 KB)
  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPostError(null);
    setPhotoCompressing(true);
    try {
      const compressed = await compressNotebookPhoto(file);
      setPostPhotoUrl(compressed.dataUrl);
      setPostPhotoKB(compressed.sizeKB);
    } catch (err) {
      setPostError(err instanceof Error ? err.message : 'Could not compress the selected photo.');
    } finally {
      setPhotoCompressing(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  // Publish Daily School Update
  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    const cleanChapter = postChapter.trim();
    const cleanTitle = postTitle.trim();
    const cleanContent = postContent.trim();

    if (!cleanChapter) {
      setPostError('Please enter the Chapter Name.');
      return;
    }
    if (!cleanTitle) {
      setPostError('Please enter a Topic Heading or Question.');
      return;
    }
    if (!cleanContent && !postPhotoUrl) {
      setPostError('Please type your class notes/answer or attach a notebook photo.');
      return;
    }

    setPostSaving(true);
    setPostError(null);
    const now = new Date().toISOString();
    const authorId = user?.uid || 'local_student';
    const authorName = (postAuthorName.trim() || user?.displayName?.split(' ')[0] || state.profile.displayName || 'Student').slice(0, 80);

    const newPost: StudyGroupPost = {
      id: `post_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      groupId: activeGroup.id,
      authorId,
      authorName,
      date: postDate || todayStr,
      subject: postSubject,
      chapter: cleanChapter.slice(0, 140),
      entryType: postEntryType,
      title: cleanTitle.slice(0, 180),
      content: (cleanContent || 'See attached notebook/blackboard photo.').slice(0, 15000),
      photoDataUrl: postPhotoUrl,
      isExamImportant: postImportant || postEntryType === 'Important for Exam',
      starCount: postImportant || postEntryType === 'Important for Exam' ? 1 : 0,
      createdAt: now,
      updatedAt: now,
    };

    try {
      // Save locally immediately for snappy UX & offline persistence
      setLocalStore((prev) => ({
        ...prev,
        postsByGroup: {
          ...prev.postsByGroup,
          [activeGroup.id]: [newPost, ...(prev.postsByGroup[activeGroup.id] || [])],
        },
      }));

      if (user && isActiveGroupInCloud) {
        await createCloudGroupPost(user.uid, newPost).catch(() => {});
      }

      logActivity('Study Group', newPost.subject, `Shared ${newPost.entryType}: ${newPost.chapter}`);

      // Reset composer and switch view to the posted date so the student sees it right away
      setPostChapter('');
      setPostTitle('');
      setPostContent('');
      setPostImportant(false);
      setPostPhotoUrl('');
      setPostPhotoKB(null);
      setComposerOpen(false);
      setArchiveTab('daily');
      setDateFilter(newPost.date);
    } finally {
      setPostSaving(false);
    }
  };

  // Toggle "Exam Imp ⭐" star/bookmark on a post
  const handleToggleImportant = async (post: StudyGroupPost) => {
    if (!activeGroup) return;
    const nextImportant = !post.isExamImportant;
    const nextStars = Math.max(0, post.starCount + (nextImportant ? 1 : -1));

    setLocalStore((prev) => ({
      ...prev,
      postsByGroup: {
        ...prev.postsByGroup,
        [activeGroup.id]: (prev.postsByGroup[activeGroup.id] || []).map((p) =>
          p.id === post.id
            ? { ...p, isExamImportant: nextImportant, starCount: nextStars, updatedAt: new Date().toISOString() }
            : p
        ),
      },
    }));

    if (user && isActiveGroupInCloud) {
      toggleCloudGroupPostImportant(activeGroup.id, post.id, nextImportant, nextStars).catch(() => {});
    }
  };

  // Delete own post
  const handleDeletePost = async (post: StudyGroupPost) => {
    if (!activeGroup) return;
    setLocalStore((prev) => ({
      ...prev,
      postsByGroup: {
        ...prev.postsByGroup,
        [activeGroup.id]: (prev.postsByGroup[activeGroup.id] || []).filter((p) => p.id !== post.id),
      },
    }));

    if (user && isActiveGroupInCloud) {
      deleteCloudGroupPost(activeGroup.id, post.id).catch(() => {});
    }
  };

  // Leave / remove group from switcher
  const handleLeaveGroup = async (group: StudyGroup) => {
    setLocalStore((prev) => {
      const remaining = prev.groups.filter((g) => g.id !== group.id);
      const nextPosts = { ...prev.postsByGroup };
      delete nextPosts[group.id];
      return {
        groups: remaining,
        postsByGroup: nextPosts,
        activeGroupId: remaining[0]?.id || null,
      };
    });
    setCloudGroups((prev) => prev.filter((g) => g.id !== group.id));
    if (user && cloudGroups.some((g) => g.id === group.id)) {
      leaveCloudStudyGroup(user.uid, group.id).catch(() => {});
    }
  };

  // AI Action 1: Summarize Missed Day (Free Tier Gemini Flash)
  const handleSummarizeDay = async (targetDate: string) => {
    if (!activeGroup) return;
    const targetPosts = targetDate
      ? activePosts.filter((p) => p.date === targetDate)
      : filteredPosts;

    if (targetPosts.length === 0) {
      setSummaryError(
        targetDate
          ? `No class updates were posted on ${formatReadableDate(targetDate, todayStr)} yet. Share an update first or pick another date.`
          : 'No class updates available to summarize yet.'
      );
      return;
    }

    setSummaryLoading(true);
    setSummaryError(null);
    setDaySummary(null);
    try {
      const res = await fetch('/api/study-group/summarize-day', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: targetDate ? formatReadableDate(targetDate, todayStr) : 'Recent Class Updates',
          groupName: activeGroup.name,
          posts: targetPosts.map((p) => ({
            subject: p.subject,
            chapter: p.chapter,
            entryType: p.entryType,
            title: p.title,
            content: p.content,
            authorName: p.authorName,
            isExamImportant: p.isExamImportant,
          })),
          studentClass: activeGroup.studentClass || state.profile.studentClass,
          board: state.profile.board,
          language: state.profile.answerLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not summarize missed day.');
      setDaySummary({
        date: targetDate || todayStr,
        markdown: data.summaryMarkdown || '',
      });
      logActivity('Study Group AI', 'Catch-Up Summary', `Summarized ${targetPosts.length} updates for ${targetDate || 'group'}`);
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : 'Could not summarize this day right now.');
    } finally {
      setSummaryLoading(false);
    }
  };

  // AI Action 2: Explain This Q&A (Free Tier Gemini Flash)
  const handleExplainPost = async (post: StudyGroupPost) => {
    setExplainingPostId(post.id);
    setExplainErrors((prev) => {
      const next = { ...prev };
      delete next[post.id];
      return next;
    });
    try {
      const res = await fetch('/api/study-group/explain-post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: post.subject,
          chapter: post.chapter,
          entryType: post.entryType,
          title: post.title,
          content: post.content,
          photoDataUrl: post.photoDataUrl,
          studentClass: activeGroup?.studentClass || state.profile.studentClass,
          board: state.profile.board,
          language: state.profile.answerLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not explain this post.');
      setExplanations((prev) => ({ ...prev, [post.id]: data.explanationMarkdown || '' }));
      logActivity('Study Group AI', post.subject, `Explained Q&A: ${post.title}`);
    } catch (err) {
      setExplainErrors((prev) => ({
        ...prev,
        [post.id]: err instanceof Error ? err.message : 'Could not explain this post right now.',
      }));
    } finally {
      setExplainingPostId(null);
    }
  };

  // AI Action 3: Make Practice Quiz from Group Notes (Free Tier Gemini Flash)
  const handleMakeQuizFromPosts = async (postsForQuiz: StudyGroupPost[], subjectLabel: string, chapterLabel: string) => {
    if (postsForQuiz.length === 0) return;
    setQuizModalOpen(true);
    setQuizLoading(true);
    setQuizError(null);
    setQuizQuestions([]);
    setQuizAnswers({});
    setQuizSubmitted(false);
    setQuizMeta({ title: `${chapterLabel} — Group Quiz`, subject: subjectLabel, chapter: chapterLabel });

    try {
      const res = await fetch('/api/study-group/make-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: subjectLabel,
          chapter: chapterLabel,
          count: Math.min(6, Math.max(3, postsForQuiz.length + 2)),
          posts: postsForQuiz.map((p) => ({
            subject: p.subject,
            chapter: p.chapter,
            title: p.title,
            content: p.content,
          })),
          studentClass: activeGroup?.studentClass || state.profile.studentClass,
          board: state.profile.board,
          language: state.profile.answerLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create quiz from group notes.');
      setQuizMeta({
        title: data.title || `${chapterLabel} — Practice Quiz`,
        subject: subjectLabel,
        chapter: chapterLabel,
      });
      setQuizQuestions(Array.isArray(data.questions) ? data.questions : []);
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Could not generate quiz right now.');
    } finally {
      setQuizLoading(false);
    }
  };

  const handleSubmitGroupQuiz = () => {
    if (quizQuestions.length === 0 || quizSubmitted) return;
    let correct = 0;
    const weakTopics: string[] = [];
    for (const q of quizQuestions) {
      const chosen = quizAnswers[q.id];
      if (chosen === q.correctAnswer) {
        correct++;
      } else if (q.topic && !weakTopics.includes(q.topic)) {
        weakTopics.push(q.topic);
      }
    }
    const pct = Math.round((correct / quizQuestions.length) * 100);
    setQuizSubmitted(true);
    recordQuizAttempt({
      subject: quizMeta?.subject || 'General',
      chapter: quizMeta?.chapter || 'Study Group Notes',
      difficulty: 'Medium',
      questionType: 'MCQs',
      score: correct,
      total: quizQuestions.length,
      percentage: pct,
      weakTopics,
    });
  };

  const renderPostCard = (post: StudyGroupPost) => {
    const canDelete = !user ? post.authorId === 'local_student' : post.authorId === user.uid || post.authorId === 'local_student';
    const explanation = explanations[post.id];
    const explainError = explainErrors[post.id];
    const isExplaining = explainingPostId === post.id;

    return (
      <article
        key={post.id}
        data-testid="study-group-post-card"
        className="rounded-[22px] bg-white p-4 sm:p-5 student-card-shadow border border-[#E6EEFF] space-y-3"
      >
        {/* Top Metadata Row */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${getEntryTypeBadgeStyle(post.entryType)}`}>
              {post.entryType}
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#F4F8FF] text-[#0C1A3E] border border-[#DCE7FF]">
              {post.subject}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              {formatReadableDate(post.date, todayStr)} · by <strong className="text-[#0C1A3E]">{post.authorName}</strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleToggleImportant(post)}
              aria-label={post.isExamImportant ? 'Remove Exam Important bookmark' : 'Mark Exam Important'}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-xl text-xs font-bold border transition-all ${
                post.isExamImportant
                  ? 'bg-amber-50 text-amber-700 border-amber-300 shadow-xs'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-amber-50/60 hover:text-amber-700'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${post.isExamImportant ? 'fill-amber-400 text-amber-500' : ''}`} />
              <span>Exam Imp</span>
              {post.starCount > 0 && <span className="tabular-nums">({post.starCount})</span>}
            </button>

            {canDelete && (
              <button
                type="button"
                onClick={() => handleDeletePost(post)}
                aria-label="Delete post"
                className="p-2 min-w-[34px] min-h-[34px] rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Chapter + Title + Body */}
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#1E62FF]">
            Chapter: {post.chapter}
          </p>
          <h3 className="text-base sm:text-[17px] font-extrabold text-[#0C1A3E] mt-0.5 leading-snug">
            {post.title}
          </h3>
          <p className="text-sm text-slate-700 mt-1.5 whitespace-pre-wrap leading-relaxed">
            {post.content}
          </p>
        </div>

        {/* Optional Compressed Notebook / Blackboard Photo */}
        {post.photoDataUrl && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setLightboxPhoto(post.photoDataUrl)}
              className="group relative block overflow-hidden rounded-2xl border border-[#DCE7FF] bg-slate-50 max-w-sm"
            >
              <img
                src={post.photoDataUrl}
                alt={`Notebook or board photo for ${post.title}`}
                className="w-full max-h-56 object-cover group-hover:scale-[1.02] transition-transform"
              />
              <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-black/65 text-white text-[11px] font-semibold backdrop-blur-xs">
                Tap to zoom
              </span>
            </button>
          </div>
        )}

        {/* Per-post Free-Tier AI Actions */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isExplaining}
            onClick={() => handleExplainPost(post)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-gradient-to-r from-[#EEF4FF] to-[#E3EEFF] hover:from-[#DCEBFF] hover:to-[#CFE2FF] text-[#1E62FF] text-xs font-extrabold border border-[#C8DDFF] transition-all disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isExplaining ? 'Explaining...' : 'Explain This Q&A'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleMakeQuizFromPosts([post], post.subject, post.chapter)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold border border-emerald-200 transition-colors"
          >
            <Brain className="w-3.5 h-3.5" />
            <span>Practice Quiz</span>
          </button>
        </div>

        {isExplaining && <SkeletonLoader label={`Explaining in ${state.profile.answerLanguage}...`} />}
        {explainError && <ErrorBanner message={explainError} onRetry={() => handleExplainPost(post)} />}

        {explanation && (
          <div className="rounded-2xl bg-[#F4F8FF] border border-[#CFE0FF] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1E62FF]">
                <Sparkles className="w-3.5 h-3.5" />
                AI Explanation ({state.profile.answerLanguage})
              </span>
              <button
                type="button"
                onClick={() =>
                  setExplanations((prev) => {
                    const next = { ...prev };
                    delete next[post.id];
                    return next;
                  })
                }
                className="text-xs font-bold text-slate-400 hover:text-slate-600"
              >
                Hide
              </button>
            </div>
            <div className="prose prose-sm max-w-none text-slate-800">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {formatAcademicMarkdown(explanation)}
              </ReactMarkdown>
            </div>
            <ResponseActionBar
              textToCopy={explanation}
              savePayload={{
                title: `Explained: ${post.title}`,
                subject: post.subject,
                chapter: post.chapter,
                sourceModule: 'Study Group',
                content: explanation,
              }}
              pdfPayload={{
                title: post.title,
                subtitle: `${post.subject} · ${post.chapter} (${state.profile.studentClass})`,
                bodyText: explanation,
              }}
            />
          </div>
        )}
      </article>
    );
  };

  return (
    <ModuleShell
      title="Study Group"
      subtitle="Daily school catch-up & year-round classmate study archive"
      onBack={onBack}
      onOpenQuickSwitcher={onOpenQuickSwitcher}
    >
      <div className="space-y-4">
        {/* Top Group Switcher & Create/Join Bar */}
        <section className="rounded-[24px] bg-white p-4 student-card-shadow border border-[#E6EEFF] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#2374FF] to-[#0044E5] text-white flex items-center justify-center shrink-0 shadow-sm">
                <Users className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-[#0C1A3E] truncate">
                  {activeGroup ? activeGroup.name : 'Your Class Study Groups'}
                </h2>
                <p className="text-xs text-slate-500">
                  {activeGroup
                    ? `${activeGroup.studentClass} · ${activePosts.length} saved ${activePosts.length === 1 ? 'update' : 'updates'}${
                        cloudMembers.length > 0 ? ` · ${cloudMembers.length} classmates` : ''
                      }`
                    : 'Create a group with friends or join using a 6-character code'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="open-create-group-btn"
                onClick={() => {
                  setNewGroupClass(state.profile.studentClass);
                  setGroupFormError(null);
                  setCreateModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-2xl bg-gradient-to-r from-[#2374FF] to-[#0044E5] text-white text-xs font-extrabold shadow-sm hover:opacity-95 active:scale-95 transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Create Group</span>
              </button>

              <button
                type="button"
                data-testid="open-join-group-btn"
                onClick={() => {
                  setJoinError(null);
                  setJoinModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-2xl bg-[#EEF4FF] hover:bg-[#DCEBFF] text-[#1E62FF] text-xs font-extrabold border border-[#CFE0FF] transition-colors"
              >
                <Hash className="w-3.5 h-3.5" />
                <span>Join Code</span>
              </button>
            </div>
          </div>

          {/* Multi-Group Switcher Strip */}
          {allGroups.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
              {allGroups.map((grp) => {
                const selected = grp.id === activeGroup?.id;
                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => setActiveGroupId(grp.id)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-bold whitespace-nowrap transition-all border ${
                      selected
                        ? 'bg-[#0C1A3E] text-white border-[#0C1A3E] shadow-xs'
                        : 'bg-[#F4F8FF] text-[#0C1A3E] border-[#DCE7FF] hover:bg-[#E7F0FF]'
                    }`}
                  >
                    <span>{grp.name}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                        selected ? 'bg-white/20 text-white' : 'bg-white text-[#1E62FF]'
                      }`}
                    >
                      {grp.studentClass}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Group Invite Code & Share Link Bar */}
          {activeGroup && (
            <div className="rounded-2xl bg-[#F4F8FF] border border-[#DCE7FF] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-600">Invite Code:</span>
                <span
                  data-testid="active-group-invite-code"
                  className="px-2.5 py-1 rounded-xl bg-white border border-[#CFE0FF] font-mono text-sm font-extrabold tracking-widest text-[#1E62FF]"
                >
                  {activeGroup.inviteCode}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyInviteCode}
                  className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-xl bg-white border border-[#DCE7FF] text-xs font-bold text-[#0C1A3E] hover:bg-[#EEF4FF]"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'Code Copied' : 'Copy Code'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShareInviteLink}
                  className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-xl bg-[#1E62FF] text-white text-xs font-bold hover:bg-[#0044E5]"
                >
                  {copiedShareLink ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                  <span>{copiedShareLink ? 'Link Copied!' : 'Share Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLeaveGroup(activeGroup)}
                  title="Leave group"
                  aria-label="Leave group"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-xl bg-white border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Optional Cloud Sync Nudge for Guest Mode (never blocks usage) */}
          {!user && (
            <div className="rounded-2xl bg-amber-50/80 border border-amber-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
              <span>
                <strong>Device Mode Active:</strong> Your groups work instantly offline on this device. Sign in with Google anytime to sync live with classmates!
              </span>
              <button
                type="button"
                onClick={signInWithGoogle}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sync with Google</span>
              </button>
            </div>
          )}
        </section>

        {/* Empty Onboarding State (No Groups Yet) */}
        {!activeGroup && !cloudLoading && (
          <section className="rounded-[26px] bg-gradient-to-br from-[#2374FF] via-[#1E62FF] to-[#0044E5] text-white p-6 sm:p-8 student-hero-shadow text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-3xl bg-white/15 border border-white/25 flex items-center justify-center">
              <Users className="w-8 h-8 text-white" />
            </div>
            <div className="max-w-lg mx-auto space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-extrabold">
                Never Miss School Notes Again!
              </h2>
              <p className="text-sm text-white/90 leading-relaxed">
                Create a free Study Group with your classmates to share daily classwork, Q&As, homework, and notebook photos — neatly organized by Date, Subject, and Chapter all year long.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setNewGroupClass(state.profile.studentClass);
                  setCreateModalOpen(true);
                }}
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] rounded-2xl bg-white text-[#1E62FF] text-sm font-extrabold shadow-md hover:bg-[#F4F8FF] active:scale-95 transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Create Your First Group</span>
              </button>
              <button
                type="button"
                onClick={() => setJoinModalOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] rounded-2xl bg-white/15 border border-white/30 text-white text-sm font-extrabold hover:bg-white/25 active:scale-95 transition-all"
              >
                <Hash className="w-4 h-4" />
                <span>Join with Invite Code</span>
              </button>
            </div>
          </section>
        )}

        {/* Active Group Workspace */}
        {activeGroup && (
          <>
            {/* Highlighted "Missed School Today?" Catch-Up Banner */}
            <section className="rounded-[24px] bg-gradient-to-br from-[#2374FF] via-[#1E62FF] to-[#0044E5] text-white p-4 sm:p-5 student-hero-shadow">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/18 text-[11px] font-bold text-[#FFE57F]">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Daily School Catch-Up</span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-extrabold leading-snug">
                    Missed School Today? View Today&apos;s Class Updates
                  </h2>
                  <p className="text-xs sm:text-sm text-white/90">
                    {todayPosts.length > 0
                      ? `${todayPosts.length} ${todayPosts.length === 1 ? 'update' : 'updates'} shared today. Catch up in 5 minutes with AI!`
                      : 'No updates posted for today yet. Be the first friend to share today\'s classwork or Q&A!'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="open-post-composer-btn"
                    onClick={() => {
                      setPostDate(todayStr);
                      setPostError(null);
                      setComposerOpen((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-2xl bg-white text-[#1E62FF] text-xs font-extrabold shadow-sm hover:bg-[#F4F8FF] active:scale-95 transition-all"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{composerOpen ? 'Close Form' : 'Share Update'}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="summarize-missed-day-btn"
                    disabled={summaryLoading}
                    onClick={() => handleSummarizeDay(archiveTab === 'daily' && dateFilter ? dateFilter : todayStr)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-2xl bg-[#FFE57F] text-[#0C1A3E] text-xs font-extrabold shadow-sm hover:bg-[#FFD94A] active:scale-95 transition-all disabled:opacity-70"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{summaryLoading ? 'Summarizing...' : 'Summarize Missed Day'}</span>
                  </button>
                </div>
              </div>
            </section>

            {/* AI 5-Minute Missed Day Summary Card */}
            {summaryLoading && <SkeletonLoader label="Combining today's class updates into a 5-minute catch-up summary..." />}
            {summaryError && (
              <ErrorBanner
                message={summaryError}
                onRetry={() => handleSummarizeDay(archiveTab === 'daily' && dateFilter ? dateFilter : todayStr)}
              />
            )}
            {daySummary && (
              <section
                data-testid="missed-day-summary-card"
                className="rounded-[24px] bg-white p-5 student-card-shadow border-2 border-[#BFD6FF] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-[#EEF4FF] text-[#1E62FF] flex items-center justify-center">
                      <Sparkles className="w-4 h-4" />
                    </span>
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-[#0C1A3E]">
                        5-Minute Missed Day Summary ({formatReadableDate(daySummary.date, todayStr)})
                      </h3>
                      <p className="text-xs text-slate-500">Generated by Student AI in {state.profile.answerLanguage}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDaySummary(null)}
                    aria-label="Close summary"
                    className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="prose prose-sm max-w-none text-slate-800">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {formatAcademicMarkdown(daySummary.markdown)}
                  </ReactMarkdown>
                </div>

                <ResponseActionBar
                  textToCopy={daySummary.markdown}
                  savePayload={{
                    title: `Missed Day Catch-Up (${formatReadableDate(daySummary.date, todayStr)})`,
                    subject: 'Study Group',
                    chapter: activeGroup.name,
                    sourceModule: 'Study Group',
                    content: daySummary.markdown,
                  }}
                  pdfPayload={{
                    title: `Missed Day Summary — ${activeGroup.name}`,
                    subtitle: `${formatReadableDate(daySummary.date, todayStr)} · ${activeGroup.studentClass}`,
                    bodyText: daySummary.markdown,
                  }}
                />
              </section>
            )}

            {/* Post Daily School Update Composer */}
            {composerOpen && (
              <form
                onSubmit={handleCreatePost}
                data-testid="study-group-post-form"
                className="rounded-[24px] bg-white p-4 sm:p-5 student-card-shadow border-2 border-[#CFE0FF] space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-[#0C1A3E]">
                    Post What Was Taught in School
                  </h3>
                  <button
                    type="button"
                    onClick={() => setComposerOpen(false)}
                    className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Date</label>
                    <input
                      type="date"
                      value={postDate}
                      onChange={(e) => setPostDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FF] border border-[#DCE7FF] text-sm font-semibold text-[#0C1A3E] focus:outline-none focus:ring-2 focus:ring-[#1E62FF]/30"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Subject</label>
                    <select
                      value={postSubject}
                      onChange={(e) => setPostSubject(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FF] border border-[#DCE7FF] text-sm font-semibold text-[#0C1A3E] focus:outline-none focus:ring-2 focus:ring-[#1E62FF]/30"
                    >
                      {SUBJECT_LIST.map((subj) => (
                        <option key={subj} value={subj}>
                          {subj}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Your Name</label>
                    <input
                      type="text"
                      value={postAuthorName}
                      onChange={(e) => setPostAuthorName(e.target.value)}
                      placeholder="e.g., Aarav"
                      maxLength={80}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FF] border border-[#DCE7FF] text-sm font-semibold text-[#0C1A3E] focus:outline-none focus:ring-2 focus:ring-[#1E62FF]/30"
                    />
                  </div>
                </div>

                {/* Entry Type Tags */}
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">Entry Type Tag</label>
                  <div className="flex flex-wrap gap-1.5">
                    {STUDY_GROUP_ENTRY_TYPES.map((tag) => {
                      const active = postEntryType === tag;
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setPostEntryType(tag)}
                          className={`px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold border transition-all ${
                            active
                              ? 'bg-[#1E62FF] text-white border-[#1E62FF] shadow-xs'
                              : 'bg-white text-slate-600 border-[#DCE7FF] hover:bg-[#F4F8FF]'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Chapter Name *</label>
                    <input
                      type="text"
                      value={postChapter}
                      onChange={(e) => setPostChapter(e.target.value)}
                      placeholder="e.g., Crop Production & Management"
                      maxLength={140}
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FF] border border-[#DCE7FF] text-sm text-[#0C1A3E] focus:outline-none focus:ring-2 focus:ring-[#1E62FF]/30"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Question / Topic Heading *</label>
                    <input
                      type="text"
                      value={postTitle}
                      onChange={(e) => setPostTitle(e.target.value)}
                      placeholder="e.g., Difference between Kharif and Rabi crops"
                      maxLength={180}
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FF] border border-[#DCE7FF] text-sm text-[#0C1A3E] focus:outline-none focus:ring-2 focus:ring-[#1E62FF]/30"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Class Notes / Question-Answer / Homework Details *
                  </label>
                  <textarea
                    rows={4}
                    value={postContent}
                    onChange={(e) => setPostContent(e.target.value)}
                    placeholder="Write the teacher's explanation, Q&A answer, or homework pages clearly so friends who missed school can copy and learn easily..."
                    maxLength={15000}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FF] border border-[#DCE7FF] text-sm text-[#0C1A3E] focus:outline-none focus:ring-2 focus:ring-[#1E62FF]/30"
                  />
                </div>

                {/* Optional Compressed Photo Upload (< 150 KB, Canvas JPEG q=0.6 max 800px) */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F4F8FF] border border-dashed border-[#BFD4FF] p-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-white text-[#1E62FF] flex items-center justify-center shrink-0">
                      <Camera className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#0C1A3E]">
                        Notebook or Blackboard Photo (Optional)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Auto-compressed under 150 KB for fast, 100% free storage
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoSelected}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={photoCompressing}
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-white border border-[#CFE0FF] text-xs font-bold text-[#1E62FF] hover:bg-[#EEF4FF]"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>{photoCompressing ? 'Compressing...' : postPhotoUrl ? 'Replace Photo' : 'Attach Photo'}</span>
                    </button>
                  </div>
                </div>

                {postPhotoUrl && (
                  <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
                    <img
                      src={postPhotoUrl}
                      alt="Compressed notebook preview"
                      className="w-16 h-16 rounded-xl object-cover border border-emerald-200"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-extrabold text-emerald-800">
                        Photo compressed cleanly ({postPhotoKB ?? '<150'} KB)
                      </p>
                      <p className="text-[11px] text-emerald-700">Ready to save in Study Bank</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPostPhotoUrl('');
                        setPostPhotoKB(null);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-white text-rose-600 text-xs font-bold border border-rose-200"
                    >
                      Remove
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0C1A3E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={postImportant}
                      onChange={(e) => setPostImportant(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#1E62FF]"
                    />
                    <span>Mark as Important for Exam ⭐</span>
                  </label>

                  <button
                    type="submit"
                    disabled={postSaving || photoCompressing}
                    data-testid="publish-group-post-btn"
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-2xl bg-gradient-to-r from-[#2374FF] to-[#0044E5] text-white text-xs sm:text-sm font-extrabold shadow-sm hover:opacity-95 disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" />
                    <span>{postSaving ? 'Posting...' : 'Post to Study Bank'}</span>
                  </button>
                </div>

                {postError && <ErrorBanner message={postError} />}
              </form>
            )}

            {/* Year-Round Study Bank Filter Bar & Tabs */}
            <section className="rounded-[24px] bg-white p-4 student-card-shadow border border-[#E6EEFF] space-y-3">
              {/* 3 Archive View Tabs */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#F4F8FF] border border-[#E2ECFF]">
                <button
                  type="button"
                  data-testid="tab-daily"
                  onClick={() => setArchiveTab('daily')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-extrabold transition-all ${
                    archiveTab === 'daily'
                      ? 'bg-[#1E62FF] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#0C1A3E]'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Today / By Date</span>
                </button>

                <button
                  type="button"
                  data-testid="tab-subject"
                  onClick={() => setArchiveTab('subject')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-extrabold transition-all ${
                    archiveTab === 'subject'
                      ? 'bg-[#1E62FF] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#0C1A3E]'
                  }`}
                >
                  <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">By Subject &amp; Chapter</span>
                </button>

                <button
                  type="button"
                  data-testid="tab-exam"
                  onClick={() => setArchiveTab('exam')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-extrabold transition-all ${
                    archiveTab === 'exam'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#0C1A3E]'
                  }`}
                >
                  <Star className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Exam Imp ⭐ ({examImportantCount})</span>
                </button>
              </div>

              {/* Fast Full-Year Search + Date/Subject Controls */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search any topic, question, chapter, or friend's name..."
                    aria-label="Search full year study bank"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F4F8FF] border border-[#DCE7FF] text-sm text-[#0C1A3E] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E62FF]/30"
                  />
                </div>

                {archiveTab === 'daily' && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      aria-label="Filter by school date"
                      className="px-3 py-2.5 rounded-xl bg-[#F4F8FF] border border-[#DCE7FF] text-xs font-bold text-[#0C1A3E]"
                    />
                    <button
                      type="button"
                      onClick={() => setDateFilter(dateFilter ? '' : todayStr)}
                      className={`px-3 py-2.5 rounded-xl text-xs font-bold border whitespace-nowrap ${
                        dateFilter === ''
                          ? 'bg-[#0C1A3E] text-white border-[#0C1A3E]'
                          : 'bg-white text-slate-600 border-[#DCE7FF] hover:bg-[#F4F8FF]'
                      }`}
                    >
                      {dateFilter === '' ? 'Showing All Dates' : 'All Dates'}
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <Filter className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />
                  <select
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                    aria-label="Filter by subject"
                    className="w-full sm:w-auto px-3 py-2.5 rounded-xl bg-[#F4F8FF] border border-[#DCE7FF] text-xs font-bold text-[#0C1A3E]"
                  >
                    <option value="All">All Subjects</option>
                    {SUBJECT_LIST.map((subj) => (
                      <option key={subj} value={subj}>
                        {subj}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Quick Date Chips + Make Quiz From Filtered Notes */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                {archiveTab === 'daily' && availableDates.length > 0 ? (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    <button
                      type="button"
                      onClick={() => setDateFilter(todayStr)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${
                        dateFilter === todayStr
                          ? 'bg-[#EEF4FF] text-[#1E62FF] border-[#BFD4FF]'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      Today
                    </button>
                    {availableDates
                      .filter((d) => d !== todayStr)
                      .slice(0, 6)
                      .map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setDateFilter(d)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${
                            dateFilter === d
                              ? 'bg-[#EEF4FF] text-[#1E62FF] border-[#BFD4FF]'
                              : 'bg-white text-slate-600 border-slate-200'
                          }`}
                        >
                          {formatReadableDate(d, todayStr)}
                        </button>
                      ))}
                  </div>
                ) : (
                  <span className="text-xs font-semibold text-slate-500">
                    {filteredPosts.length} {filteredPosts.length === 1 ? 'entry' : 'entries'} found
                  </span>
                )}

                {filteredPosts.length > 0 && (
                  <button
                    type="button"
                    data-testid="make-quiz-from-notes-btn"
                    onClick={() =>
                      handleMakeQuizFromPosts(
                        filteredPosts,
                        subjectFilter !== 'All' ? subjectFilter : filteredPosts[0].subject,
                        archiveTab === 'daily' && dateFilter
                          ? `Class Updates (${formatReadableDate(dateFilter, todayStr)})`
                          : filteredPosts[0].chapter
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[34px] rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-extrabold border border-emerald-200 shrink-0"
                  >
                    <Brain className="w-3.5 h-3.5" />
                    <span>Make Quiz from Group Notes</span>
                  </button>
                )}
              </div>
            </section>

            {/* Archive Content Area */}
            {filteredPosts.length === 0 ? (
              <div className="rounded-[24px] bg-white p-8 student-card-shadow border border-[#E6EEFF] text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-[#EEF4FF] text-[#1E62FF] flex items-center justify-center">
                  <BookOpen className="w-6 h-6" />
                </div>
                <h3 className="text-base font-extrabold text-[#0C1A3E]">
                  {archiveTab === 'exam'
                    ? 'No Exam Important items starred yet'
                    : archiveTab === 'daily' && dateFilter
                    ? `No school updates posted for ${formatReadableDate(dateFilter, todayStr)}`
                    : 'No matching posts in this Study Bank yet'}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                  {archiveTab === 'daily' && dateFilter && activePosts.length > 0
                    ? 'Try switching to "All Dates" or share today\'s classwork and Q&As for your friends.'
                    : 'Tap "Share Update" above to post today\'s classwork, Q&A, homework, or a notebook photo.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setComposerOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#1E62FF] text-white text-xs font-extrabold"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Share Class Update</span>
                  </button>
                  {archiveTab === 'daily' && dateFilter && activePosts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setDateFilter('')}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#EEF4FF] text-[#1E62FF] text-xs font-extrabold"
                    >
                      <span>View All Dates ({activePosts.length})</span>
                    </button>
                  )}
                </div>
              </div>
            ) : archiveTab === 'subject' ? (
              /* Subject -> Chapter Full-Year Study Bank */
              <div className="space-y-3.5" data-testid="subject-chapter-archive">
                {subjectBuckets.map((bucket) => {
                  const isExpanded = expandedSubjects[bucket.subject] !== false;
                  return (
                    <div
                      key={bucket.subject}
                      className="rounded-[24px] bg-white student-card-shadow border border-[#E6EEFF] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSubjects((prev) => ({
                            ...prev,
                            [bucket.subject]: !isExpanded,
                          }))
                        }
                        className="w-full px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#F4F8FF] to-white flex items-center justify-between gap-3 text-left"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="w-9 h-9 rounded-xl bg-[#DCEBFF] text-[#1E62FF] flex items-center justify-center font-extrabold text-sm">
                            {bucket.subject.slice(0, 2).toUpperCase()}
                          </span>
                          <div>
                            <h3 className="text-sm sm:text-base font-extrabold text-[#0C1A3E]">
                              {bucket.subject}
                            </h3>
                            <p className="text-xs text-slate-500">
                              {bucket.chapters.length} {bucket.chapters.length === 1 ? 'Chapter' : 'Chapters'} ·{' '}
                              {bucket.totalPosts} {bucket.totalPosts === 1 ? 'Note/Q&A' : 'Notes & Q&As'}
                            </p>
                          </div>
                        </div>
                        {isExpanded ? (
                          <ChevronDown className="w-5 h-5 text-slate-400" />
                        ) : (
                          <ChevronRight className="w-5 h-5 text-slate-400" />
                        )}
                      </button>

                      {isExpanded && (
                        <div className="p-4 space-y-4 border-t border-[#E8F0FF]">
                          {bucket.chapters.map((chap) => (
                            <div key={chap.chapter} className="space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                                <div className="flex items-center gap-2">
                                  <BookOpen className="w-4 h-4 text-[#1E62FF]" />
                                  <h4 className="text-sm font-extrabold text-[#0C1A3E]">{chap.chapter}</h4>
                                  <span className="px-2 py-0.5 rounded-full bg-[#EEF4FF] text-[#1E62FF] text-[11px] font-bold">
                                    {chap.posts.length}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleMakeQuizFromPosts(chap.posts, bucket.subject, chap.chapter)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold border border-emerald-200"
                                >
                                  <Brain className="w-3.5 h-3.5" />
                                  <span>Quiz This Chapter</span>
                                </button>
                              </div>
                              <div className="space-y-3">{chap.posts.map(renderPostCard)}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Chronological Daily Log OR Exam Important Feed */
              <div className="space-y-3">{filteredPosts.map(renderPostCard)}</div>
            )}
          </>
        )}
      </div>

      {/* Create Group Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#0C1A3E]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateGroup}
            data-testid="create-group-modal"
            className="w-full max-w-md rounded-[26px] bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#0C1A3E]">Create Study Group</h2>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Group Name *</label>
                <input
                  type="text"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="e.g., Class 8 - School Friends"
                  maxLength={80}
                  autoFocus
                  required
                  className="w-full px-4 py-3 rounded-2xl bg-[#F4F8FF] border border-[#DCE7FF] text-sm font-semibold text-[#0C1A3E] focus:outline-none focus:ring-2 focus:ring-[#1E62FF]/30"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Select Class (1–12)</label>
                <select
                  value={newGroupClass}
                  onChange={(e) => setNewGroupClass(e.target.value as StudentClass)}
                  className="w-full px-4 py-3 rounded-2xl bg-[#F4F8FF] border border-[#DCE7FF] text-sm font-semibold text-[#0C1A3E]"
                >
                  {ALL_CLASSES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <p className="text-xs text-slate-500">
              A 6-character Group Invite Code &amp; Share Link will be generated automatically so classmates can join in seconds.
            </p>

            {groupFormError && <ErrorBanner message={groupFormError} />}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="px-4 py-2.5 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={groupBusy}
                data-testid="submit-create-group-btn"
                className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#2374FF] to-[#0044E5] text-white text-xs font-extrabold shadow-sm disabled:opacity-60"
              >
                {groupBusy ? 'Creating...' : 'Create Group'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Join Group Modal */}
      {joinModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#0C1A3E]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleJoinGroup}
            data-testid="join-group-modal"
            className="w-full max-w-md rounded-[26px] bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#0C1A3E]">Join Study Group</h2>
              <button
                type="button"
                onClick={() => setJoinModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Enter 6-Character Invite Code
              </label>
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(normalizeInviteCode(e.target.value))}
                placeholder="e.g., AB7K9P"
                maxLength={6}
                autoFocus
                className="w-full px-4 py-3.5 rounded-2xl bg-[#F4F8FF] border border-[#DCE7FF] text-center font-mono text-xl font-extrabold tracking-[0.25em] text-[#1E62FF] uppercase focus:outline-none focus:ring-2 focus:ring-[#1E62FF]/30"
              />
            </div>

            {joinError && <ErrorBanner message={joinError} />}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setJoinModalOpen(false)}
                className="px-4 py-2.5 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={groupBusy}
                className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#2374FF] to-[#0044E5] text-white text-xs font-extrabold shadow-sm disabled:opacity-60"
              >
                {groupBusy ? 'Joining...' : 'Join Group'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Interactive Practice Quiz Modal (Generated from Group Notes) */}
      {quizModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#0C1A3E]/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-[26px] bg-white p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2 sticky top-0 bg-white pb-2 border-b border-slate-100">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[#0C1A3E]">
                  {quizMeta?.title || 'Group Notes Practice Quiz'}
                </h2>
                <p className="text-xs text-slate-500">
                  Built from your Study Group notes · Saves score to Progress Tracker
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuizModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {quizLoading && <SkeletonLoader label="Creating practice questions from your group notes..." />}
            {quizError && <ErrorBanner message={quizError} />}

            {!quizLoading && quizQuestions.length > 0 && (
              <div className="space-y-4">
                {quizSubmitted && (
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-emerald-700">Practice Quiz Score</p>
                      <p className="text-xl font-extrabold text-emerald-900">
                        {quizQuestions.filter((q) => quizAnswers[q.id] === q.correctAnswer).length} / {quizQuestions.length} Correct
                      </p>
                    </div>
                    <span className="px-3.5 py-1.5 rounded-full bg-emerald-600 text-white text-sm font-extrabold">
                      {Math.round(
                        (quizQuestions.filter((q) => quizAnswers[q.id] === q.correctAnswer).length / quizQuestions.length) * 100
                      )}
                      %
                    </span>
                  </div>
                )}

                {quizQuestions.map((q, idx) => {
                  const chosen = quizAnswers[q.id];
                  const isCorrect = chosen === q.correctAnswer;
                  return (
                    <div key={q.id} className="rounded-2xl bg-[#F8FAFF] border border-[#E2ECFF] p-4 space-y-2.5">
                      <p className="text-sm font-extrabold text-[#0C1A3E]">
                        Q{idx + 1}. {q.question}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt) => {
                          const picked = chosen === opt;
                          let style = 'bg-white border-[#DCE7FF] text-[#0C1A3E] hover:bg-[#EEF4FF]';
                          if (quizSubmitted) {
                            if (opt === q.correctAnswer) {
                              style = 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold';
                            } else if (picked) {
                              style = 'bg-rose-50 border-rose-400 text-rose-800';
                            }
                          } else if (picked) {
                            style = 'bg-[#1E62FF] border-[#1E62FF] text-white font-bold';
                          }
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={quizSubmitted}
                              onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                              className={`text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-all ${style}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>

                      {quizSubmitted && (
                        <div
                          className={`rounded-xl p-3 text-xs flex items-start gap-2 ${
                            isCorrect ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'
                          }`}
                        >
                          {isCorrect ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <p className="font-bold">
                              {isCorrect ? 'Correct!' : `Correct Answer: ${q.correctAnswer}`}
                            </p>
                            <p className="mt-0.5">{q.explanation}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                <div className="flex items-center justify-end gap-2 pt-2">
                  {!quizSubmitted ? (
                    <button
                      type="button"
                      onClick={handleSubmitGroupQuiz}
                      disabled={Object.keys(quizAnswers).length === 0}
                      className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#2374FF] to-[#0044E5] text-white text-sm font-extrabold shadow-sm disabled:opacity-50"
                    >
                      Submit &amp; Check Score
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setQuizModalOpen(false)}
                      className="px-5 py-2.5 rounded-2xl bg-[#0C1A3E] text-white text-sm font-extrabold"
                    >
                      Done
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Photo Lightbox Modal */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="relative max-w-3xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              aria-label="Close photo preview"
              className="absolute -top-11 right-0 p-2 rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxPhoto}
              alt="Full notebook or board photo"
              className="w-full max-h-[82vh] object-contain rounded-2xl bg-white shadow-2xl"
            />
          </div>
        </div>
      )}
    </ModuleShell>
  );
};
