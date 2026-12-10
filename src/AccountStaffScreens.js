import React, { useState, useEffect, useMemo } from 'react';
import { View, Alert, Modal, ScrollView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather as F } from '@expo/vector-icons';
import { supabase } from '../supabase';
import { C, OWNER_EMAIL, shadow, Screen, T, Wave, Btn, Card, Field, Chips, Head, Avatar, Empty } from './ui';

const STAFF_CONFIG_KEY = '@al_darb_staff_permissions_v1';
const ACTIVITY_LOG_KEY = '@al_darb_activity_logs_v1';
const STAGE_CONTENT_KEY = '@al_darb_stage_content_v1';

export const EDU_STAGES = [
  'أول ثانوي',
  'ثاني ثانوي',
  'ثالث ثانوي',
  'أول بكالوريا',
  'ثاني بكالوريا',
  'ثالث بكالوريا',
];

export const TRACKS = ['علمي', 'أدبي'];

const normalizeStageName = (s) => {
  if (!s) return 'أول ثانوي';
  const map = {
    'أولى ثانوي': 'أول ثانوي',
    'ثانية ثانوي': 'ثاني ثانوي',
    'ثالثة ثانوي': 'ثالث ثانوي',
    'أولى بكالوري': 'أول بكالوريا',
    'ثانية بكالوري': 'ثاني بكالوريا',
    'ثالثة بكالوري': 'ثالث بكالوريا',
  };
  return map[s] || (EDU_STAGES.includes(s) ? s : 'أول ثانوي');
};

export function AccountScreen({ user, logout, stats, isStaff, go }) {
  const [dark, setDark] = useState(false);
  const [notif, setNotif] = useState(true);
  const roleLabel = user.role === 'owner' ? 'المالك' : user.role === 'admin' ? 'مشرف' : 'طالب';

  const Row = ({ ic, l, onPress, v }) => (
    <Wave onPress={onPress} style={[{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12, padding: 16, borderRadius: 22, backgroundColor: C.hi, marginVertical: 5 }, shadow]}>
      <F name={ic} size={20} color={C.p1} />
      <T style={{ flex: 1 }} w="700">{l}</T>
      {v !== undefined ? <T c={C.mute}>{v ? 'مفعّل' : 'متوقف'}</T> : <F name="chevron-left" size={18} color={C.mute} />}
    </Wave>
  );

  return (
    <Screen>
      <View style={{ alignItems: 'center' }}>
        <Avatar uri={user.avatar} />
        <T s={26} w="800" style={{ marginTop: 10 }}>{user.name}</T>
        <T c={C.mute}>{user.id} · {roleLabel}</T>
        <T c={C.p1}>{user.stage} {user.track}</T>
      </View>
      <Card style={{ flexDirection: 'row-reverse', justifyContent: 'space-around' }}>
        {[[String(stats.lec.length), 'المحاضرات'], [String(stats.camps), 'المعسكرات']].map(([n, l]) => (
          <View key={l} style={{ alignItems: 'center' }}><T s={28} w="900">{n}</T><T c={C.mute}>{l}</T></View>
        ))}
      </Card>
      {isStaff && (
        <Row
          ic="settings"
          l={user.role === 'owner' ? 'لوحة تحكم المالك' : 'لوحة تحكم المشرف'}
          onPress={() => go('staff')}
        />
      )}
      <Row ic="bell" l="الإشعارات" v={notif} onPress={() => setNotif(!notif)} />
      <Row ic="moon" l="المظهر الداكن" v={dark} onPress={() => setDark(!dark)} />
      <Btn title="تسجيل الخروج" icon="log-out" kind="red" onPress={logout} />
      <T s={12} c={C.mute} style={{ textAlign: 'center' }}>الدرب · 1.0.0</T>
    </Screen>
  );
}

