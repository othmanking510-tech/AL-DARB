import React, { useState, useEffect } from 'react';
import { View, Alert, Modal, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { Feather as F } from '@expo/vector-icons';
import { supabase } from '../supabase';
import { C, shadow, Screen, T, Wave, Btn, Card, Field, Chips, Head, Avatar, Empty } from './ui';
import { EDU_STAGES, TRACKS } from './AccountStaffScreens';
import { BADGES, getLevelInfo } from './gamification';

const NOTIF_PREFS_KEY = '@al_darb_notif_prefs_v1';

const DEFAULT_NOTIF_PREFS = {
  masterEnabled: true,
  lectures: true,
  exams: true,
  camps: true,
  forum: true,
  announcements: true,
};

let NotificationsModule = null;
try {
  // تحميل آمن لتجنب أخطاء الباندلر في بعض بيئات Expo
  // eslint-disable-next-line global-require
  NotificationsModule = require('expo-notifications');
} catch {
  NotificationsModule = null;
}

export function AccountScreen({
  user,
  logout,
  stats,
  gamification,
  isStaff,
  isDark,
  onToggleDark,
  go,
  onUserUpdated,
}) {
  const [section, setSection] = useState('main'); // 'main' | 'achievements' | 'notifications' | 'security'
  const [logoutModal, setLogoutModal] = useState(false);

  // تعديل الملف الشخصي
  const [editModal, setEditModal] = useState(false);
  const [displayName, setDisplayName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.id || '');
  const [stage, setStage] = useState(user?.stage || 'أول ثانوي');
  const [track, setTrack] = useState(user?.track || 'علمي');
  const [avatarUri, setAvatarUri] = useState(user?.avatar || null);
  const [savingProfile, setSavingProfile] = useState(false);

  // إعدادات الإشعارات
  const [notifPrefs, setNotifPrefs] = useState(DEFAULT_NOTIF_PREFS);
  const [permissionDenied, setPermissionDenied] = useState(false);

  // إعدادات الحساب والأمان
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [securityBusy, setSecurityBusy] = useState(false);

  useEffect(() => {
    setDisplayName(user?.name || '');
    setUsername(user?.id || '');
    setStage(user?.stage || 'أول ثانوي');
    setTrack(user?.track || 'علمي');
    setAvatarUri(user?.avatar || null);
  }, [user]);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(NOTIF_PREFS_KEY);
        if (raw) setNotifPrefs({ ...DEFAULT_NOTIF_PREFS, ...JSON.parse(raw) });
        if (NotificationsModule?.getPermissionsAsync) {
          const settings = await NotificationsModule.getPermissionsAsync();
          setPermissionDenied(settings.status === 'denied');
        }
      } catch {}
    })();
  }, []);

  const roleLabel = user?.role === 'owner' ? 'المالك' : user?.role === 'admin' ? 'مشرف' : 'طالب';
  const canChangeStage = user?.role !== 'student';

  const totalFocusSec = Math.max(Number(gamification?.focusSec || 0), Number(stats?.focusSec || 0));
  const focusHoursStr = `${(totalFocusSec / 3600).toFixed(1)} ساعة`;
  const completedCampsCount = Math.max(Number(gamification?.completedCamps || 0), Number(stats?.camps || 0));
  const watchedLecturesCount = Math.max(Number(gamification?.completedLectures || 0), Array.isArray(stats?.lec) ? stats.lec.length : 0);
  const completedExamsCount = Number(gamification?.completedExams || 0);
  const bestStreakCount = Number(gamification?.bestStreak || gamification?.streak || 0);
  const xpTotal = Number(gamification?.xp || 0);
  const levelMeta = getLevelInfo(xpTotal);

  const pickAvatarImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      return Alert.alert('تنبيه', 'يرجى السماح بالوصول إلى الصور لتغيير صورة الملف الشخصي');
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!res.canceled && res.assets?.[0]?.uri) {
      setAvatarUri(res.assets[0].uri);
    }
  };

  const handleSaveProfile = async () => {
    const cleanName = displayName.trim();
    const cleanUsername = username.trim().replace(/^@+/, '');

    if (!cleanName) return Alert.alert('تنبيه', 'اكتب الاسم الظاهر للحساب');
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(cleanUsername)) {
      return Alert.alert('اسم مستخدم غير صالح', 'يجب أن يتكون اسم المستخدم من 3 إلى 20 حرفًا إنجليزيًا أو رقمًا أو شرطة سفلية _');
    }

    setSavingProfile(true);
    try {
      const nextStage = canChangeStage ? stage : user.stage;
      const nextTrack = canChangeStage ? track : user.track;

      const { error } = await supabase
        .from('profiles')
        .update({
          name: cleanName,
          username: cleanUsername,
          stage: nextStage,
          track: nextTrack,
          avatar_url: avatarUri,
        })
        .eq('id', user.uid);

      if (error) {
        return Alert.alert('تعذر الحفظ', error.message || 'حدث خطأ أثناء تحديث الملف الشخصي');
      }

      onUserUpdated &&
        onUserUpdated({
          ...user,
          name: cleanName,
          id: cleanUsername,
          stage: nextStage,
          track: nextTrack,
          avatar: avatarUri,
        });

      setEditModal(false);
      Alert.alert('تم الحفظ', 'تم تحديث بيانات الملف الشخصي بنجاح');
    } finally {
      setSavingProfile(false);
    }
  };

  const saveNotifPrefs = async (nextPrefs) => {
    setNotifPrefs(nextPrefs);
    try {
      await AsyncStorage.setItem(NOTIF_PREFS_KEY, JSON.stringify(nextPrefs));
    } catch {}
  };

  const handleToggleMasterNotif = async () => {
    const nextEnabled = !notifPrefs.masterEnabled;
    if (nextEnabled) {
      try {
        if (NotificationsModule?.requestPermissionsAsync) {
          const perm = await NotificationsModule.requestPermissionsAsync();
          if (perm.status !== 'granted') {
            setPermissionDenied(true);
            Alert.alert(
              'صلاحية الإشعارات مرفوضة',
              'تم رفض إذن الإشعارات من الجهاز. يمكنك تفعيلها من إعدادات الجهاز.',
              [
                { text: 'إلغاء', style: 'cancel' },
                { text: 'فتح الإعدادات', onPress: () => Linking.openSettings() },
              ]
            );
            return;
          }
          setPermissionDenied(false);
        }
      } catch {}
    }
    await saveNotifPrefs({ ...notifPrefs, masterEnabled: nextEnabled });
  };

  const handleToggleSubNotif = async (key) => {
    if (!notifPrefs.masterEnabled) {
      return Alert.alert('الإشعارات متوقفة', 'فعّل المفتاح الرئيسي للإشعارات أولاً');
    }
    await saveNotifPrefs({ ...notifPrefs, [key]: !notifPrefs[key] });
  };

  const handleChangePassword = async () => {
    if (newPassword.length < 6) {
      return Alert.alert('تنبيه', 'يجب أن تتكون كلمة المرور الجديدة من 6 أحرف على الأقل');
    }
    if (newPassword !== confirmPassword) {
      return Alert.alert('تنبيه', 'كلمة المرور وتأكيدها غير متطابقين');
    }
    setSecurityBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) return Alert.alert('خطأ', error.message);
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert('تم التحديث', 'تم تغيير كلمة المرور بنجاح');
    } finally {
      setSecurityBusy(false);
    }
  };

  const handleSignOutAllDevices = async () => {
    setSecurityBusy(true);
    try {
      await supabase.auth.signOut({ scope: 'global' });
      logout && logout();
    } finally {
      setSecurityBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim() !== 'حذف حسابي') {
      return Alert.alert('تأكيد مطلوب', 'اكتب عبارة "حذف حسابي" لتأكيد العملية');
    }
    setSecurityBusy(true);
    try {
      await supabase.from('profiles').delete().eq('id', user.uid);
      await supabase.auth.signOut();
      logout && logout();
      Alert.alert('تم حذف الحساب', 'تم حذف بيانات الحساب وإنهاء الجلسة');
    } finally {
      setSecurityBusy(false);
    }
  };

 const Row = ({ ic, l, onPress, v, badgeText }) => (
    <Wave
      onPress={onPress}
      style={[{
        flexDirection: 'row-reverse',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 15,
        paddingHorizontal: 18,
        borderRadius: 22,
        backgroundColor: C.hi,
        marginVertical: 6,
      }, shadow]}
    >
      <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12, flex: 1 }}>
        <F name={ic} size={20} color={C.p1} />
        <T s={15} w="700" numberOfLines={1} style={{ flex: 1 }}>{l}</T>
      </View>
      <View style={{ marginRight: 10 }}>
        {badgeText ? (
          <T s={13} w="800" c={C.p1}>{badgeText}</T>
        ) : v !== undefined ? (
          <T s={13} c={v ? C.green : C.mute}>{v ? 'مفعّل' : 'متوقف'}</T>
        ) : (
          <F name="chevron-left" size={18} color={C.mute} />
        )}
      </View>
    </Wave>
  );

  if (section === 'achievements') {
    const unlockedIds = new Set(gamification?.unlockedBadges || []);
    return (
      <Screen>
        <Head title="إنجازاتي" back={() => setSection('main')} />

        <Card style={{ padding: 20 }}>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 14 }}>
            <View style={[{ width: 58, height: 58, borderRadius: 29, backgroundColor: C.hi, alignItems: 'center', justifyContent: 'center' }, shadow]}>
              <F name={levelMeta.current.icon || 'award'} size={28} color={C.p1} />
            </View>
            <View style={{ flex: 1 }}>
              <T s={19} w="900">المستوى {levelMeta.current.level}: {levelMeta.current.name}</T>
              <T s={14} c={C.p1}>إجمالي نقاط الخبرة: {xpTotal} XP</T>
            </View>
          </View>

          <View style={{ height: 10, backgroundColor: C.hi, borderRadius: 10, overflow: 'hidden', marginTop: 14 }}>
            <View style={{ width: `${Math.round(levelMeta.progress * 100)}%`, height: '100%', backgroundColor: C.p1 }} />
          </View>
          <T s={12} c={C.mute} style={{ marginTop: 6 }}>
            {levelMeta.next
              ? `متبقي ${levelMeta.xpToNext} XP للوصول إلى (${levelMeta.next.name})`
              : 'وصلت إلى أعلى مستوى متاح!'}
          </T>

          <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-around', marginTop: 14 }}>
            <View style={{ alignItems: 'center' }}>
              <T s={20} w="900" c={C.p1}>{gamification?.streak || 0} يوم</T>
              <T s={12} c={C.mute}>سلسلة الالتزام</T>
            </View>
            <View style={{ alignItems: 'center' }}>
              <T s={20} w="900" c={C.gold}>{unlockedIds.size} / {BADGES.length}</T>
              <T s={12} c={C.mute}>الإنجازات المفتوحة</T>
            </View>
          </View>
        </Card>

        <T s={18} w="800" style={{ marginTop: 10, marginBottom: 4 }}>الشارات والإنجازات</T>
        {BADGES.map((b) => {
          const earned = unlockedIds.has(b.id);
          return (
            <Card key={b.id} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12, opacity: earned ? 1 : 0.65 }}>
              <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.hi, alignItems: 'center', justifyContent: 'center' }}>
                <F name={b.icon} size={22} color={earned ? b.color : C.mute} />
              </View>
              <View style={{ flex: 1 }}>
                <T s={16} w="800">{b.title}</T>
                <T s={12} c={C.mute}>{b.desc}</T>
              </View>
              <T s={12} w="800" c={earned ? C.green : C.mute}>{earned ? 'مفتوحة' : 'مغلقة'}</T>
            </Card>
          );
        })}

        <Card>
          <T s={17} w="800" style={{ marginBottom: 6 }}>سجل آخر الإنجازات</T>
          {(gamification?.recentAchievements || []).map((item) => (
            <View key={item.id} style={{ backgroundColor: C.hi, borderRadius: 16, padding: 12, marginVertical: 4 }}>
              <T s={14} w="800">{item.title} (+{item.points} XP)</T>
              <T s={12} c={C.mute}>{item.desc}</T>
              <T s={11} c={C.mute} style={{ marginTop: 2 }}>{item.date}</T>
            </View>
          ))}
          {!(gamification?.recentAchievements || []).length && <Empty text="لا توجد إنجازات مفتوحة بعد" sub="أكمل محاضرة أو معسكرًا أو امتحانًا لفتح أول شارة" />}
        </Card>
      </Screen>
    );
  }

  if (section === 'notifications') {
    const ToggleItem = ({ label, sub, enabled, onPress, disabled }) => (
      <Wave
        onPress={disabled ? undefined : onPress}
        style={[{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderRadius: 18, backgroundColor: C.hi, marginVertical: 5, opacity: disabled ? 0.5 : 1 }, shadow]}
      >
        <View style={{ flex: 1, marginLeft: 10 }}>
          <T s={15} w="800">{label}</T>
          {sub && <T s={12} c={C.mute}>{sub}</T>}
        </View>
        <T s={13} w="800" c={enabled && !disabled ? C.green : C.mute}>{enabled && !disabled ? 'مفعّل' : 'متوقف'}</T>
      </Wave>
    );

    return (
      <Screen>
        <Head title="إعدادات الإشعارات" back={() => setSection('main')} />

        {permissionDenied && (
          <Card>
            <T s={15} w="800" c={C.red}>إذن الإشعارات مرفوض في إعدادات الجهاز</T>
            <T s={13} c={C.mute} style={{ marginTop: 4 }}>
              لن تصل إشعارات الجهاز حتى يتم السماح بها من إعدادات الهاتف.
            </T>
            <Btn title="فتح إعدادات الجهاز" icon="settings" onPress={() => Linking.openSettings()} />
          </Card>
        )}

        <Card>
          <ToggleItem
            label="المفتاح الرئيسي للإشعارات"
            sub="تفعيل أو تعطيل جميع إشعارات التطبيق"
            enabled={notifPrefs.masterEnabled}
            onPress={handleToggleMasterNotif}
          />
          <ToggleItem
            label="إشعارات المحاضرات الجديدة"
            enabled={notifPrefs.lectures}
            disabled={!notifPrefs.masterEnabled}
            onPress={() => handleToggleSubNotif('lectures')}
          />
          <ToggleItem
            label="إشعارات الامتحانات الجديدة"
            enabled={notifPrefs.exams}
            disabled={!notifPrefs.masterEnabled}
            onPress={() => handleToggleSubNotif('exams')}
          />
          <ToggleItem
            label="تذكيرات المعسكرات"
            enabled={notifPrefs.camps}
            disabled={!notifPrefs.masterEnabled}
            onPress={() => handleToggleSubNotif('camps')}
          />
          <ToggleItem
            label="إشعارات المنتدى والردود"
            enabled={notifPrefs.forum}
            disabled={!notifPrefs.masterEnabled}
            onPress={() => handleToggleSubNotif('forum')}
          />
          <ToggleItem
            label="إشعارات الإعلانات والتحديثات"
            enabled={notifPrefs.announcements}
            disabled={!notifPrefs.masterEnabled}
            onPress={() => handleToggleSubNotif('announcements')}
          />
        </Card>
      </Screen>
    );
  }

  if (section === 'security') {
    return (
      <Screen>
        <Head title="الحساب والأمان" back={() => setSection('main')} />

        <Card>
          <T s={18} w="800">تعديل بيانات الحساب</T>
          <T s={13} c={C.mute} style={{ marginTop: 4 }}>
            الاسم: {user?.name} · اسم المستخدم: @{user?.id} · الدور: {roleLabel}
          </T>
          <Btn title="تعديل الملف الشخصي والصورة" icon="edit" onPress={() => setEditModal(true)} />
        </Card>

        <Card>
          <T s={18} w="800">تغيير كلمة المرور</T>
          <Field
            label="كلمة المرور الجديدة"
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            placeholder="6 أحرف على الأقل"
          />
          <Field
            label="تأكيد كلمة المرور"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry
            placeholder="أعد كتابة كلمة المرور"
          />
          <Btn title="تحديث كلمة المرور" icon="lock" disabled={securityBusy} onPress={handleChangePassword} />
        </Card>

        <Card>
          <T s={18} w="800">الجلسات وحذف الحساب</T>
          <T s={13} c={C.mute} style={{ marginTop: 4 }}>
            الجلسة الحالية نشطة على هذا الجهاز ({user?.email}).
          </T>
          <Btn title="تسجيل الخروج من جميع الأجهزة" icon="log-out" kind="light" disabled={securityBusy} onPress={handleSignOutAllDevices} />

          <Field
            label='لتأكيد حذف الحساب نهائيًا اكتب: حذف حسابي'
            value={deleteConfirmText}
            onChangeText={setDeleteConfirmText}
            placeholder="حذف حسابي"
          />
          <Btn title="حذف الحساب نهائيًا" icon="trash-2" kind="red" disabled={securityBusy} onPress={handleDeleteAccount} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ alignItems: 'center' }}>
        <Wave onPress={() => setEditModal(true)}>
          <Avatar uri={user?.avatar} />
        </Wave>
        <T s={26} w="800" style={{ marginTop: 10 }}>{user?.name}</T>
        <T c={C.mute}>@{user?.id} · {roleLabel}</T>
        <T c={C.p1}>{user?.stage} {user?.track}</T>
        <Wave onPress={() => setEditModal(true)} style={{ marginTop: 6 }}>
          <T s={13} c={C.p1}>تعديل الملف الشخصي</T>
        </Wave>
      </View>

      <Card style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
        {[
          [focusHoursStr, 'ساعات التركيز'],
          [String(completedCampsCount), 'المعسكرات المكتملة'],
          [String(watchedLecturesCount), 'المحاضرات المشاهدة'],
          [String(completedExamsCount), 'الامتحانات المكتملة'],
        ].map(([val, label]) => (
          <View key={label} style={{ width: '47%', backgroundColor: C.hi, borderRadius: 20, padding: 12, alignItems: 'center' }}>
            <T s={20} w="900" c={C.p1}>{val}</T>
            <T s={12} c={C.mute}>{label}</T>
          </View>
        ))}
      </Card>

      <Card>
        <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
          <T s={17} w="800">المستوى {levelMeta.current.level} · {levelMeta.current.name}</T>
          <T s={13} w="800" c={C.p1}>{xpTotal} XP</T>
        </View>
        <View style={{ height: 8, backgroundColor: C.hi, borderRadius: 8, overflow: 'hidden', marginTop: 8 }}>
          <View style={{ width: `${Math.round(levelMeta.progress * 100)}%`, height: '100%', backgroundColor: C.p1 }} />
        </View>
        <T s={12} c={C.mute} style={{ marginTop: 6 }}>
          أعلى سلسلة التزام: {bestStreakCount} يوم · الإنجازات: {(gamification?.unlockedBadges || []).length} / {BADGES.length}
        </T>
      </Card>

      {isStaff && (
        <Row
          ic="settings"
          l={user?.role === 'owner' ? 'لوحة تحكم المالك' : 'لوحة تحكم المشرف'}
          onPress={() => go('staff')}
        />
      )}

      <Row ic="award" l="إنجازاتي" badgeText={`${xpTotal} XP`} onPress={() => setSection('achievements')} />
      <Row ic="bell" l="الإشعارات" v={notifPrefs.masterEnabled} onPress={() => setSection('notifications')} />
      <Row ic="moon" l="المظهر الداكن" v={isDark} onPress={onToggleDark} />
      <Row ic="shield" l="إعدادات الحساب والأمان" onPress={() => setSection('security')} />

      <Btn title="تسجيل الخروج" icon="log-out" kind="red" onPress={() => setLogoutModal(true)} />
      <T s={12} c={C.mute} style={{ textAlign: 'center', marginTop: 4 }}>الدرب · 1.0.0</T>

      <Modal visible={logoutModal} transparent animationType="fade" onRequestClose={() => setLogoutModal(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(10,9,24,0.55)', justifyContent: 'center', padding: 22 }}>
          <Card style={{ padding: 22, borderRadius: 28 }}>
            <T s={20} w="800" style={{ textAlign: 'center' }}>تأكيد تسجيل الخروج</T>
            <T s={15} style={{ textAlign: 'center', marginTop: 10, marginBottom: 14 }}>
              هل أنت متأكد أنك تريد تسجيل الخروج؟
            </T>
            <Btn
              title="تسجيل الخروج"
              icon="log-out"
              kind="red"
              onPress={() => {
                setLogoutModal(false);
                logout && logout();
              }}
            />
            <Btn title="إلغاء" icon="x" kind="light" onPress={() => setLogoutModal(false)} />
          </Card>
        </View>
      </Modal>

      <Modal visible={editModal} transparent animationType="slide" onRequestClose={() => setEditModal(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(10,9,24,0.55)', justifyContent: 'center', padding: 18 }}>
          <Card style={{ padding: 20, borderRadius: 28 }}>
            <T s={20} w="800">تعديل الملف الشخصي</T>
            <View style={{ alignItems: 'center', marginTop: 10 }}>
              <Avatar uri={avatarUri} size={76} />
              <Btn title="تغيير صورة الملف الشخصي" icon="image" kind="light" onPress={pickAvatarImage} />
            </View>
            <Field label="الاسم الظاهر" value={displayName} onChangeText={setDisplayName} placeholder="اسم الحساب" />
            <Field label="اسم المستخدم" value={username} onChangeText={setUsername} autoCapitalize="none" placeholder="username" />

            {canChangeStage && (
              <>
                <T s={14} style={{ marginTop: 10 }}>المرحلة التعليمية</T>
                <Chips items={EDU_STAGES} value={stage} onChange={setStage} />
                <T s={14}>المسار الدراسي</T>
                <Chips items={TRACKS} value={track} onChange={setTrack} />
              </>
            )}

            <View style={{ marginTop: 10 }}>
              <Btn title="حفظ التعديلات" icon="check" disabled={savingProfile} onPress={handleSaveProfile} />
              <Btn title="إلغاء" icon="x" kind="light" onPress={() => setEditModal(false)} />
            </View>
          </Card>
        </View>
      </Modal>
    </Screen>
  );
}