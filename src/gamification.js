import React from 'react';
import { View, Modal } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather as F } from '@expo/vector-icons';
import { C, shadow, T, Btn, Card } from './ui';

export const GAMIFICATION_KEY = '@al_darb_gamification_v1';

export const XP_REWARDS = {
  CAMP_COMPLETE: 50,
  LECTURE_COMPLETE: 20,
  EXAM_PASS: 30,
  EXAM_FULL_SCORE: 50,
  DAILY_STUDY: 15,
  DAILY_GOAL: 25,
};

export const LEVELS = [
  { level: 1, name: 'مبتدئ', minXp: 0, icon: 'sunrise' },
  { level: 2, name: 'متعلم', minXp: 100, icon: 'book-open' },
  { level: 3, name: 'مجتهد', minXp: 250, icon: 'zap' },
  { level: 4, name: 'متقدم', minXp: 450, icon: 'trending-up' },
  { level: 5, name: 'محترف', minXp: 700, icon: 'award' },
  { level: 6, name: 'خبير', minXp: 1000, icon: 'cpu' },
  { level: 7, name: 'بارع', minXp: 1400, icon: 'target' },
  { level: 8, name: 'متفوق', minXp: 1900, icon: 'shield' },
  { level: 9, name: 'قائد', minXp: 2500, icon: 'compass' },
  { level: 10, name: 'أسطورة', minXp: 3200, icon: 'crown' },
];

export const BADGES = [
  { id: 'first_camp', title: 'شارة البداية', desc: 'إكمال أول معسكر دراسي', icon: 'flag', color: '#5E60CE' },
  { id: 'ten_camps', title: 'شارة المثابر', desc: 'إكمال 10 معسكرات دراسية', icon: 'flame', color: '#E04F5F' },
  { id: 'fifty_lectures', title: 'شارة العالم', desc: 'إكمال 50 محاضرة', icon: 'book', color: '#2E8A5C' },
  { id: 'five_full_exams', title: 'شارة المتفوق', desc: 'الحصول على الدرجة الكاملة في 5 امتحانات', icon: 'star', color: '#D9822B' },
  { id: 'streak_7', title: 'شارة الالتزام', desc: 'الدراسة 7 أيام متتالية', icon: 'calendar', color: '#7E57C2' },
  { id: 'level_10', title: 'شارة الأسطورة', desc: 'الوصول إلى المستوى العاشر', icon: 'award', color: '#E6A100' },
];

export const getLevelInfo = (xp = 0) => {
  const safeXp = Math.max(0, Number(xp) || 0);
  let current = LEVELS[0];
  let next = LEVELS[1] || null;

  for (let i = 0; i < LEVELS.length; i++) {
    if (safeXp >= LEVELS[i].minXp) {
      current = LEVELS[i];
      next = LEVELS[i + 1] || null;
    }
  }

  if (!next) {
    return { current, next: null, progress: 1, xpToNext: 0 };
  }

  const span = Math.max(1, next.minXp - current.minXp);
  const progress = Math.min(1, Math.max(0, (safeXp - current.minXp) / span));
  const xpToNext = Math.max(0, next.minXp - safeXp);

  return { current, next, progress, xpToNext };
};

export const getLocalDateKey = (d = new Date()) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const getYesterdayKey = (d = new Date()) => {
  const prev = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
  return getLocalDateKey(prev);
};

export const createDefaultGamification = () => ({
  xp: 0,
  streak: 0,
  bestStreak: 0,
  lastActiveDate: null,
  completedCamps: 0,
  completedLectures: 0,
  completedExams: 0,
  fullScoreExams: 0,
  focusSec: 0,
  unlockedBadges: [],
  claimedSourceIds: [],
  xpHistory: [],
  recentAchievements: [],
});

