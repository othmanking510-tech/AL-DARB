import React, { useState, useEffect } from 'react';
import { View, Alert, Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Feather as F } from '@expo/vector-icons';
import { supabase } from '../supabase';
import { C, Screen, T, Wave, Btn, Card, Field, Chips, Head, Empty, Avatar } from './ui';

export default function SubjectsScreens(ctx) {
  const { page, isStaff } = ctx;
  if (page === 'addSubject' && isStaff) return <AddSubject {...ctx} />;
  if (page === 'subjectDetail') return <SubjectDetail {...ctx} />;
  if (page === 'addTeacher' && isStaff) return <AddTeacher {...ctx} />;
  if (page === 'teacherDetail') return <TeacherDetail {...ctx} />;
  if (page === 'addLecture' && isStaff) return <AddLecture {...ctx} />;
  return <SubjectsList {...ctx} />;
}

function SubjectsList({ back, subjects, teachers, setSelectedSubject, isStaff, go }) {
  const [q, setQ] = useState('');
  const list = subjects.filter((s) => s.name.includes(q));

  return (
    <Screen>
      <Head title="المواد الدراسية" back={back} />
      <Field value={q} onChangeText={setQ} placeholder="ابحث عن مادة..." />
      {list.map((sub) => {
        const tCount = teachers.filter((t) => t.subjectId === sub.id).length;
        return (
          <Wave key={sub.id} onPress={() => { setSelectedSubject(sub); go('subjectDetail'); }}>
            <Card style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 14 }}>
              <View style={{ width: 68, height: 68, borderRadius: 18, backgroundColor: C.hi, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                {sub.cover ? <Image source={{ uri: sub.cover }} style={{ width: 68, height: 68 }} /> : <F name="book-open" size={28} color={C.p1} />}
              </View>
              <View style={{ flex: 1 }}>
                <T s={19} w="800">{sub.name}</T>
                <T s={13} c={C.mute}>{tCount} مستر متاح</T>
              </View>
              <F name="chevron-left" size={20} color={C.p1} />
            </Card>
          </Wave>
        );
      })}
      {!list.length && <Empty text="لا توجد مواد بعد" sub={isStaff ? 'اضغط زر أضف مادة لإنشاء مادة جديدة' : 'سيتم إضافة المواد قريباً من قِبل الإدارة'} />}
      {isStaff && <Btn title="أضف مادة" icon="plus" onPress={() => go('addSubject')} />}
    </Screen>
  );
}

function AddSubject({ back, user, setSubjects }) {
  const [name, setName] = useState('');
  const [cover, setCover] = useState(null);
  const [busy, setBusy] = useState(false);

  const pickCover = async () => {
    const p = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!p.granted) return Alert.alert('نحتاج إذن الوصول إلى الصور');
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.8 });
    if (!r.canceled) setCover(r.assets[0].uri);
  };

  const create = async () => {
    if (!name.trim()) return Alert.alert('تنبيه', 'اكتب اسم المادة أولاً');
    setBusy(true);
    const { data, error } = await supabase.from('subjects').insert({
      name: name.trim(), cover_url: cover, stage: user.stage, track: user.track
    }).select().single();
    setBusy(false);
    if (error) return Alert.alert('خطأ', error.message);

    setSubjects((prev) => [...prev, { id: data.id, name: data.name, cover: data.cover_url, stage: data.stage, track: data.track }]);
    Alert.alert('تم الإنشاء', `تمت إضافة مادة "${data.name}"`);
    back();
  };

  return (
    <Screen>
      <Head title="إضافة مادة جديدة" back={back} />
      <Card>
        <Field label="اسم المادة" value={name} onChangeText={setName} placeholder="مثال: كيمياء، فيزياء..." />
        <T s={15} style={{ marginTop: 16, marginBottom: 8 }}>غلاف المادة</T>
        <Wave onPress={pickCover} style={{ height: 165, borderRadius: 20, backgroundColor: C.hi, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          {cover ? <Image source={{ uri: cover }} style={{ width: '100%', height: '100%' }} /> : (
            <View style={{ alignItems: 'center', gap: 6 }}>
              <F name="image" size={34} color={C.p1} />
              <T s={14} c={C.mute}>اضغط لاختيار غلاف المادة</T>
            </View>
          )}
        </Wave>
        <View style={{ marginTop: 18 }}>
          <Btn title={busy ? 'جارٍ الحفظ...' : 'حفظ المادة'} icon="check" disabled={busy} onPress={create} />
        </View>
      </Card>
    </Screen>
  );
}

function SubjectDetail({ back, selectedSubject, teachers, lectures, setSelectedTeacher, isStaff, go }) {
  if (!selectedSubject) return null;
  const subTeachers = teachers.filter((t) => t.subjectId === selectedSubject.id);

  return (
    <Screen>
      <Head title={selectedSubject.name} back={back} />
      {selectedSubject.cover && (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <Image source={{ uri: selectedSubject.cover }} style={{ width: '100%', height: 150 }} />
        </Card>
      )}
      <T s={20} w="800" style={{ marginTop: 10, marginBottom: 6 }}>الأساتذة (المستر)</T>
      {subTeachers.map((tch) => {
        const lecCount = lectures.filter((l) => l.teacherId === tch.id).length;
        return (
          <Wave key={tch.id} onPress={() => { setSelectedTeacher(tch); go('teacherDetail'); }}>
            <Card style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12 }}>
              <Avatar uri={tch.avatar} size={62} />
              <View style={{ flex: 1 }}>
                <T s={18} w="800">{tch.name}</T>
                {!!tch.bio && <T s={13} c={C.mute} numberOfLines={2}>{tch.bio}</T>}
                <T s={12} c={C.p1} style={{ marginTop: 4 }}>{lecCount} محاضرات</T>
              </View>
              <F name="chevron-left" size={20} color={C.p1} />
            </Card>
          </Wave>
        );
      })}
      {!subTeachers.length && <Empty text={`مادة ${selectedSubject.name} فارغة حالياً`} sub={isStaff ? 'اضغط على زر إضافة مستر لإضافة أول مدرس' : 'لم يتم إضافة أساتذة لهذه المادة بعد'} />}
      {isStaff && <Btn title="إضافة مستر" icon="user-plus" onPress={() => go('addTeacher')} />}
    </Screen>
  );
}

