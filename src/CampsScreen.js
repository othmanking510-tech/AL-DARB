import React, { useState, useEffect, useRef } from 'react';
import { View, Pressable, Alert } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { C, shadow, Screen, T, Wave, Btn, Card, Field, Chips, Head, Empty } from './ui';
import { awardActivityPoints } from './gamification';

const LEVELS = ['عادي', 'متوسط', 'مكثف'];

const formatSec = (totalSec) => {
  const safe = Math.max(0, Math.floor(totalSec || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const formatDateLabel = (iso) => {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
};

export default function CampsScreen({ back, setStats, user, setGamification, setCelebration }) {
  const [viewMode, setViewMode] = useState('setup'); // 'setup' | 'active' | 'summary' | 'history'

  const [campName, setCampName] = useState('');
  const [taskText, setTaskText] = useState('');
  const [hoursInput, setHoursInput] = useState('0');
  const [minutesInput, setMinutesInput] = useState('25');
  const [secondsInput, setSecondsInput] = useState('0');
  const [level, setLevel] = useState(null);

  const [session, setSession] = useState(null);
  const [leftSec, setLeftSec] = useState(0);
  const [paused, setPaused] = useState(false);
  const elapsedSecRef = useRef(0);

  const [lastResult, setLastResult] = useState(null);
  const [completionPct, setCompletionPct] = useState(100);
  const [history, setHistory] = useState([]);

  const getPlannedSeconds = () => {
    const h = Math.max(0, parseInt(hoursInput || '0', 10) || 0);
    const m = Math.max(0, parseInt(minutesInput || '0', 10) || 0);
    const s = Math.max(0, parseInt(secondsInput || '0', 10) || 0);
    return h * 3600 + m * 60 + s;
  };

  const finalizeCamp = async (status) => {
    if (!session) return;
    const actualSec = Math.min(session.plannedSec, Math.max(1, elapsedSecRef.current));
    const finishedAt = new Date().toISOString();
    const recordId = `camp_${Date.now()}`;
    const record = {
      id: recordId,
      name: session.name,
      task: session.task,
      level: session.level,
      plannedSec: session.plannedSec,
      actualSec,
      status,
      createdAt: finishedAt,
      completionPct: status === 'مكتمل' ? 100 : 50,
    };

    setHistory((prev) => [record, ...prev]);
    setLastResult(record);
    setCompletionPct(record.completionPct);
    setStats((x) => ({
      ...x,
      camps: x.camps + 1,
      focusSec: (x.focusSec || 0) + actualSec,
    }));

    if (status === 'مكتمل' && user?.uid) {
      const res = await awardActivityPoints({
        userId: user.uid,
        sourceId: recordId,
        activityType: 'camp',
        title: `معسكر: ${session.name}`,
        durationSec: actualSec,
      });
      if (setGamification && res?.state) setGamification(res.state);
      if (setCelebration && res?.celebration) setCelebration(res.celebration);
    }

    setPaused(false);
    setViewMode('summary');
  };

  useEffect(() => {
    if (viewMode !== 'active' || paused || !session) return;
    const timer = setInterval(() => {
      elapsedSecRef.current += 1;
      setLeftSec((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setTimeout(() => finalizeCamp('مكتمل'), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [viewMode, paused, session]);

  const startCamp = () => {
    const cleanName = campName.trim();
    const cleanTask = taskText.trim();
    const totalSec = getPlannedSeconds();

    if (!cleanName) return Alert.alert('تنبيه', 'اكتب اسم المعسكر أولاً');
    if (!cleanTask) return Alert.alert('تنبيه', 'اكتب المهمة أو الهدف المطلوب إنجازه');
    if (totalSec <= 0) return Alert.alert('تنبيه', 'حدد مدة صحيحة أكبر من صفر ثانية');

    elapsedSecRef.current = 0;
    setSession({
      name: cleanName,
      task: cleanTask,
      level: level || null,
      plannedSec: totalSec,
    });
    setLeftSec(totalSec);
    setPaused(false);
    setViewMode('active');
  };

  const updateCompletionRate = (pct) => {
    setCompletionPct(pct);
    if (!lastResult) return;
    setLastResult((prev) => (prev ? { ...prev, completionPct: pct } : prev));
    setHistory((prev) => prev.map((item, idx) => (idx === 0 ? { ...item, completionPct: pct } : item)));
  };

  const restartSameCamp = () => {
    if (!lastResult) return setViewMode('setup');
    elapsedSecRef.current = 0;
    setSession({
      name: lastResult.name,
      task: lastResult.task,
      level: lastResult.level,
      plannedSec: lastResult.plannedSec,
    });
    setLeftSec(lastResult.plannedSec);
    setPaused(false);
    setViewMode('active');
  };

  const createNewCamp = () => {
    setCampName('');
    setTaskText('');
    setHoursInput('0');
    setMinutesInput('25');
    setSecondsInput('0');
    setLevel(null);
    setSession(null);
    setLastResult(null);
    setViewMode('setup');
  };

  if (viewMode === 'active' && session) {
    return (
      <ActiveCampScreen
        session={session}
        leftSec={leftSec}
        paused={paused}
        onPause={() => setPaused(true)}
        onResume={() => setPaused(false)}
        onFinish={() => finalizeCamp('منتهٍ يدويًا')}
      />
    );
  }

  if (viewMode === 'summary' && lastResult) {
    const pctOptions = [25, 50, 75, 100];
    return (
      <Screen>
        <Head title="انتهى المعسكر" back={() => setViewMode('setup')} />
        <Card style={{ padding: 20 }}>
          <T s={22} w="800" c={C.p1}>
            {lastResult.status === 'مكتمل' ? 'أحسنت! أتممت المعسكر بنجاح' : 'تم إنهاء المعسكر'}
          </T>
          <T s={14} c={C.mute} style={{ marginTop: 4 }}>
            الحالة: {lastResult.status} {lastResult.level ? `· مستوى: ${lastResult.level}` : ''}
          </T>

          <View style={{ marginTop: 14, gap: 6 }}>
            <T s={15} w="800">المعسكر: {lastResult.name}</T>
            <T s={15} w="500" c={C.ink}>المهمة: {lastResult.task}</T>
            <T s={14} c={C.mute}>المدة المحددة: {formatSec(lastResult.plannedSec)}</T>
            <T s={14} c={C.p1} w="700">المدة الفعلية: {formatSec(lastResult.actualSec)}</T>
          </View>

          <T s={15} w="700" style={{ marginTop: 16 }}>نسبة إنجاز المهمة: {completionPct}%</T>
          <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            {pctOptions.map((p) => (
              <Wave
                key={p}
                onPress={() => updateCompletionRate(p)}
                style={[{ paddingVertical: 10, paddingHorizontal: 16, borderRadius: 16, backgroundColor: completionPct === p ? C.p1 : C.hi }, shadow]}
              >
                <T w="700" c={completionPct === p ? '#fff' : C.ink}>{p}%</T>
              </Wave>
            ))}
          </View>
        </Card>

        <Btn title="إعادة المعسكر" icon="rotate-ccw" onPress={restartSameCamp} />
        <Btn title="إنشاء معسكر جديد" icon="plus" kind="light" onPress={createNewCamp} />
        <Btn title="سجل المعسكرات" icon="clock" kind="light" onPress={() => setViewMode('history')} />
      </Screen>
    );
  }

  if (viewMode === 'history') {
    const totalFocusSec = history.reduce((acc, item) => acc + (item.actualSec || 0), 0);
    return (
      <Screen>
        <Head title="سجل المعسكرات" back={() => setViewMode('setup')} />

        <Card style={{ flexDirection: 'row-reverse', justifyContent: 'space-around' }}>
          <View style={{ alignItems: 'center' }}>
            <T s={26} w="900" c={C.p1}>{history.length}</T>
            <T s={13} c={C.mute}>عدد المعسكرات</T>
          </View>
          <View style={{ alignItems: 'center' }}>
            <T s={22} w="900" c={C.p1}>{formatSec(totalFocusSec)}</T>
            <T s={13} c={C.mute}>إجمالي وقت التركيز</T>
          </View>
        </Card>

        {history.map((item) => (
          <Card key={item.id}>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
              <T s={18} w="800">{item.name}</T>
              <T s={12} w="700" c={item.status === 'مكتمل' ? C.green : C.red}>{item.status}</T>
            </View>
            <T s={14} c={C.ink} style={{ marginTop: 6 }}>{item.task}</T>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', marginTop: 10 }}>
              <T s={12} c={C.p1}>المدة الفعلية: {formatSec(item.actualSec)}</T>
              <T s={12} c={C.mute}>الإنجاز: {item.completionPct}%</T>
            </View>
            <T s={12} c={C.mute} style={{ marginTop: 4 }}>
              التاريخ: {formatDateLabel(item.createdAt)} {item.level ? `· ${item.level}` : ''}
            </T>
          </Card>
        ))}

        {!history.length && <Empty text="لا توجد معسكرات سابقة بعد" sub="ابدأ أول معسكر ليظهر هنا مع إحصائياته" />}
      </Screen>
    );
  }

  return (
    <Screen>
      <Head title="المعسكرات" back={back} />

      <Card>
        <Field
          label="1. اسم المعسكر"
          value={campName}
          onChangeText={setCampName}
          placeholder="مثال: معسكر مراجعة الوحدة الثانية"
        />

        <Field
          label="2. المهمة أو الهدف"
          value={taskText}
          onChangeText={setTaskText}
          placeholder="اكتب ما تريد إنجازه خلال هذا المعسكر..."
          multiline
          numberOfLines={3}
          style={{ minHeight: 84, textAlignVertical: 'top' }}
        />

        <T s={15} style={{ marginTop: 14, marginBottom: 4 }}>3. تحديد الوقت يدويًا</T>
        <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="ساعات" value={hoursInput} onChangeText={setHoursInput} keyboardType="number-pad" placeholder="0" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="دقائق" value={minutesInput} onChangeText={setMinutesInput} keyboardType="number-pad" placeholder="25" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="ثواني" value={secondsInput} onChangeText={setSecondsInput} keyboardType="number-pad" placeholder="0" />
          </View>
        </View>

        <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
          <T s={15}>4. مستوى التحدي (اختياري)</T>
          {level && (
            <Pressable onPress={() => setLevel(null)}>
              <T s={12} c={C.mute}>إلغاء التحديد</T>
            </Pressable>
          )}
        </View>
        <Chips
          items={LEVELS}
          value={level}
          onChange={(val) => setLevel((prev) => (prev === val ? null : val))}
        />
      </Card>

      <Btn title="بدء المعسكر" icon="play" onPress={startCamp} />
      <Btn title={`سجل المعسكرات (${history.length})`} icon="list" kind="light" onPress={() => setViewMode('history')} />
    </Screen>
  );
}

function ActiveCampScreen({ session, leftSec, paused, onPause, onResume, onFinish }) {
  useKeepAwake();

  return (
    <Screen scroll={false}>
      <View style={{ flex: 1, padding: 24, maxWidth: 480, width: '100%', alignSelf: 'center', justifyContent: 'center', alignItems: 'center' }}>
        <T s={24} w="800" style={{ textAlign: 'center' }}>{session.name}</T>
        <T s={15} w="500" c={C.mute} style={{ textAlign: 'center', marginTop: 6, marginBottom: 24 }}>
          {session.task}
        </T>

        <View style={[{ backgroundColor: C.hi, borderRadius: 34, paddingVertical: 28, paddingHorizontal: 32, alignItems: 'center', width: '100%' }, shadow]}>
          <T s={13} c={paused ? C.red : C.p1} style={{ textAlign: 'center', marginBottom: 6 }}>
            {paused ? 'متوقف مؤقتًا' : 'وقت التركيز المتبقي'}
          </T>
          <T s={68} w="900" c={C.p1} style={{ textAlign: 'center' }}>
            {formatSec(leftSec)}
          </T>
        </View>

        <View style={{ width: '100%', marginTop: 28, gap: 6 }}>
          {paused ? (
            <Btn title="استكمال" icon="play" onPress={onResume} />
          ) : (
            <Btn title="إيقاف مؤقت" icon="pause" kind="light" onPress={onPause} />
          )}
          <Btn title="إنهاء المعسكر" icon="square" kind="red" onPress={onFinish} />
        </View>
      </View>
    </Screen>
  );
}