export async function loadGamificationState(userId) {
  const fallback = createDefaultGamification();
  if (!userId) return fallback;
  try {
    const raw = await AsyncStorage.getItem(`${GAMIFICATION_KEY}_${userId}`);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export async function awardActivityPoints({
  userId,
  sourceId,
  activityType, // 'camp' | 'lecture' | 'exam'
  title,
  scorePct = 0,
  durationSec = 0,
}) {
  const state = await loadGamificationState(userId);
  if (!userId || !sourceId) {
    return { state, celebration: null, duplicate: false };
  }

  // منع تكرار النقاط لنفس النشاط
  if (Array.isArray(state.claimedSourceIds) && state.claimedSourceIds.includes(sourceId)) {
    return { state, celebration: null, duplicate: true };
  }

  const prevLevelInfo = getLevelInfo(state.xp);
  const todayKey = getLocalDateKey();
  const yesterdayKey = getYesterdayKey();

  let nextStreak = state.streak || 0;
  let dailyBonusXp = 0;

  if (state.lastActiveDate === todayKey) {
    nextStreak = Math.max(1, nextStreak);
  } else if (state.lastActiveDate === yesterdayKey) {
    nextStreak = nextStreak + 1;
    dailyBonusXp = XP_REWARDS.DAILY_STUDY + (nextStreak >= 3 ? XP_REWARDS.DAILY_GOAL : 0);
  } else {
    nextStreak = 1;
    dailyBonusXp = XP_REWARDS.DAILY_STUDY;
  }

  const bestStreak = Math.max(state.bestStreak || 0, nextStreak);

  let baseXp = 0;
  let completedCamps = state.completedCamps || 0;
  let completedLectures = state.completedLectures || 0;
  let completedExams = state.completedExams || 0;
  let fullScoreExams = state.fullScoreExams || 0;

  if (activityType === 'camp') {
    baseXp = XP_REWARDS.CAMP_COMPLETE;
    completedCamps += 1;
  } else if (activityType === 'lecture') {
    baseXp = XP_REWARDS.LECTURE_COMPLETE;
    completedLectures += 1;
  } else if (activityType === 'exam') {
    baseXp = XP_REWARDS.EXAM_PASS + (Number(scorePct) >= 100 ? XP_REWARDS.EXAM_FULL_SCORE : 0);
    completedExams += 1;
    if (Number(scorePct) >= 100) fullScoreExams += 1;
  }

  const totalEarnedXp = baseXp + dailyBonusXp;
  const nextXp = (state.xp || 0) + totalEarnedXp;
  const nextFocusSec = (state.focusSec || 0) + Math.max(0, Number(durationSec) || 0);
  const nextLevelInfo = getLevelInfo(nextXp);

  const unlockedSet = new Set(state.unlockedBadges || []);
  const newlyUnlocked = [];

  const checkBadge = (badgeId, condition) => {
    if (condition && !unlockedSet.has(badgeId)) {
      unlockedSet.add(badgeId);
      const b = BADGES.find((x) => x.id === badgeId);
      if (b) newlyUnlocked.push(b);
    }
  };

  checkBadge('first_camp', completedCamps >= 1);
  checkBadge('ten_camps', completedCamps >= 10);
  checkBadge('fifty_lectures', completedLectures >= 50);
  checkBadge('five_full_exams', fullScoreExams >= 5);
  checkBadge('streak_7', nextStreak >= 7);
  checkBadge('level_10', nextLevelInfo.current.level >= 10);

  const nowIso = new Date().toLocaleString('ar-EG');
  const nextXpHistory = [
    {
      id: `xp_${Date.now()}`,
      sourceId,
      title: title || 'نشاط تعليمي',
      points: totalEarnedXp,
      date: nowIso,
    },
    ...(state.xpHistory || []),
  ].slice(0, 60);

  const newAchievementsLog = [
    ...newlyUnlocked.map((b) => ({
      id: `ach_${b.id}_${Date.now()}`,
      title: b.title,
      desc: b.desc,
      points: totalEarnedXp,
      date: nowIso,
    })),
    ...(state.recentAchievements || []),
  ].slice(0, 30);

  const updatedState = {
    ...state,
    xp: nextXp,
    streak: nextStreak,
    bestStreak,
    lastActiveDate: todayKey,
    completedCamps,
    completedLectures,
    completedExams,
    fullScoreExams,
    focusSec: nextFocusSec,
    unlockedBadges: Array.from(unlockedSet),
    claimedSourceIds: [...(state.claimedSourceIds || []), sourceId],
    xpHistory: nextXpHistory,
    recentAchievements: newAchievementsLog,
  };

  try {
    await AsyncStorage.setItem(`${GAMIFICATION_KEY}_${userId}`, JSON.stringify(updatedState));
  } catch {}

  let celebration = null;
  if (newlyUnlocked.length > 0) {
    const firstBadge = newlyUnlocked[0];
    celebration = {
      type: 'badge',
      title: firstBadge.title,
      icon: firstBadge.icon,
      points: totalEarnedXp,
      message: `مبارك! فتحت إنجازًا جديدًا: ${firstBadge.desc}`,
    };
  } else if (nextLevelInfo.current.level > prevLevelInfo.current.level) {
    celebration = {
      type: 'level',
      title: `المستوى ${nextLevelInfo.current.level}: ${nextLevelInfo.current.name}`,
      icon: nextLevelInfo.current.icon,
      points: totalEarnedXp,
      message: 'تقدّم رائع! استمر في هذا الالتزام للوصول إلى القمة.',
    };
  }

  return { state: updatedState, celebration, duplicate: false };
}

export function AchievementCelebrationModal({ celebration, onClose }) {
  if (!celebration) return null;
  return (
    <Modal visible={Boolean(celebration)} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(10,9,24,0.65)', justifyContent: 'center', padding: 22 }}>
        <Card style={{ padding: 24, borderRadius: 30, alignItems: 'center' }}>
          <View style={[{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.hi, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }, shadow]}>
            <F name={celebration.icon || 'award'} size={34} color={C.gold} />
          </View>
          <T s={21} w="900" c={C.p1} style={{ textAlign: 'center' }}>{celebration.title}</T>
          <T s={15} w="800" c={C.green} style={{ textAlign: 'center', marginTop: 6 }}>
            +{celebration.points} نقطة خبرة (XP)
          </T>
          <T s={14} c={C.mute} style={{ textAlign: 'center', marginTop: 8, marginBottom: 16 }}>
            {celebration.message}
          </T>
          <Btn title="متابعة التحفيز" icon="sparkles" onPress={onClose} />
        </Card>
      </View>
    </Modal>
  );
}