function AddTeacher({ back, selectedSubject, setTeachers }) {
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(null);
  const [bio, setBio] = useState('');
  const [busy, setBusy] = useState(false);

  const pickAvatar = async () => {
    const p = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!p.granted) return Alert.alert('نحتاج إذن الوصول إلى الصور');
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (!r.canceled) setAvatar(r.assets[0].uri);
  };

  const create = async () => {
    if (!name.trim()) return Alert.alert('تنبيه', 'اكتب اسم المستر أولاً');
    setBusy(true);
    const { data, error } = await supabase.from('teachers').insert({
      subject_id: selectedSubject.id, name: name.trim(), avatar_url: avatar, bio: bio.trim()
    }).select().single();
    setBusy(false);
    if (error) return Alert.alert('خطأ', error.message);

    setTeachers((prev) => [...prev, { id: data.id, subjectId: data.subject_id, name: data.name, avatar: data.avatar_url, bio: data.bio }]);
    Alert.alert('تمت الإضافة', `تمت إضافة المستر ${data.name}`);
    back();
  };

  return (
    <Screen>
      <Head title={`إضافة مستر · ${selectedSubject?.name || ''}`} back={back} />
      <Card>
        <View style={{ alignItems: 'center', marginBottom: 10 }}>
          <Avatar uri={avatar} size={105} onPress={pickAvatar} />
          <T s={13} c={C.mute} style={{ marginTop: 8 }}>اضغط لاختيار صورة المستر</T>
        </View>
        <Field label="اسم المستر" value={name} onChangeText={setName} placeholder="مثال: مستر أحمد حسن" />
        <Field label="نبذة عن المستر" value={bio} onChangeText={setBio} placeholder="اكتب نبذة مختصرة عن خبرته وأسلوب شرحه..." multiline numberOfLines={3} />
        <View style={{ marginTop: 16 }}>
          <Btn title={busy ? 'جارٍ الحفظ...' : 'حفظ المستر'} icon="check" disabled={busy} onPress={create} />
        </View>
      </Card>
    </Screen>
  );
}

