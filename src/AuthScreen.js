import React, { useState, useRef } from 'react';
import { View, Pressable, Alert, Animated } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../supabase';
import { C, OWNER_EMAIL, Screen, T, Fade, Rise, Btn, Card, Field, Chips, Head, Avatar } from './ui';

export default function AuthScreen() {
  const [mode, setMode] = useState('login');
  const [notice, setNotice] = useState('');
  return (
    <Fade key={mode}>
      {mode === 'login'
        ? <Login notice={notice} toSignup={() => setMode('signup')} />
        : <Signup toLogin={(m) => { setNotice(m || ''); setMode('login'); }} />}
    </Fade>
  );
}

function Login({ toSignup, notice }) {
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const sh = useRef(new Animated.Value(0)).current;
  const shake = () => Animated.sequence([12, -12, 8, -8, 0].map((v) => Animated.timing(sh, { toValue: v, duration: 60, useNativeDriver: true }))).start();

  const enter = async () => {
    const k = id.trim().toLowerCase();
    if (!k || !pw) { setErr('أدخل البريد الإلكتروني وكلمة السر'); return shake(); }
    setBusy(true);
    let emailToUse = k;
    if (!k.includes('@')) {
      const { data } = await supabase.from('profiles').select('email').ilike('username', k).single();
      if (!data?.email) { setBusy(false); setErr('اسم المستخدم غير موجود'); return shake(); }
      emailToUse = data.email;
    }
    const { error } = await supabase.auth.signInWithPassword({ email: emailToUse, password: pw });
    setBusy(false);
    if (error) { setErr('البريد الإلكتروني أو كلمة السر غير صحيحة'); return shake(); }
  };

  return (
    <Screen>
      <View style={{ minHeight: 640, justifyContent: 'center' }}>
        <Rise><T s={54} w="900" c={C.p1} style={{ textAlign: 'center' }}>الدرب</T></Rise>
        <T s={16} w="500" c={C.mute} style={{ textAlign: 'center', marginBottom: 20 }}>سجّل دخولك لمتابعة دراستك</T>
        <Rise delay={120}>
          <Animated.View style={{ transform: [{ translateX: sh }] }}>
            <Card style={{ padding: 20, borderRadius: 30 }}>
              <Field label="اسم المستخدم أو البريد الإلكتروني" value={id} onChangeText={(v) => { setId(v); setErr(''); }} autoCapitalize="none" />
              <Field label="كلمة السر" value={pw} onChangeText={(v) => { setPw(v); setErr(''); }} secureTextEntry autoCapitalize="none" />
              {!!err && <T s={14} c={C.red} style={{ marginTop: 10 }}>{err}</T>}
              {!!notice && !err && <T s={14} c="#2E8A5C" style={{ marginTop: 10 }}>{notice}</T>}
              <View style={{ marginTop: 10 }}><Btn title={busy ? 'جارٍ الدخول...' : 'تسجيل الدخول'} icon="log-in" disabled={busy} onPress={enter} /></View>
            </Card>
          </Animated.View>
        </Rise>
        <Rise delay={240}>
          <Pressable onPress={toSignup} style={{ marginTop: 14 }}><T s={14} w="500" style={{ textAlign: 'center' }}>ليس لديك حساب؟ <T s={14} w="800" c={C.p1}>أنشئ حساب جديد</T></T></Pressable>
        </Rise>
      </View>
    </Screen>
  );
}

function Signup({ toLogin }) {
  const [f, setF] = useState({ avatar: null, name: '', id: '', lvl: 'ثانوي', n: 'أولى', track: 'علمي', email: '', pw: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  const pick = async () => {
    const p = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!p.granted) return Alert.alert('نحتاج إذن الوصول إلى الصور');
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (!r.canceled) set('avatar')(r.assets[0].uri);
  };

  const create = async () => {
    const username = f.id.trim(), email = f.email.trim().toLowerCase();
    if (!f.name.trim() || !username || !/\S+@\S+\.\S+/.test(email) || f.pw.length < 6) {
      return Alert.alert('أكمل البيانات', 'الاسم، اسم المستخدم، بريد صحيح، وكلمة سر من 6 أحرف على الأقل');
    }
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({ email, password: f.pw });
    if (error || !data?.user) { setBusy(false); return Alert.alert('خطأ في التسجيل', error?.message || 'تعذر إنشاء الحساب'); }

    const assignedRole = email === OWNER_EMAIL ? 'owner' : 'student';
    const { error: profErr } = await supabase.from('profiles').insert({
      id: data.user.id, name: f.name.trim(), username, email,
      stage: `${f.n} ${f.lvl}`, track: f.track, avatar_url: f.avatar, role: assignedRole,
    });
    setBusy(false);
    if (profErr) return Alert.alert('خطأ في حفظ الملف', profErr.message);

    toLogin(assignedRole === 'owner' ? 'تم إنشاء حساب المالك بنجاح، سجّل دخولك الآن' : 'تم إنشاء الحساب، سجّل دخولك الآن');
  };

  return (
    <Screen>
      <Head title="إنشاء حساب" back={() => toLogin()} />
      <Rise><View style={{ alignItems: 'center', marginBottom: 6 }}><Avatar uri={f.avatar} onPress={pick} /><T s={14} w="500" c={C.mute} style={{ marginTop: 8 }}>اضغط لاختيار صورة</T></View></Rise>
      <Rise delay={100}>
        <Field label="الاسم" value={f.name} onChangeText={set('name')} />
        <Field label="اسم المستخدم (ID)" value={f.id} onChangeText={set('id')} autoCapitalize="none" />
        <T style={{ marginTop: 14 }}>المرحلة الدراسية</T><Chips items={['ثانوي', 'بكالوري']} value={f.lvl} onChange={set('lvl')} />
        <T>السنة</T><Chips items={['أولى', 'ثانية', 'ثالثة']} value={f.n} onChange={set('n')} />
        <T>التخصص</T><Chips items={['علمي', 'أدبي']} value={f.track} onChange={set('track')} />
        <Field label="البريد الإلكتروني" value={f.email} onChangeText={set('email')} autoCapitalize="none" keyboardType="email-address" />
        <Field label="كلمة السر" value={f.pw} onChangeText={set('pw')} secureTextEntry autoCapitalize="none" placeholder="6 أحرف على الأقل" />
        <View style={{ marginTop: 14 }}><Btn title={busy ? 'جارٍ الإنشاء...' : 'إنشاء حساب'} icon="user-plus" disabled={busy} onPress={create} /></View>
      </Rise>
    </Screen>
  );
}