export function StaffScreen({
  back,
  user,
  isStaff,
  go,
  subjects = [],
  setSubjects,
  teachers = [],
  lectures = [],
  setLectures,
  books = [],
  setBooks,
  exams = [],
  setExams,
  activeStage,
  setActiveStage,
  activeTrack,
  setActiveTrack,
  onSelectSubjectForStage,
}) {
  if (!isStaff) return null;

  const isOwner = user?.role === 'owner' || user?.email?.toLowerCase() === OWNER_EMAIL;

  const initialStage = normalizeStageName(activeStage || user?.stage);
  const initialTrack = TRACKS.includes(activeTrack || user?.track) ? (activeTrack || user?.track) : 'علمي';

  const [currentStage, setCurrentStage] = useState(initialStage);
  const [currentTrack, setCurrentTrack] = useState(initialTrack);

  // نافذة تأكيد الانتقال للمرحلة في منتصف الشاشة
  const [confirmModalVisible, setConfirmModalVisible] = useState(false);
  const [pendingStage, setPendingStage] = useState(null);

  // لوحة إدارة المرحلة المفتوحة بعد التأكيد
  const [stagePanelOpen, setStagePanelOpen] = useState(false);
  const [stageTab, setStageTab] = useState('overview'); // 'overview' | 'materials' | 'stats'

  // قسم إدارة المشرفين (للمالك)
  const [staffProfiles, setStaffProfiles] = useState([]);
  const [staffPermissions, setStaffPermissions] = useState({}); // { [userId]: { stages: [], tracks: [] } }
  const [assignIdentifier, setAssignIdentifier] = useState('');
  const [assignStages, setAssignStages] = useState([initialStage]);
  const [assignTracks, setAssignTracks] = useState(['علمي', 'أدبي']);
  const [editingStaffId, setEditingStaffId] = useState(null);
  const [editStages, setEditStages] = useState([]);
  const [editTracks, setEditTracks] = useState([]);

  // محتوى إضافي مرتبط بالمرحلة والمسار لضمان عدم الخلط
  const [stageExtras, setStageExtras] = useState({ lectures: [], books: [], exams: [] });
  const [activityLogs, setActivityLogs] = useState([]);

  // تعديل سريع للمواد/الكتب/الامتحانات/المحاضرات
  const [editingItem, setEditingItem] = useState(null); // { kind, id, title }
  const [editTitleValue, setEditTitleValue] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [rawPerms, rawLogs, rawExtras, { data: profs }] = await Promise.all([
          AsyncStorage.getItem(STAFF_CONFIG_KEY),
          AsyncStorage.getItem(ACTIVITY_LOG_KEY),
          AsyncStorage.getItem(STAGE_CONTENT_KEY),
          supabase.from('profiles').select('id, name, username, email, role, stage, track'),
        ]);

        if (rawPerms) setStaffPermissions(JSON.parse(rawPerms));
        if (rawLogs) setActivityLogs(JSON.parse(rawLogs));
        if (rawExtras) setStageExtras(JSON.parse(rawExtras));
        if (Array.isArray(profs)) setStaffProfiles(profs);
      } catch {}
    })();
  }, []);

  const persistPermissions = async (nextPerms) => {
    setStaffPermissions(nextPerms);
    try {
      await AsyncStorage.setItem(STAFF_CONFIG_KEY, JSON.stringify(nextPerms));
    } catch {}
  };

  const persistExtras = async (nextExtras) => {
    setStageExtras(nextExtras);
    try {
      await AsyncStorage.setItem(STAGE_CONTENT_KEY, JSON.stringify(nextExtras));
    } catch {}
  };

  const logActivity = async ({ actionType, targetTitle, stageName, trackName }) => {
    const entry = {
      id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      actorName: user?.name || 'مسؤول',
      actorRole: isOwner ? 'المالك' : 'مشرف',
      actionType, // 'إضافة' | 'تعديل' | 'حذف' | 'ترقية' | 'إزالة صلاحية'
      targetTitle,
      stage: normalizeStageName(stageName || currentStage),
      track: TRACKS.includes(trackName) ? trackName : currentTrack,
      timestamp: new Date().toLocaleString('ar-EG'),
    };
    setActivityLogs((prev) => {
      const next = [entry, ...prev].slice(0, 100);
      AsyncStorage.setItem(ACTIVITY_LOG_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  // المراحل المسموح للمستخدم الحالي بإدارتها
  const allowedStages = useMemo(() => {
    if (isOwner) return EDU_STAGES;
    const myPerms = staffPermissions?.[user?.uid];
    if (Array.isArray(myPerms?.stages) && myPerms.stages.length > 0) {
      return EDU_STAGES.filter((st) => myPerms.stages.includes(st));
    }
    const fallback = normalizeStageName(user?.stage);
    return [fallback];
  }, [isOwner, staffPermissions, user]);

  const allowedTracks = useMemo(() => {
    if (isOwner) return TRACKS;
    const myPerms = staffPermissions?.[user?.uid];
    if (Array.isArray(myPerms?.tracks) && myPerms.tracks.length > 0) {
      return TRACKS.filter((tr) => myPerms.tracks.includes(tr));
    }
    return TRACKS.includes(user?.track) ? [user.track] : TRACKS;
  }, [isOwner, staffPermissions, user]);

  useEffect(() => {
    if (!allowedStages.includes(currentStage) && allowedStages.length > 0) {
      setCurrentStage(allowedStages[0]);
      setActiveStage && setActiveStage(allowedStages[0]);
    }
    if (!allowedTracks.includes(currentTrack) && allowedTracks.length > 0) {
      setCurrentTrack(allowedTracks[0]);
      setActiveTrack && setActiveTrack(allowedTracks[0]);
    }
  }, [allowedStages, allowedTracks]);

  const canAccessStage = (stageName) => {
    const norm = normalizeStageName(stageName);
    if (isOwner) return true;
    return allowedStages.includes(norm);
  };

  const canAccessTrack = (trackName) => {
    if (!trackName || isOwner) return true;
    return allowedTracks.includes(trackName);
  };

  // آلية تبديل المراحل التعليمية
  const handleStagePress = (targetStage) => {
    if (!canAccessStage(targetStage)) {
      return Alert.alert('غير مصرح', 'لا تملك صلاحية إدارة هذه المرحلة التعليمية');
    }
    if (targetStage === currentStage) {
      return;
    }
    setPendingStage(targetStage);
    setConfirmModalVisible(true);
  };

  const confirmStageSwitch = () => {
    if (!pendingStage || !canAccessStage(pendingStage)) {
      setConfirmModalVisible(false);
      setPendingStage(null);
      return;
    }
    setCurrentStage(pendingStage);
    setActiveStage && setActiveStage(pendingStage);
    setConfirmModalVisible(false);
    setPendingStage(null);
    setStagePanelOpen(true);
    setStageTab('overview');
  };

  const cancelStageSwitch = () => {
    setConfirmModalVisible(false);
    setPendingStage(null);
  };

  const handleTrackSelect = (tr) => {
    if (!canAccessTrack(tr)) {
      return Alert.alert('غير مصرح', 'لا تملك صلاحية إدارة هذا المسار');
    }
    setCurrentTrack(tr);
    setActiveTrack && setActiveTrack(tr);
  };

  // مزامنة السياق قبل الانتقال لصفحات الإضافة
  const syncContextAndGo = (pageName) => {
    if (!canAccessStage(currentStage) || !canAccessTrack(currentTrack)) {
      return Alert.alert('غير مصرح', 'تحقق من صلاحيات المرحلة والمسار المحددين');
    }
    setActiveStage && setActiveStage(currentStage);
    setActiveTrack && setActiveTrack(currentTrack);
    go(pageName);
  };

  // تجميع المحتوى الخاص بالمرحلة والمسار الحاليين فقط
  const stageSubjects = useMemo(
    () =>
      (subjects || []).filter(
        (s) => normalizeStageName(s.stage) === currentStage && (!s.track || s.track === currentTrack)
      ),
    [subjects, currentStage, currentTrack]
  );

  const stageBooks = useMemo(() => {
    const fromApp = (books || []).filter(
      (b) => normalizeStageName(b.stage || currentStage) === currentStage && (!b.track || b.track === currentTrack)
    );
    const fromExtra = (stageExtras.books || []).filter(
      (b) => normalizeStageName(b.stage) === currentStage && b.track === currentTrack
    );
    const map = new Map();
    [...fromApp, ...fromExtra].forEach((item) => map.set(item.id, item));
    return Array.from(map.values());
  }, [books, stageExtras.books, currentStage, currentTrack]);

  const stageExams = useMemo(() => {
    const fromApp = (exams || []).filter(
      (e) => normalizeStageName(e.stage || currentStage) === currentStage && (!e.track || e.track === currentTrack)
    );
    const fromExtra = (stageExtras.exams || []).filter(
      (e) => normalizeStageName(e.stage) === currentStage && e.track === currentTrack
    );
    const map = new Map();
    [...fromApp, ...fromExtra].forEach((item) => map.set(item.id, item));
    return Array.from(map.values());
  }, [exams, stageExtras.exams, currentStage, currentTrack]);

  const stageLectures = useMemo(() => {
    const subjectIdsInStage = new Set(stageSubjects.map((s) => s.id));
    const fromApp = (lectures || []).filter(
      (l) =>
        normalizeStageName(l.stage || currentStage) === currentStage &&
        (!l.track || l.track === currentTrack) &&
        (!l.subjectId || subjectIdsInStage.has(l.subjectId) || l.stage)
    );
    const fromExtra = (stageExtras.lectures || []).filter(
      (l) => normalizeStageName(l.stage) === currentStage && l.track === currentTrack
    );
    const map = new Map();
    [...fromApp, ...fromExtra].forEach((item) => map.set(item.id, item));
    return Array.from(map.values());
  }, [lectures, stageExtras.lectures, stageSubjects, currentStage, currentTrack]);

  // تعديل وحذف محتوى داخل المرحلة
  const openEditModal = (kind, item) => {
    if (!canAccessStage(currentStage) || !canAccessTrack(currentTrack)) {
      return Alert.alert('غير مصرح', 'لا تملك صلاحية التعديل في هذه المرحلة');
    }
    setEditingItem({ kind, id: item.id, title: item.name || item.title });
    setEditTitleValue(item.name || item.title || '');
  };

  const saveEditedItem = async () => {
    if (!editingItem || !editTitleValue.trim()) return;
    const clean = editTitleValue.trim();

    if (editingItem.kind === 'subject') {
      setSubjects && setSubjects((prev) => prev.map((s) => (s.id === editingItem.id ? { ...s, name: clean } : s)));
      await supabase.from('subjects').update({ name: clean }).eq('id', editingItem.id);
    } else if (editingItem.kind === 'book') {
      setBooks && setBooks((prev) => prev.map((b) => (b.id === editingItem.id ? { ...b, title: clean } : b)));
      const nextExtras = {
        ...stageExtras,
        books: (stageExtras.books || []).map((b) => (b.id === editingItem.id ? { ...b, title: clean } : b)),
      };
      await persistExtras(nextExtras);
    } else if (editingItem.kind === 'exam') {
      setExams && setExams((prev) => prev.map((e) => (e.id === editingItem.id ? { ...e, title: clean } : e)));
      const nextExtras = {
        ...stageExtras,
        exams: (stageExtras.exams || []).map((e) => (e.id === editingItem.id ? { ...e, title: clean } : e)),
      };
      await persistExtras(nextExtras);
    } else if (editingItem.kind === 'lecture') {
      setLectures && setLectures((prev) => prev.map((l) => (l.id === editingItem.id ? { ...l, title: clean } : l)));
      const nextExtras = {
        ...stageExtras,
        lectures: (stageExtras.lectures || []).map((l) => (l.id === editingItem.id ? { ...l, title: clean } : l)),
      };
      await persistExtras(nextExtras);
    }

    await logActivity({
      actionType: 'تعديل',
      targetTitle: clean,
      stageName: currentStage,
      trackName: currentTrack,
    });

    setEditingItem(null);
    setEditTitleValue('');
    Alert.alert('تم التعديل', 'تم تحديث العنصر وحفظ التغيير');
  };

  const deleteStageItem = async (kind, item) => {
    if (!canAccessStage(currentStage) || !canAccessTrack(currentTrack)) {
      return Alert.alert('غير مصرح', 'لا تملك صلاحية الحذف في هذه المرحلة');
    }
    const label = item.name || item.title || 'عنصر';

    if (kind === 'subject') {
      setSubjects && setSubjects((prev) => prev.filter((s) => s.id !== item.id));
      await supabase.from('subjects').delete().eq('id', item.id);
    } else if (kind === 'book') {
      setBooks && setBooks((prev) => prev.filter((b) => b.id !== item.id));
      await persistExtras({
        ...stageExtras,
        books: (stageExtras.books || []).filter((b) => b.id !== item.id),
      });
    } else if (kind === 'exam') {
      setExams && setExams((prev) => prev.filter((e) => e.id !== item.id));
      await persistExtras({
        ...stageExtras,
        exams: (stageExtras.exams || []).filter((e) => e.id !== item.id),
      });
    } else if (kind === 'lecture') {
      setLectures && setLectures((prev) => prev.filter((l) => l.id !== item.id));
      await persistExtras({
        ...stageExtras,
        lectures: (stageExtras.lectures || []).filter((l) => l.id !== item.id),
      });
    }

    await logActivity({
      actionType: 'حذف',
      targetTitle: label,
      stageName: currentStage,
      trackName: currentTrack,
    });
    Alert.alert('تم الحذف', `تم حذف "${label}"`);
  };

  // تعيين وإدارة المشرفين (للمالك فقط)
  const toggleMulti = (list, setter, value) => {
    setter((prev) => (prev.includes(value) ? prev.filter((x) => x !== value) : [...prev, value]));
  };

  const promoteAndAssignStaff = async () => {
    if (!isOwner) return Alert.alert('غير مصرح', 'تعيين المشرفين متاح للمالك فقط');
    const k = assignIdentifier.trim().toLowerCase();
    if (!k) return Alert.alert('تنبيه', 'أدخل البريد الإلكتروني أو اسم المستخدم');
    if (!assignStages.length) return Alert.alert('تنبيه', 'اختر مرحلة واحدة على الأقل للمشرف');

    const { data, error } = await supabase
      .from('profiles')
      .update({ role: 'admin' })
      .or(`email.eq.${k},username.ilike.${k}`)
      .select();

    if (error || !data?.length) {
      return Alert.alert('لم يتم العثور على الحساب', 'تأكد من وجود الحساب في النظام أولاً');
    }

    const target = data[0];
    const nextPerms = {
      ...staffPermissions,
      [target.id]: {
        stages: assignStages,
        tracks: assignTracks.length ? assignTracks : TRACKS,
      },
    };
    await persistPermissions(nextPerms);

    setStaffProfiles((prev) => {
      const exists = prev.some((p) => p.id === target.id);
      return exists ? prev.map((p) => (p.id === target.id ? { ...p, role: 'admin' } : p)) : [...prev, { ...target, role: 'admin' }];
    });

    await logActivity({
      actionType: 'ترقية',
      targetTitle: `المشرف: ${target.name} (${assignStages.join('، ')})`,
      stageName: assignStages[0],
      trackName: assignTracks[0] || currentTrack,
    });

    setAssignIdentifier('');
    Alert.alert('تم التعيين', `تم تعيين ${target.name} مشرفًا على (${assignStages.join('، ')})`);
  };

  const openEditStaff = (member) => {
    const p = staffPermissions?.[member.id] || { stages: [normalizeStageName(member.stage)], tracks: TRACKS };
    setEditingStaffId(member.id);
    setEditStages(p.stages || []);
    setEditTracks(p.tracks || TRACKS);
  };

  const saveStaffPermissions = async (member) => {
    if (!isOwner) return;
    if (!editStages.length) return Alert.alert('تنبيه', 'أبقِ مرحلة واحدة على الأقل أو قم بإزالة المشرف');
    const nextPerms = {
      ...staffPermissions,
      [member.id]: {
        stages: editStages,
        tracks: editTracks.length ? editTracks : TRACKS,
      },
    };
    await persistPermissions(nextPerms);
    setEditingStaffId(null);
    await logActivity({
      actionType: 'تعديل',
      targetTitle: `صلاحيات ${member.name}: ${editStages.join('، ')}`,
      stageName: editStages[0],
      trackName: editTracks[0] || currentTrack,
    });
    Alert.alert('تم الحفظ', `تم تحديث صلاحيات ${member.name}`);
  };

  const demoteOrRemoveStaff = async (member, removeCompletely = false) => {
    if (!isOwner) return;
    await supabase.from('profiles').update({ role: 'student' }).eq('id', member.id);
    const nextPerms = { ...staffPermissions };
    delete nextPerms[member.id];
    await persistPermissions(nextPerms);
    setStaffProfiles((prev) => prev.map((p) => (p.id === member.id ? { ...p, role: 'student' } : p)));
    if (editingStaffId === member.id) setEditingStaffId(null);

    await logActivity({
      actionType: removeCompletely ? 'إزالة صلاحية' : 'إلغاء ترقية',
      targetTitle: member.name,
      stageName: currentStage,
      trackName: currentTrack,
    });
    Alert.alert('تم التحديث', removeCompletely ? `تمت إزالة ${member.name} من المشرفين` : `تم إلغاء ترقية ${member.name}`);
  };

  const adminsList = useMemo(
    () => (staffProfiles || []).filter((p) => p.role === 'admin'),
    [staffProfiles]
  );

  // الإحصائيات العامة
  const totalStats = useMemo(() => {
    const allBooksCount = Math.max((books || []).length, (stageExtras.books || []).length);
    const allExamsCount = Math.max((exams || []).length, (stageExtras.exams || []).length);
    const allLecturesCount = Math.max((lectures || []).length, (stageExtras.lectures || []).length);
    return {
      stagesCount: EDU_STAGES.length,
      subjectsCount: (subjects || []).length,
      lecturesCount: allLecturesCount,
      booksCount: allBooksCount,
      examsCount: allExamsCount,
      adminsCount: adminsList.length,
    };
  }, [subjects, lectures, books, exams, stageExtras, adminsList]);

  // واجهة لوحة إدارة المرحلة المحددة بعد التأكيد
  if (stagePanelOpen) {
    return (
      <Screen>
        <Head title={`إدارة ${currentStage}`} back={() => setStagePanelOpen(false)} />

        <Card>
          <T s={14} c={C.p1}>المرحلة النشطة: {currentStage} · المسار: {currentTrack}</T>
          <T s={13} c={C.mute} style={{ marginTop: 4 }}>
            جميع الإضافات والتعديلات هنا مرتبطة تلقائيًا بـ ({currentStage} — {currentTrack}).
          </T>
          <Chips items={allowedTracks} value={currentTrack} onChange={handleTrackSelect} />
        </Card>

        <Chips
          items={['نظرة عامة', 'المحتوى', 'إحصائيات المرحلة']}
          value={stageTab === 'overview' ? 'نظرة عامة' : stageTab === 'materials' ? 'المحتوى' : 'إحصائيات المرحلة'}
          onChange={(lbl) => setStageTab(lbl === 'نظرة عامة' ? 'overview' : lbl === 'المحتوى' ? 'materials' : 'stats')}
        />

        {stageTab === 'overview' && (
          <Card>
            <T s={18} w="800" style={{ marginBottom: 8 }}>إجراءات {currentStage} ({currentTrack})</T>
            <Btn title="إضافة مادة جديدة" icon="book-open" onPress={() => syncContextAndGo('addSubject')} />
            <Btn title="إضافة محاضرة" icon="video" kind="light" onPress={() => syncContextAndGo('addLecture')} />
            <Btn title="إضافة كتاب" icon="book" kind="light" onPress={() => syncContextAndGo('addBook')} />
            <Btn title="إضافة امتحان" icon="clipboard" kind="light" onPress={() => syncContextAndGo('addExam')} />
            <Btn title="إدارة المواد والمحاضرات" icon="layers" kind="light" onPress={() => syncContextAndGo('lectures')} />
          </Card>
        )}

        {stageTab === 'materials' && (
          <>
            <Card>
              <T s={17} w="800">المواد ({stageSubjects.length})</T>
              {stageSubjects.map((s) => (
                <View key={s.id} style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.hi, padding: 12, borderRadius: 16, marginTop: 8 }}>
                  <T w="700" style={{ flex: 1 }}>{s.name}</T>
                  <View style={{ flexDirection: 'row-reverse', gap: 12 }}>
                    <Wave onPress={() => openEditModal('subject', s)}><T s={12} c={C.p1}>تعديل</T></Wave>
                    <Wave onPress={() => deleteStageItem('subject', s)}><T s={12} c={C.red}>حذف</T></Wave>
                  </View>
                </View>
              ))}
              {!stageSubjects.length && <Empty text="لا توجد مواد في هذه المرحلة والمسار بعد" />}
            </Card>

            <Card>
              <T s={17} w="800">المحاضرات ({stageLectures.length})</T>
              {stageLectures.map((l) => (
                <View key={l.id} style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.hi, padding: 12, borderRadius: 16, marginTop: 8 }}>
                  <T w="700" style={{ flex: 1 }}>{l.title}</T>
                  <View style={{ flexDirection: 'row-reverse', gap: 12 }}>
                    <Wave onPress={() => openEditModal('lecture', l)}><T s={12} c={C.p1}>تعديل</T></Wave>
                    <Wave onPress={() => deleteStageItem('lecture', l)}><T s={12} c={C.red}>حذف</T></Wave>
                  </View>
                </View>
              ))}
              {!stageLectures.length && <Empty text="لا توجد محاضرات مسجلة هنا بعد" />}
            </Card>

            <Card>
              <T s={17} w="800">الكتب ({stageBooks.length})</T>
              {stageBooks.map((b) => (
                <View key={b.id} style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.hi, padding: 12, borderRadius: 16, marginTop: 8 }}>
                  <T w="700" style={{ flex: 1 }}>{b.title}</T>
                  <View style={{ flexDirection: 'row-reverse', gap: 12 }}>
                    <Wave onPress={() => openEditModal('book', b)}><T s={12} c={C.p1}>تعديل</T></Wave>
                    <Wave onPress={() => deleteStageItem('book', b)}><T s={12} c={C.red}>حذف</T></Wave>
                  </View>
                </View>
              ))}
              {!stageBooks.length && <Empty text="لا توجد كتب في هذه المرحلة والمسار بعد" />}
            </Card>

            <Card>
              <T s={17} w="800">الامتحانات ({stageExams.length})</T>
              {stageExams.map((e) => (
                <View key={e.id} style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.hi, padding: 12, borderRadius: 16, marginTop: 8 }}>
                  <T w="700" style={{ flex: 1 }}>{e.title}</T>
                  <View style={{ flexDirection: 'row-reverse', gap: 12 }}>
                    <Wave onPress={() => openEditModal('exam', e)}><T s={12} c={C.p1}>تعديل</T></Wave>
                    <Wave onPress={() => deleteStageItem('exam', e)}><T s={12} c={C.red}>حذف</T></Wave>
                  </View>
                </View>
              ))}
              {!stageExams.length && <Empty text="لا توجد امتحانات في هذه المرحلة والمسار بعد" />}
            </Card>
          </>
        )}

        {stageTab === 'stats' && (
          <Card>
            <T s={18} w="800" style={{ marginBottom: 10 }}>إحصائيات {currentStage} ({currentTrack})</T>
            <T s={15}>المواد: {stageSubjects.length}</T>
            <T s={15} style={{ marginTop: 6 }}>المحاضرات: {stageLectures.length}</T>
            <T s={15} style={{ marginTop: 6 }}>الكتب: {stageBooks.length}</T>
            <T s={15} style={{ marginTop: 6 }}>الامتحانات: {stageExams.length}</T>
          </Card>
        )}

        <Modal visible={Boolean(editingItem)} transparent animationType="fade" onRequestClose={() => setEditingItem(null)}>
          <View style={{ flex: 1, backgroundColor: 'rgba(16,14,69,0.45)', justifyContent: 'center', padding: 20 }}>
            <Card style={{ padding: 20 }}>
              <T s={19} w="800">تعديل العنوان</T>
              <Field value={editTitleValue} onChangeText={setEditTitleValue} placeholder="أدخل العنوان الجديد" />
              <View style={{ marginTop: 12 }}>
                <Btn title="حفظ التعديل" icon="check" onPress={saveEditedItem} />
                <Btn title="إلغاء" icon="x" kind="light" onPress={() => setEditingItem(null)} />
              </View>
            </Card>
          </View>
        </Modal>
      </Screen>
    );
  }

  return (
    <Screen>
      <Head title={isOwner ? 'لوحة تحكم المالك' : 'لوحة تحكم المشرف'} back={back} />

      {/* المرحلة والمسار الحاليان */}
      <Card>
        <T s={14} c={C.p1}>المرحلة الحالية: {currentStage} · المسار الحالي: {currentTrack}</T>
        <T s={18} w="800" style={{ marginTop: 8 }}>تبديل المراحل التعليمية</T>
        <Chips items={allowedStages} value={currentStage} onChange={handleStagePress} />

        <T s={16} w="800" style={{ marginTop: 10 }}>اختيار المسار العلمي أو الأدبي</T>
        <Chips items={allowedTracks} value={currentTrack} onChange={handleTrackSelect} />

        <Btn title={`فتح لوحة إدارة (${currentStage})`} icon="folder" kind="light" onPress={() => setStagePanelOpen(true)} />
      </Card>

      {/* إجراءات الإضافة والإدارة السريعة */}
      <Card>
        <T s={18} w="800" style={{ marginBottom: 6 }}>إدارة المحتوى ({currentStage} · {currentTrack})</T>
        <Btn title="إضافة مادة جديدة" icon="plus" onPress={() => syncContextAndGo('addSubject')} />
        <Btn title="إضافة كتاب" icon="plus" kind="light" onPress={() => syncContextAndGo('addBook')} />
        <Btn title="إضافة امتحان" icon="plus" kind="light" onPress={() => syncContextAndGo('addExam')} />
        <Btn title="إدارة المحاضرات" icon="video" kind="light" onPress={() => syncContextAndGo('lectures')} />
      </Card>

      {/* تعيين وإدارة المشرفين (للمالك) */}
      {isOwner && (
        <Card>
          <T s={18} w="800">تعيين مشرف جديد</T>
          <Field
            value={assignIdentifier}
            onChangeText={setAssignIdentifier}
            placeholder="أدخل بريد أو اسم مستخدم المشرف"
            autoCapitalize="none"
          />

          <T s={14} style={{ marginTop: 12 }}>المراحل المسموح للمشرف بإدارتها</T>
          <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginVertical: 6 }}>
            {EDU_STAGES.map((st) => {
              const active = assignStages.includes(st);
              return (
                <Wave
                  key={st}
                  onPress={() => toggleMulti(assignStages, setAssignStages, st)}
                  style={[{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 16, backgroundColor: active ? C.p1 : C.hi }, shadow]}
                >
                  <T s={13} w="700" c={active ? '#fff' : C.ink}>{st}</T>
                </Wave>
              );
            })}
          </View>

          <T s={14} style={{ marginTop: 8 }}>المسارات المسموحة</T>
          <View style={{ flexDirection: 'row-reverse', gap: 8, marginVertical: 6 }}>
            {TRACKS.map((tr) => {
              const active = assignTracks.includes(tr);
              return (
                <Wave
                  key={tr}
                  onPress={() => toggleMulti(assignTracks, setAssignTracks, tr)}
                  style={[{ paddingVertical: 8, paddingHorizontal: 16, borderRadius: 16, backgroundColor: active ? C.p1 : C.hi }, shadow]}
                >
                  <T s={13} w="700" c={active ? '#fff' : C.ink}>{tr}</T>
                </Wave>
              );
            })}
          </View>

          <Btn title="ترقية مشرف وتعيين الصلاحيات" icon="user-plus" onPress={promoteAndAssignStaff} />

          <T s={18} w="800" style={{ marginTop: 18, marginBottom: 6 }}>إدارة المشرفين ({adminsList.length})</T>
          {adminsList.map((adm) => {
            const p = staffPermissions?.[adm.id] || { stages: [normalizeStageName(adm.stage)], tracks: TRACKS };
            const isEditing = editingStaffId === adm.id;
            return (
              <View key={adm.id} style={{ backgroundColor: C.hi, borderRadius: 18, padding: 12, marginVertical: 6 }}>
                <T s={16} w="800">{adm.name} (@{adm.username})</T>
                <T s={12} c={C.p1} style={{ marginTop: 2 }}>
                  المراحل: {(p.stages || []).join('، ') || 'غير محدد'}
                </T>
                <T s={12} c={C.mute}>
                  المسارات: {(p.tracks || TRACKS).join('، ')}
                </T>

                {isEditing ? (
                  <View style={{ marginTop: 10 }}>
                    <T s={13} w="700">تعديل المراحل:</T>
                    <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, marginVertical: 6 }}>
                      {EDU_STAGES.map((st) => {
                        const sel = editStages.includes(st);
                        return (
                          <Wave
                            key={st}
                            onPress={() => toggleMulti(editStages, setEditStages, st)}
                            style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: 12, backgroundColor: sel ? C.p1 : '#DDE2F9' }}
                          >
                            <T s={12} c={sel ? '#fff' : C.ink}>{st}</T>
                          </Wave>
                        );
                      })}
                    </View>
                    <Btn title="حفظ صلاحيات المشرف" icon="check" onPress={() => saveStaffPermissions(adm)} />
                    <Btn title="إلغاء" kind="light" onPress={() => setEditingStaffId(null)} />
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12, marginTop: 10 }}>
                    <Wave onPress={() => openEditStaff(adm)}><T s={12} c={C.p1}>تعديل الصلاحيات</T></Wave>
                    <Wave onPress={() => demoteOrRemoveStaff(adm, false)}><T s={12} c={C.ink}>إلغاء الترقية</T></Wave>
                    <Wave onPress={() => demoteOrRemoveStaff(adm, true)}><T s={12} c={C.red}>إزالة المشرف</T></Wave>
                  </View>
                )}
              </View>
            );
          })}
          {!adminsList.length && <Empty text="لا يوجد مشرفون معيّنون حاليًا" />}
        </Card>
      )}

      {/* إحصائيات الإدارة */}
      <Card>
        <T s={18} w="800" style={{ marginBottom: 10 }}>إحصائيات الإدارة</T>
        <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
          {[
            ['المراحل', totalStats.stagesCount],
            ['المواد', totalStats.subjectsCount],
            ['المحاضرات', totalStats.lecturesCount],
            ['الكتب', totalStats.booksCount],
            ['الامتحانات', totalStats.examsCount],
            ['المشرفون', totalStats.adminsCount],
          ].map(([label, val]) => (
            <View key={label} style={{ width: '31%', backgroundColor: C.hi, borderRadius: 16, padding: 10, alignItems: 'center' }}>
              <T s={20} w="900" c={C.p1}>{val}</T>
              <T s={12} c={C.mute}>{label}</T>
            </View>
          ))}
        </View>
      </Card>

      {/* سجل النشاطات */}
      <Card>
        <T s={18} w="800" style={{ marginBottom: 8 }}>سجل النشاطات ({activityLogs.length})</T>
        <ScrollView style={{ maxHeight: 260 }} nestedScrollEnabled>
          {activityLogs.map((log) => (
            <View key={log.id} style={{ backgroundColor: C.hi, borderRadius: 16, padding: 12, marginVertical: 5 }}>
              <T s={14} w="800">{log.actorName} ({log.actorRole}) · {log.actionType}</T>
              <T s={13} style={{ marginTop: 2 }}>{log.targetTitle}</T>
              <T s={11} c={C.mute} style={{ marginTop: 4 }}>
                {log.stage} · {log.track} · {log.timestamp}
              </T>
            </View>
          ))}
          {!activityLogs.length && <Empty text="لا توجد نشاطات مسجلة بعد" />}
        </ScrollView>
      </Card>

      {/* نافذة تأكيد الانتقال إلى المرحلة في منتصف الشاشة */}
      <Modal visible={confirmModalVisible} transparent animationType="fade" onRequestClose={cancelStageSwitch}>
        <View style={{ flex: 1, backgroundColor: 'rgba(16,14,69,0.5)', justifyContent: 'center', padding: 22 }}>
          <Card style={{ padding: 22, borderRadius: 28 }}>
            <T s={20} w="800" style={{ textAlign: 'center' }}>تأكيد الانتقال</T>
            <T s={16} style={{ textAlign: 'center', marginTop: 10 }}>
              هل تريد الانتقال إلى هذه المرحلة التعليمية؟
            </T>
            <T s={18} w="800" c={C.p1} style={{ textAlign: 'center', marginTop: 8, marginBottom: 14 }}>
              {pendingStage}
            </T>
            <Btn title="نعم، الانتقال" icon="check" onPress={confirmStageSwitch} />
            <Btn title="لا، إلغاء" icon="x" kind="light" onPress={cancelStageSwitch} />
          </Card>
        </View>
      </Modal>
    </Screen>
  );
}