function TeacherDetail({ back, selectedSubject, selectedTeacher, lectures, setLectures, exams, setStats, isStaff, go }) {
  if (!selectedTeacher) return null;
  const teacherLectures = lectures.filter((l) => l.teacherId === selectedTeacher.id);

  const download = (id) => {
    const set = (dl) => setLectures((l) => l.map((x) => x.id === id ? { ...x, dl } : x));
    set(1); setTimeout(() => set(2), 900); setTimeout(() => set(3), 1800);
  };

  const openLecture = (lec) => {
    setStats((x) => ({ ...x, lec: x.lec.includes(lec.id) ? x.lec : [...x.lec, lec.id] }));
    const linkedExam = exams.find((e) => e.id === lec.examId);
    const details = [
      lec.sourceType === 'youtube' ? `يوتيوب: ${lec.videoUrl}` : 'فيديو مرفوع من الجهاز',
      lec.handoutName ? `ملزمة: ${lec.handoutName}` : 'بدون ملزمة مرفقة',
      linkedExam ? `امتحان مرفق: ${linkedExam.title}` : 'بدون امتحان مرفق',
    ].join('\n');
    Alert.alert(lec.title, details);
  };

  return (
    <Screen>
      <Head title={selectedTeacher.name} back={back} />
      <Card style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 14 }}>
        <Avatar uri={selectedTeacher.avatar} size={74} />
        <View style={{ flex: 1 }}>
          <T s={20} w="800">{selectedTeacher.name}</T>
          <T s={13} c={C.p1}>{selectedSubject?.name}</T>
          {!!selectedTeacher.bio && <T s={13} c={C.mute} style={{ marginTop: 4 }}>{selectedTeacher.bio}</T>}
        </View>
      </Card>
      <T s={20} w="800" style={{ marginTop: 10, marginBottom: 6 }}>المحاضرات</T>
      {teacherLectures.map((lec) => {
        const linkedExam = exams.find((e) => e.id === lec.examId);
        return (
          <Card key={lec.id}>
            <T s={18} w="800">{lec.title}</T>
            <T s={12} c={C.mute} style={{ marginTop: 4 }}>{lec.sourceType === 'youtube' ? 'مصدر: يوتيوب (استخراج تلقائي)' : 'مصدر: رفع يدوي من الجهاز'}</T>
            {(lec.handoutName || linkedExam) && (
              <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                {!!lec.handoutName && <T s={12} c={C.p1}>📄 ملزمة: {lec.handoutName}</T>}
                {!!linkedExam && <T s={12} c="#2E8A5C">📝 امتحان: {linkedExam.title}</T>}
              </View>
            )}
            <View style={{ flexDirection: 'row-reverse', gap: 10, marginTop: 10 }}>
              <Btn title="تشغيل" icon="play" onPress={() => openLecture(lec)} />
              {lec.dl === 3
                ? <Btn title="نسخ إلى الملفات" icon="copy" kind="light" onPress={() => Alert.alert('تم النسخ إلى ملفات الجوال')} />
                : <Btn title={lec.dl ? 'جارٍ التحميل...' : 'تحميل'} icon="download" kind="light" onPress={() => !lec.dl && download(lec.id)} />}
            </View>
          </Card>
        );
      })}
      {!teacherLectures.length && <Empty text="لا توجد محاضرات لهذا المستر بعد" sub={isStaff ? 'اضغط زر إضافة محاضرة بالأسفل لرفع أول محاضرة' : 'سيتم إضافة المحاضرات قريباً من قِبل الإدارة'} />}
      {isStaff && <Btn title="إضافة محاضرة" icon="plus" onPress={() => go('addLecture')} />}
    </Screen>
  );
}

