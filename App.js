import React, { useState, useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather as F } from '@expo/vector-icons';
import { useFonts, Cairo_500Medium, Cairo_700Bold, Cairo_800ExtraBold } from '@expo-google-fonts/cairo';
import { supabase } from './supabase';

import { C, shadow, T, Wave, Fade, OWNER_EMAIL, applyThemeMode, loadSavedThemeMode } from './src/ui';
import {
  createDefaultGamification,
  loadGamificationState,
  AchievementCelebrationModal,
} from './src/gamification';
import AuthScreen from './src/AuthScreen';
import HomeScreen from './src/HomeScreen';
import SubjectsScreens from './src/SubjectsScreens';
import { BooksScreen, AddBookScreen } from './src/BooksScreens';
import CampsScreen from './src/CampsScreen';
import { ExamsScreen, AddExamScreen } from './src/ExamsScreens';
import ForumScreen from './src/ForumScreen';
import { AccountScreen } from './src/ProfileScreens';
import { StaffScreen } from './src/AccountStaffScreens';

export default function App() {
  const [fontsOk] = useFonts({ Cairo_500Medium, Cairo_700Bold, Cairo_800ExtraBold });
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState('home');
  const [page, setPage] = useState(null);

  const [isDark, setIsDark] = useState(false);
  const [gamification, setGamification] = useState(createDefaultGamification());
  const [celebration, setCelebration] = useState(null);

  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [lectures, setLectures] = useState([]);

  const [selectedSubject, setSelectedSubject] = useState(null);
  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [pendingExamForLecture, setPendingExamForLecture] = useState(null);

  const [activeStage, setActiveStage] = useState('أول ثانوي');
  const [activeTrack, setActiveTrack] = useState('علمي');

  const [books, setBooks] = useState([]);
  const [exams, setExams] = useState([]);
  const [stats, setStats] = useState({ lec: [], camps: 0, focusSec: 0 });

  const loadAll = async (authUser) => {
    if (!authUser) {
      setUser(null);
      setGamification(createDefaultGamification());
      setBooting(false);
      return;
    }

    let { data: prof } = await supabase.from('profiles').select('*').eq('id', authUser.id).single();

    if (prof && prof.email?.toLowerCase() === OWNER_EMAIL && prof.role !== 'owner') {
      await supabase.from('profiles').update({ role: 'owner' }).eq('id', authUser.id);
      prof.role = 'owner';
    }

    if (prof) {
      const resolvedRole = prof.email?.toLowerCase() === OWNER_EMAIL ? 'owner' : prof.role;
      setUser({
        uid: prof.id,
        name: prof.name,
        id: prof.username,
        email: prof.email,
        stage: prof.stage,
        track: prof.track,
        avatar: prof.avatar_url,
        role: resolvedRole,
      });
      if (prof.stage) setActiveStage(prof.stage);
      if (prof.track) setActiveTrack(prof.track);
      const gState = await loadGamificationState(prof.id);
      setGamification(gState);
    }

    const [{ data: subRows }, { data: tchRows }, { data: lecRows }] = await Promise.all([
      supabase.from('subjects').select('*').order('created_at', { ascending: true }),
      supabase.from('teachers').select('*').order('created_at', { ascending: true }),
      supabase.from('lectures').select('*').order('created_at', { ascending: true }),
    ]);

    if (subRows) {
      setSubjects(
        subRows.map((s) => ({
          id: s.id,
          name: s.name,
          cover: s.cover_url,
          stage: s.stage,
          track: s.track,
        }))
      );
    }

    if (tchRows) {
      setTeachers(
        tchRows.map((t) => ({
          id: t.id,
          subjectId: t.subject_id,
          name: t.name,
          avatar: t.avatar_url,
          bio: t.bio,
        }))
      );
    }

    if (lecRows) {
      setLectures(
        lecRows.map((l) => ({
          id: l.id,
          subjectId: l.subject_id,
          teacherId: l.teacher_id,
          title: l.title,
          sourceType: l.source_type,
          videoUrl: l.video_url,
          handoutName: l.handout_name,
          examId: l.exam_id,
          stage: l.stage,
          track: l.track,
          dl: 0,
        }))
      );
    }

    setBooting(false);
  };

  useEffect(() => {
    loadSavedThemeMode().then(setIsDark);
    supabase.auth.getSession().then(({ data: { session } }) => loadAll(session?.user));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => loadAll(session?.user));
    return () => sub.subscription.unsubscribe();
  }, []);

  const handleToggleDark = async () => {
    const next = !isDark;
    await applyThemeMode(next);
    setIsDark(next);
  };

  const isStaff = Boolean(user && (user.role === 'owner' || user.role === 'admin'));

  const go = (p) => {
    const staffOnlyPages = ['addSubject', 'addTeacher', 'addLecture', 'addBook', 'addExam', 'staff'];
    if (staffOnlyPages.includes(p) && !isStaff) return;
    setPage(p);
  };

  const back = () => {
    if (page === 'teacherDetail') {
      setSelectedTeacher(null);
      setPage('subjectDetail');
    } else if (page === 'subjectDetail') {
      setSelectedSubject(null);
      setPage('lectures');
    } else if (page === 'addSubject') {
      setPage('lectures');
    } else if (page === 'addTeacher') {
      setPage('subjectDetail');
    } else if (page === 'addLecture') {
      setPage('teacherDetail');
    } else if (page === 'addExam' && pendingExamForLecture) {
      setPendingExamForLecture(null);
      setPage('addLecture');
    } else {
      setPage(null);
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setPage(null);
  };

  const ctx = {
    stats,
    setStats,
    gamification,
    setGamification,
    celebration,
    setCelebration,
    user,
    onUserUpdated: setUser,
    logout,
    subjects,
    setSubjects,
    teachers,
    setTeachers,
    lectures,
    setLectures,
    selectedSubject,
    setSelectedSubject,
    selectedTeacher,
    setSelectedTeacher,
    pendingExamForLecture,
    setPendingExamForLecture,
    activeStage,
    setActiveStage,
    activeTrack,
    setActiveTrack,
    books,
    setBooks,
    exams,
    setExams,
    isStaff,
    isDark,
    onToggleDark: handleToggleDark,
    setTab,
    go,
    back,
    page,
  };

  if (!fontsOk || booting) return null;
  if (!user) {
    return (
      <SafeAreaProvider>
        <AuthScreen />
      </SafeAreaProvider>
    );
  }

  let body;
  if (['lectures', 'addSubject', 'subjectDetail', 'addTeacher', 'teacherDetail', 'addLecture'].includes(page)) {
    body = <SubjectsScreens {...ctx} />;
  } else if (page === 'books') {
    body = <BooksScreen {...ctx} />;
  } else if (page === 'addBook' && isStaff) {
    body = <AddBookScreen {...ctx} />;
  } else if (page === 'camps') {
    body = <CampsScreen {...ctx} />;
  } else if (page === 'exams') {
    body = <ExamsScreen {...ctx} />;
  } else if (page === 'addExam' && isStaff) {
    body = <AddExamScreen {...ctx} />;
  } else if (page === 'staff' && isStaff) {
    body = <StaffScreen {...ctx} />;
  } else if (tab === 'home') {
    body = <HomeScreen {...ctx} />;
  } else if (tab === 'forum') {
    body = <ForumScreen {...ctx} />;
  } else {
    body = <AccountScreen {...ctx} />;
  }

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1 }}>
        <Fade key={`${page || tab}-${isDark ? 'dark' : 'light'}-${selectedSubject?.id || ''}-${selectedTeacher?.id || ''}-${activeStage}-${activeTrack}`}>
          {body}
        </Fade>
        <AchievementCelebrationModal celebration={celebration} onClose={() => setCelebration(null)} />
        {!page && (
          <View style={{ position: 'absolute', bottom: 24, left: 16, right: 16, alignItems: 'center' }}>
            <View
              style={[
                {
                  flexDirection: 'row-reverse',
                  backgroundColor: C.hi,
                  borderRadius: 30,
                  padding: 8,
                  width: '100%',
                  maxWidth: 448,
                },
                shadow,
              ]}
            >
              {[
                ['forum', 'المنتدى', 'message-square'],
                ['home', 'الرئيسية', 'home'],
                ['account', 'حسابي', 'user'],
              ].map(([k, l, ic]) => (
                <Wave key={k} onPress={() => setTab(k)} style={{ flex: 1 }}>
                  <LinearGradient
                    colors={tab === k ? [C.p1, C.p2] : ['transparent', 'transparent']}
                    style={{ alignItems: 'center', paddingVertical: 10, borderRadius: 24 }}
                  >
                    <F name={ic} size={22} color={tab === k ? '#fff' : C.p1} />
                    <T s={13} c={tab === k ? '#fff' : C.ink}>
                      {l}
                    </T>
                  </LinearGradient>
                </Wave>
              ))}
            </View>
          </View>
        )}
      </View>
    </SafeAreaProvider>
  );
}