function AddLecture({ back, selectedSubject, selectedTeacher, setLectures, exams, pendingExamForLecture, setPendingExamForLecture, go }) {
  const [mode, setMode] = useState('youtube');
  const [ytUrl, setYtUrl] = useState('');
  const [fetchingYt, setFetchingYt] = useState(false);
  const [ytMeta, setYtMeta] = useState(null);
  const [manualTitle, setManualTitle] = useState('');
  const [videoAsset, setVideoAsset] = useState(null);
  const [handoutName, setHandoutName] = useState('');
  const [selectedExamId, setSelectedExamId] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (pendingExamForLecture?.id) {
      setSelectedExamId(pendingExamForLecture.id);
      setPendingExamForLecture(null);
    }
  }, [pendingExamForLecture]);

  const fetchYouTubeInfo = async (inputUrl) => {
    const clean = (inputUrl || ytUrl).trim();
    if (!clean) return Alert.alert('تنبيه', 'ضع رابط فيديو يوتيوب أولاً');
    setFetchingYt(true);
    try {
      const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(clean)}&format=json`);
      if (!res.ok) throw new Error('bad');
      const data = await res.json();
      setYtMeta({ title: data.title || 'محاضرة يوتيوب', thumbnail: data.thumbnail_url || null });
    } catch {
      Alert.alert('تعذر الاستخراج', 'تأكد من صحة الرابط أو اتصالك بالإنترنت');
    } finally {
      setFetchingYt(false);
    }
  };

  const pickVideoFile = async () => {
    const p = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!p.granted) return Alert.alert('نحتاج إذن الوصول إلى ملفات الفيديو');
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], quality: 0.9 });
    if (!r.canceled) setVideoAsset(r.assets[0]);
  };

  const saveLecture = async () => {
    const finalTitle = mode === 'youtube' ? ytMeta?.title?.trim() : manualTitle.trim();
    if (mode === 'youtube' && (!ytUrl.trim() || !finalTitle)) return Alert.alert('تنبيه', 'ضع رابط يوتيوب واضغط استخراج المعلومات أولاً');
    if (mode === 'manual' && (!finalTitle || !videoAsset)) return Alert.alert('تنبيه', 'اكتب عنوان المحاضرة واختر ملف الفيديو');

    setBusy(true);
    const { data, error } = await supabase.from('lectures').insert({
      subject_id: selectedSubject.id,
      teacher_id: selectedTeacher.id,
      title: finalTitle,
      source_type: mode,
      video_url: mode === 'youtube' ? ytUrl.trim() : videoAsset.uri,
      handout_name: handoutName.trim() || null,
      exam_id: selectedExamId || null,
    }).select().single();
    setBusy(false);
    if (error) return Alert.alert('خطأ', error.message);

    setLectures((prev) => [...prev, {
      id: data.id, subjectId: data.subject_id, teacherId: data.teacher_id, title: data.title,
      sourceType: data.source_type, videoUrl: data.video_url, handoutName: data.handout_name, examId: data.exam_id, dl: 0,
    }]);
    Alert.alert('تم النشر', `تمت إضافة المحاضرة "${data.title}"`);
    back();
  };

  return (
    <Screen>
      <Head title={`إضافة محاضرة · ${selectedTeacher?.name || ''}`} back={back} />
      <T s={15}>طريقة رفع المحاضرة</T>
      <Chips items={['رابط يوتيوب (تلقائي)', 'رفع يدوي من الجهاز']} value={mode === 'youtube' ? 'رابط يوتيوب (تلقائي)' : 'رفع يدوي من الجهاز'} onChange={(v) => setMode(v.startsWith('رابط') ? 'youtube' : 'manual')} />
      {mode === 'youtube' ? (
        <Card>
          <Field label="رابط فيديو يوتيوب" value={ytUrl} onChangeText={(v) => { setYtUrl(v); setYtMeta(null); }} placeholder="https://youtube.com/watch?v=..." autoCapitalize="none" />
          <Btn title={fetchingYt ? 'جارٍ الاستخراج...' : 'استخراج المعلومات ورفع تلقائي'} icon="download-cloud" kind="light" disabled={fetchingYt} onPress={() => fetchYouTubeInfo(ytUrl)} />
          {ytMeta && (
            <View style={{ marginTop: 10, backgroundColor: C.hi, borderRadius: 18, padding: 12 }}>
              {!!ytMeta.thumbnail && <Image source={{ uri: ytMeta.thumbnail }} style={{ width: '100%', height: 150, borderRadius: 14, marginBottom: 8 }} />}
              <T s={13} c={C.mute}>عنوان المحاضرة المستخرج تلقائياً:</T>
              <T s={16} w="800" style={{ marginTop: 2 }}>{ytMeta.title}</T>
            </View>
          )}
        </Card>
      ) : (
        <Card>
          <Field label="عنوان الفيديو / المحاضرة" value={manualTitle} onChangeText={setManualTitle} placeholder="اكتب عنوان المحاضرة..." />
          <View style={{ marginTop: 10 }}>
            <Btn title={videoAsset ? 'تم اختيار الفيديو (تغيير الفيديو)' : 'اختيار فيديو من الجهاز'} icon="video" kind="light" onPress={pickVideoFile} />
          </View>
        </Card>
      )}
      <Card>
        <T s={17} w="800" style={{ marginBottom: 6 }}>ملزمة وامتحان المحاضرة</T>
        <Field label="ملزمة المحاضرة (اسم أو رابط الملف)" value={handoutName} onChangeText={setHandoutName} placeholder="مثال: ملزمة الباب الأول.pdf" />
        <T s={14} style={{ marginTop: 10 }}>ربط امتحان ليحله الطالب</T>
        {exams.length > 0 && (
          <Chips
            items={['بدون امتحان', ...exams.map((e) => e.title)]}
            value={selectedExamId ? (exams.find((e) => e.id === selectedExamId)?.title || 'بدون امتحان') : 'بدون امتحان'}
            onChange={(label) => {
              if (label === 'بدون امتحان') setSelectedExamId(null);
              else { const f = exams.find((e) => e.title === label); if (f) setSelectedExamId(f.id); }
            }}
          />
        )}
        <Btn title="إنشاء امتحان جديد للمحاضرة" icon="clipboard" kind="light" onPress={() => { setPendingExamForLecture({ returnToAddLecture: true }); go('addExam'); }} />
      </Card>
      <Btn title={busy ? 'جارٍ النشر...' : 'نشر المحاضرة'} icon="check-circle" disabled={busy} onPress={saveLecture} />
    </Screen>
  );
}