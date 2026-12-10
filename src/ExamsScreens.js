import React, { useState, useEffect, useRef, useMemo } from 'react';
import { View, Pressable, Alert, Image } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { Feather as F } from '@expo/vector-icons';
import { C, shadow, Screen, T, Wave, Btn, Card, Field, Chips, Head, Empty } from './ui';
import { awardActivityPoints } from './gamification';

const EXAMS_STORAGE_KEY = '@al_darb_exams_v2';
const DRAFT_STORAGE_KEY = '@al_darb_exam_draft_v2';
const RESULTS_STORAGE_KEY = '@al_darb_exam_results_v2';

const QUESTION_TYPES = ['اختيار من متعدد', 'صح أو خطأ', 'إجابة قصيرة'];

const shuffleArray = (arr) => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const formatDuration = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};

const normalizeAnswerText = (val) =>
  String(val || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

const isUserAnswerCorrect = (q, userAns) => {
  if (!q) return false;
  if (q.type === 'اختيار من متعدد') {
    return typeof userAns === 'number' && userAns === q.correctOptionIndex;
  }
  if (q.type === 'صح أو خطأ') {
    return typeof userAns === 'boolean' && userAns === Boolean(q.correctBoolean);
  }
  if (q.type === 'إجابة قصيرة') {
    const expected = normalizeAnswerText(q.shortAnswer);
    const actual = normalizeAnswerText(userAns);
    return Boolean(expected) && actual === expected;
  }
  return false;
};

const formatUserAnswerDisplay = (q, userAns) => {
  if (userAns === undefined || userAns === null || String(userAns).trim() === '') {
    return 'لم يُجب';
  }
  if (q.type === 'اختيار من متعدد') {
    return q.options?.[userAns] || `خيار ${Number(userAns) + 1}`;
  }
  if (q.type === 'صح أو خطأ') {
    return userAns ? 'صح' : 'خطأ';
  }
  return String(userAns);
};

const formatCorrectAnswerDisplay = (q) => {
  if (q.type === 'اختيار من متعدد') {
    return q.options?.[q.correctOptionIndex] || `خيار ${Number(q.correctOptionIndex) + 1}`;
  }
  if (q.type === 'صح أو خطأ') {
    return q.correctBoolean ? 'صح' : 'خطأ';
  }
  return q.shortAnswer || 'غير محدد';
};

export function ExamsScreen({ back, exams, setExams, isStaff, go, user, setGamification, setCelebration }) {
  const [storedExams, setStoredExams] = useState([]);
  const [resultsHistory, setResultsHistory] = useState([]);

  const [activeExam, setActiveExam] = useState(null);
  const [sessionQuestions, setSessionQuestions] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [remainingSec, setRemainingSec] = useState(0);
  const [reviewMode, setReviewMode] = useState(false);

  const [latestResult, setLatestResult] = useState(null);

  const elapsedRef = useRef(0);
  const submittedRef = useRef(false);

  useEffect(() => {
    (async () => {
      try {
        const [rawExams, rawResults] = await Promise.all([
          AsyncStorage.getItem(EXAMS_STORAGE_KEY),
          AsyncStorage.getItem(RESULTS_STORAGE_KEY),
        ]);
        const parsedExams = rawExams ? JSON.parse(rawExams) : [];
        const parsedResults = rawResults ? JSON.parse(rawResults) : [];
        setStoredExams(parsedExams);
        setResultsHistory(parsedResults);
        if (parsedExams.length > 0 && setExams) {
          setExams((prev) => {
            const ids = new Set(prev.map((x) => x.id));
            return [...prev, ...parsedExams.filter((x) => !ids.has(x.id))];
          });
        }
      } catch {}
    })();
  }, []);

  const allExams = useMemo(() => {
    const map = new Map();
    (storedExams || []).forEach((e) => map.set(e.id, e));
    (exams || []).forEach((e) => {
      if (!map.has(e.id)) map.set(e.id, e);
    });
    return Array.from(map.values());
  }, [storedExams, exams]);

  const userAttemptsForExam = (examId) => {
    const uid = user?.uid || 'guest';
    return resultsHistory.filter((r) => r.examId === examId && r.userId === uid).length;
  };

  const startExam = (exam) => {
    const qs = Array.isArray(exam.questions) && exam.questions.length > 0
      ? exam.questions
      : (exam.qs || []).map((legacy, idx) => ({
          id: `legacy_${idx}`,
          type: 'اختيار من متعدد',
          text: legacy.q,
          points: 1,
          imageUri: null,
          options: legacy.o || [],
          correctOptionIndex: legacy.a || 0,
          correctBoolean: true,
          shortAnswer: '',
          explanation: '',
        }));

    if (!qs.length) {
      return Alert.alert('تنبيه', 'هذا الامتحان لا يحتوي على أسئلة بعد');
    }

    const maxAttempts = Number(exam.settings?.maxAttempts || 0);
    if (maxAttempts > 0 && userAttemptsForExam(exam.id) >= maxAttempts) {
      return Alert.alert('انتهت المحاولات', `الحد الأقصى للمحاولات المسموح بها هو ${maxAttempts}`);
    }

    const orderedQs = exam.settings?.shuffleQuestions ? shuffleArray(qs) : qs;
    const preparedQs = orderedQs.map((q) => {
      if (q.type === 'اختيار من متعدد' && exam.settings?.shuffleOptions && Array.isArray(q.options)) {
        const indexed = q.options.map((optText, idx) => ({ text: optText, isCorrect: idx === q.correctOptionIndex }));
        const shuffled = shuffleArray(indexed);
        return {
          ...q,
          options: shuffled.map((x) => x.text),
          correctOptionIndex: Math.max(0, shuffled.findIndex((x) => x.isCorrect)),
        };
      }
      return q;
    });

    const durationSec = Math.max(10, Number(exam.minutes || 30) * 60);
    submittedRef.current = false;
    elapsedRef.current = 0;

    setActiveExam(exam);
    setSessionQuestions(preparedQs);
    setCurrentIdx(0);
    setAnswers({});
    setRemainingSec(durationSec);
    setReviewMode(false);
    setLatestResult(null);
  };

  const submitExam = async (autoSubmitted = false) => {
    if (!activeExam || submittedRef.current) return;
    submittedRef.current = true;

    let earnedPoints = 0;
    let totalPoints = 0;
    let correctCount = 0;
    let wrongCount = 0;

    const breakdown = sessionQuestions.map((q) => {
      const pts = Number(q.points) > 0 ? Number(q.points) : 1;
      totalPoints += pts;
      const uAns = answers[q.id];
      const ok = isUserAnswerCorrect(q, uAns);
      if (ok) {
        earnedPoints += pts;
        correctCount += 1;
      } else {
        wrongCount += 1;
      }
      return {
        questionId: q.id,
        type: q.type,
        text: q.text,
        imageUri: q.imageUri || null,
        points: pts,
        isCorrect: ok,
        userAnswerDisplay: formatUserAnswerDisplay(q, uAns),
        correctAnswerDisplay: formatCorrectAnswerDisplay(q),
        explanation: q.explanation || '',
      };
    });

    const percentage = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 1000) / 10 : 0;
    const passMark = Number(activeExam.settings?.passMark ?? 50);
    const passed = percentage >= passMark;
    const resultId = `res_${Date.now()}`;

    const resultRecord = {
      id: resultId,
      examId: activeExam.id,
      examTitle: activeExam.title,
      subject: activeExam.subject,
      userId: user?.uid || 'guest',
      earnedPoints,
      totalPoints,
      percentage,
      correctCount,
      wrongCount,
      passed,
      passMark,
      timeSpentSec: Math.max(1, elapsedRef.current),
      autoSubmitted,
      showAnswers: activeExam.settings?.showAnswers !== false,
      showExplanations: activeExam.settings?.showExplanations !== false,
      breakdown,
      createdAt: new Date().toISOString(),
    };

    const updatedHistory = [resultRecord, ...resultsHistory];
    setResultsHistory(updatedHistory);
    setLatestResult(resultRecord);
    setActiveExam(null);

    try {
      await AsyncStorage.setItem(RESULTS_STORAGE_KEY, JSON.stringify(updatedHistory));
    } catch {}

    if (passed && user?.uid) {
      const gRes = await awardActivityPoints({
        userId: user.uid,
        sourceId: `${activeExam.id}_${resultId}`,
        activityType: 'exam',
        title: `امتحان: ${activeExam.title}`,
        scorePct: percentage,
      });
      if (setGamification && gRes?.state) setGamification(gRes.state);
      if (setCelebration && gRes?.celebration) setCelebration(gRes.celebration);
    }
  };

  useEffect(() => {
    if (!activeExam) return;
    const interval = setInterval(() => {
      elapsedRef.current += 1;
      setRemainingSec((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setTimeout(() => submitExam(true), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [activeExam?.id]);

  if (latestResult) {
    return (
      <Screen>
        <Head title="نتيجة الامتحان" back={() => setLatestResult(null)} />

        <Card style={{ padding: 20 }}>
          <T s={22} w="800" c={latestResult.passed ? C.green : C.red}>
            {latestResult.passed ? 'ناجح — أحسنت!' : 'لم تجتز درجة النجاح'}
          </T>
          <T s={14} c={C.mute} style={{ marginTop: 4 }}>
            {latestResult.examTitle} · {latestResult.subject} {latestResult.autoSubmitted ? '(سُلّم تلقائيًا لانتهاء الوقت)' : ''}
          </T>

          <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 16, gap: 10 }}>
            <View style={{ width: '47%', backgroundColor: C.hi, borderRadius: 18, padding: 12, alignItems: 'center' }}>
              <T s={22} w="900" c={C.p1}>{latestResult.earnedPoints} / {latestResult.totalPoints}</T>
              <T s={12} c={C.mute}>الدرجة النهائية</T>
            </View>
            <View style={{ width: '47%', backgroundColor: C.hi, borderRadius: 18, padding: 12, alignItems: 'center' }}>
              <T s={22} w="900" c={C.p1}>{latestResult.percentage}%</T>
              <T s={12} c={C.mute}>النسبة (النجاح {latestResult.passMark}%)</T>
            </View>
            <View style={{ width: '47%', backgroundColor: C.hi, borderRadius: 18, padding: 12, alignItems: 'center' }}>
              <T s={20} w="800" c={C.green}>{latestResult.correctCount} صحيح · {latestResult.wrongCount} خطأ</T>
              <T s={12} c={C.mute}>الإجابات</T>
            </View>
            <View style={{ width: '47%', backgroundColor: C.hi, borderRadius: 18, padding: 12, alignItems: 'center' }}>
              <T s={20} w="800" c={C.ink}>{formatDuration(latestResult.timeSpentSec)}</T>
              <T s={12} c={C.mute}>الوقت المستغرق</T>
            </View>
          </View>
        </Card>

        <T s={19} w="800" style={{ marginTop: 12, marginBottom: 6 }}>مراجعة الأسئلة</T>
        {latestResult.breakdown.map((item, idx) => (
          <Card key={item.questionId || idx}>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
              <T s={14} w="800" c={C.p1}>السؤال {idx + 1} ({item.points} درجة)</T>
              <T s={13} w="800" c={item.isCorrect ? C.green : C.red}>{item.isCorrect ? 'صحيحة' : 'خاطئة'}</T>
            </View>
            <T s={16} w="700" style={{ marginTop: 6 }}>{item.text}</T>
            {!!item.imageUri && (
              <Image source={{ uri: item.imageUri }} style={{ width: '100%', height: 150, borderRadius: 14, marginTop: 8 }} resizeMode="cover" />
            )}
            <T s={14} style={{ marginTop: 8 }}>إجابتك: {item.userAnswerDisplay}</T>
            {latestResult.showAnswers && (
              <T s={14} w="700" c={C.green} style={{ marginTop: 4 }}>الإجابة الصحيحة: {item.correctAnswerDisplay}</T>
            )}
            {latestResult.showExplanations && !!item.explanation && (
              <View style={{ backgroundColor: C.hi, borderRadius: 14, padding: 10, marginTop: 8 }}>
                <T s={12} w="800" c={C.p1}>التفسير:</T>
                <T s={13} c={C.ink} style={{ marginTop: 2 }}>{item.explanation}</T>
              </View>
            )}
          </Card>
        ))}

        <Btn title="العودة إلى الامتحانات" icon="check" onPress={() => setLatestResult(null)} />
      </Screen>
    );
  }

  if (activeExam) {
    const q = sessionQuestions[currentIdx];
    const progressPct = sessionQuestions.length > 0 ? Math.round(((currentIdx + 1) / sessionQuestions.length) * 100) : 0;

    return (
      <Screen>
        <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <View style={{ flex: 1 }}>
            <T s={22} w="800" numberOfLines={1}>{activeExam.title}</T>
            <T s={13} c={C.mute}>السؤال {currentIdx + 1} من {sessionQuestions.length} ({progressPct}%)</T>
          </View>
          <View style={[{ backgroundColor: C.hi, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16 }, shadow]}>
            <T s={16} w="900" c={remainingSec <= 60 ? C.red : C.p1}>{formatDuration(remainingSec)}</T>
          </View>
        </View>

        <View style={{ height: 10, backgroundColor: C.hi, borderRadius: 10, overflow: 'hidden', marginBottom: 12 }}>
          <View style={{ width: `${progressPct}%`, height: '100%', backgroundColor: C.p1, borderRadius: 10 }} />
        </View>

        {!reviewMode ? (
          <>
            <Card>
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', marginBottom: 6 }}>
                <T s={12} c={C.p1}>{q.type}</T>
                <T s={12} c={C.mute}>{q.points} درجة</T>
              </View>
              <T s={18} w="800">{q.text}</T>
              {!!q.imageUri && (
                <Image source={{ uri: q.imageUri }} style={{ width: '100%', height: 170, borderRadius: 16, marginTop: 10 }} resizeMode="cover" />
              )}
            </Card>

            {q.type === 'اختيار من متعدد' && (q.options || []).map((opt, idx) => {
              const selected = answers[q.id] === idx;
              return (
                <Wave
                  key={idx}
                  onPress={() => setAnswers((prev) => ({ ...prev, [q.id]: idx }))}
                  style={[{ padding: 15, borderRadius: 20, marginVertical: 5, backgroundColor: selected ? C.p1 : C.hi, flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }, shadow]}
                >
                  <F name={selected ? 'check-circle' : 'circle'} size={20} color={selected ? '#fff' : C.p1} />
                  <T w="700" c={selected ? '#fff' : C.ink} style={{ flex: 1 }}>{opt || `الخيار ${idx + 1}`}</T>
                </Wave>
              );
            })}

            {q.type === 'صح أو خطأ' && [true, false].map((val) => {
              const selected = answers[q.id] === val;
              return (
                <Wave
                  key={String(val)}
                  onPress={() => setAnswers((prev) => ({ ...prev, [q.id]: val }))}
                  style={[{ padding: 15, borderRadius: 20, marginVertical: 5, backgroundColor: selected ? C.p1 : C.hi, flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }, shadow]}
                >
                  <F name={selected ? 'check-circle' : 'circle'} size={20} color={selected ? '#fff' : C.p1} />
                  <T w="700" c={selected ? '#fff' : C.ink}>{val ? 'صح' : 'خطأ'}</T>
                </Wave>
              );
            })}

            {q.type === 'إجابة قصيرة' && (
              <Card>
                <Field
                  label="اكتب إجابتك"
                  value={answers[q.id] || ''}
                  onChangeText={(txt) => setAnswers((prev) => ({ ...prev, [q.id]: txt }))}
                  placeholder="أدخل الإجابة هنا..."
                />
              </Card>
            )}

            <View style={{ flexDirection: 'row-reverse', gap: 10, marginTop: 10 }}>
              <View style={{ flex: 1 }}>
                <Btn
                  title="السابق"
                  icon="chevron-right"
                  kind="light"
                  disabled={currentIdx === 0}
                  onPress={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Btn
                  title={currentIdx + 1 === sessionQuestions.length ? 'مراجعة الأسئلة' : 'التالي'}
                  icon="chevron-left"
                  onPress={() => {
                    if (currentIdx + 1 < sessionQuestions.length) setCurrentIdx((i) => i + 1);
                    else setReviewMode(true);
                  }}
                />
              </View>
            </View>

            <Btn title="مراجعة قبل التسليم" icon="eye" kind="light" onPress={() => setReviewMode(true)} />
            <Btn title="تسليم الامتحان" icon="check-circle" onPress={() => submitExam(false)} />
          </>
        ) : (
          <>
            <T s={19} w="800" style={{ marginBottom: 6 }}>مراجعة الأسئلة قبل التسليم</T>
            {sessionQuestions.map((item, idx) => {
              const answered = answers[item.id] !== undefined && answers[item.id] !== null && String(answers[item.id]).trim() !== '';
              return (
                <Wave
                  key={item.id}
                  onPress={() => { setCurrentIdx(idx); setReviewMode(false); }}
                >
                  <Card style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View style={{ flex: 1 }}>
                      <T s={15} w="800">س{idx + 1}: {item.text || 'بدون نص'}</T>
                      <T s={12} c={answered ? C.green : C.red} style={{ marginTop: 4 }}>
                        {answered ? `تمت الإجابة: ${formatUserAnswerDisplay(item, answers[item.id])}` : 'لم تتم الإجابة بعد'}
                      </T>
                    </View>
                    <F name="edit-2" size={18} color={C.p1} />
                  </Card>
                </Wave>
              );
            })}
            <Btn title="العودة للأسئلة" icon="arrow-right" kind="light" onPress={() => setReviewMode(false)} />
            <Btn title="تسليم الامتحان نهائيًا" icon="check-circle" onPress={() => submitExam(false)} />
          </>
        )}
      </Screen>
    );
  }

  return (
    <Screen>
      <Head title="الامتحانات" back={back} />

      {allExams.map((e) => {
        const qList = e.questions || e.qs || [];
        const totalPts = Array.isArray(e.questions)
          ? e.questions.reduce((acc, q) => acc + (Number(q.points) > 0 ? Number(q.points) : 1), 0)
          : qList.length;
        const attempts = userAttemptsForExam(e.id);
        const maxAttempts = Number(e.settings?.maxAttempts || 0);

        return (
          <Card key={e.id}>
            <T s={18} w="800">{e.title}</T>
            <T s={13} c={C.mute} style={{ marginTop: 2 }}>
              {e.subject} · {e.minutes} دقيقة · {qList.length} أسئلة · {totalPts} درجة
            </T>
            {maxAttempts > 0 && (
              <T s={12} c={C.p1} style={{ marginTop: 4 }}>
                المحاولات: {attempts} / {maxAttempts}
              </T>
            )}
            <Btn title="ابدأ الامتحان" icon="play" onPress={() => startExam(e)} />
          </Card>
        );
      })}

      {!allExams.length && <Empty text="لا توجد امتحانات بعد" sub={isStaff ? 'اضغط زر إضافة امتحان لإنشاء امتحان تفاعلي' : 'سيتم إضافة الامتحانات قريبًا'} />}
      {isStaff && <Btn title="إضافة امتحان" icon="plus" onPress={() => go('addExam')} />}
    </Screen>
  );
}

export function AddExamScreen({ back, selectedSubject, setExams, pendingExamForLecture, setPendingExamForLecture, isStaff }) {
  if (!isStaff) return null;

  const [subject, setSubject] = useState(selectedSubject?.name || '');
  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState('30');

  const [questions, setQuestions] = useState([]);
  const [editingQuestionId, setEditingQuestionId] = useState(null);

  const [qType, setQType] = useState('اختيار من متعدد');
  const [qText, setQText] = useState('');
  const [qPoints, setQPoints] = useState('5');
  const [qImage, setQImage] = useState(null);
  const [qOptions, setQOptions] = useState(['', '', '', '']);
  const [qCorrectIdx, setQCorrectIdx] = useState(0);
  const [qBool, setQBool] = useState(true);
  const [qShortAnswer, setQShortAnswer] = useState('');
  const [qExplanation, setQExplanation] = useState('');

  const [passMark, setPassMark] = useState('50');
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [maxAttempts, setMaxAttempts] = useState('0');
  const [showAnswers, setShowAnswers] = useState(true);
  const [showExplanations, setShowExplanations] = useState(true);

  const [draftLoaded, setDraftLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(DRAFT_STORAGE_KEY);
        if (raw) {
          const d = JSON.parse(raw);
          if (typeof d.subject === 'string' && d.subject.trim()) setSubject(d.subject);
          if (d.title) setTitle(d.title);
          if (d.minutes !== undefined) setMinutes(String(d.minutes));
          if (Array.isArray(d.questions)) setQuestions(d.questions);
          if (d.settings) {
            if (d.settings.passMark !== undefined) setPassMark(String(d.settings.passMark));
            setShuffleQuestions(Boolean(d.settings.shuffleQuestions));
            setShuffleOptions(Boolean(d.settings.shuffleOptions));
            if (d.settings.maxAttempts !== undefined) setMaxAttempts(String(d.settings.maxAttempts));
            setShowAnswers(d.settings.showAnswers !== false);
            setShowExplanations(d.settings.showExplanations !== false);
          }
        }
      } catch {}
      setDraftLoaded(true);
    })();
  }, []);

  useEffect(() => {
    if (!draftLoaded) return;
    const payload = {
      subject,
      title,
      minutes,
      questions,
      settings: {
        passMark,
        shuffleQuestions,
        shuffleOptions,
        maxAttempts,
        showAnswers,
        showExplanations,
      },
    };
    AsyncStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload)).catch(() => {});
  }, [draftLoaded, subject, title, minutes, questions, passMark, shuffleQuestions, shuffleOptions, maxAttempts, showAnswers, showExplanations]);

  const resetQuestionEditor = () => {
    setEditingQuestionId(null);
    setQType('اختيار من متعدد');
    setQText('');
    setQPoints('5');
    setQImage(null);
    setQOptions(['', '', '', '']);
    setQCorrectIdx(0);
    setQBool(true);
    setQShortAnswer('');
    setQExplanation('');
  };

  const pickQuestionImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert('تنبيه', 'نحتاج إذن الوصول إلى الصور لإرفاق صورة بالسؤال');
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.85,
    });
    if (!res.canceled && res.assets?.[0]?.uri) {
      setQImage(res.assets[0].uri);
    }
  };

  const addOptionField = () => setQOptions((prev) => [...prev, '']);

  const removeOptionField = (idx) => {
    if (qOptions.length <= 2) {
      return Alert.alert('تنبيه', 'يجب أن يحتوي سؤال الاختيار من متعدد على خيارين على الأقل');
    }
    const next = qOptions.filter((_, i) => i !== idx);
    setQOptions(next);
    if (qCorrectIdx === idx) setQCorrectIdx(0);
    else if (qCorrectIdx > idx) setQCorrectIdx((c) => Math.max(0, c - 1));
  };

  const validateAndBuildQuestion = () => {
    const cleanText = qText.trim();
    const pts = Number(qPoints);
    if (!cleanText) {
      Alert.alert('تنبيه', 'اكتب نص السؤال أولاً');
      return null;
    }
    if (!pts || pts <= 0) {
      Alert.alert('تنبيه', 'حدد درجة صحيحة أكبر من صفر للسؤال');
      return null;
    }

    if (qType === 'اختيار من متعدد') {
      const cleanedOpts = qOptions.map((o) => o.trim());
      if (cleanedOpts.length < 2 || cleanedOpts.some((o) => !o)) {
        Alert.alert('تنبيه', 'أكمل جميع خيارات الإجابة (خياران على الأقل)');
        return null;
      }
      return {
        id: editingQuestionId || `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: qType,
        text: cleanText,
        points: pts,
        imageUri: qImage || null,
        options: cleanedOpts,
        correctOptionIndex: qCorrectIdx,
        correctBoolean: true,
        shortAnswer: '',
        explanation: qExplanation.trim(),
      };
    }

    if (qType === 'صح أو خطأ') {
      return {
        id: editingQuestionId || `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: qType,
        text: cleanText,
        points: pts,
        imageUri: qImage || null,
        options: ['صح', 'خطأ'],
        correctOptionIndex: qBool ? 0 : 1,
        correctBoolean: Boolean(qBool),
        shortAnswer: '',
        explanation: qExplanation.trim(),
      };
    }

    const cleanShort = qShortAnswer.trim();
    if (!cleanShort) {
      Alert.alert('تنبيه', 'اكتب الإجابة الصحيحة المعتمدة لسؤال الإجابة القصيرة');
      return null;
    }

    return {
      id: editingQuestionId || `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: qType,
      text: cleanText,
      points: pts,
      imageUri: qImage || null,
      options: [],
      correctOptionIndex: 0,
      correctBoolean: true,
      shortAnswer: cleanShort,
      explanation: qExplanation.trim(),
    };
  };

  const handleSaveQuestion = () => {
    const built = validateAndBuildQuestion();
    if (!built) return;
    if (editingQuestionId) {
      setQuestions((prev) => prev.map((item) => (item.id === editingQuestionId ? built : item)));
      Alert.alert('تم التحديث', 'تم تحديث السؤال وحفظه في المسودة تلقائيًا');
    } else {
      setQuestions((prev) => [...prev, built]);
      Alert.alert('تمت الإضافة', 'تمت إضافة السؤال إلى الامتحان');
    }
    resetQuestionEditor();
  };

  const startEditQuestion = (item) => {
    setEditingQuestionId(item.id);
    setQType(item.type);
    setQText(item.text);
    setQPoints(String(item.points || 5));
    setQImage(item.imageUri || null);
    setQOptions(item.type === 'اختيار من متعدد' && item.options?.length ? item.options : ['', '', '', '']);
    setQCorrectIdx(item.correctOptionIndex || 0);
    setQBool(Boolean(item.correctBoolean));
    setQShortAnswer(item.shortAnswer || '');
    setQExplanation(item.explanation || '');
  };

  const deleteQuestion = (id) => {
    setQuestions((prev) => prev.filter((item) => item.id !== id));
    if (editingQuestionId === id) resetQuestionEditor();
  };

  const moveQuestion = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const totalQuestionsPoints = useMemo(
    () => questions.reduce((sum, q) => sum + (Number(q.points) > 0 ? Number(q.points) : 0), 0),
    [questions]
  );

  const handleCreateExam = async () => {
    const cleanSubject = subject.trim();
    const cleanTitle = title.trim();
    const mins = Number(minutes);
    const pass = Number(passMark);
    const attempts = Number(maxAttempts);

    if (!cleanSubject || !cleanTitle) {
      return Alert.alert('بيانات ناقصة', 'اكتب اسم المادة واكتب اسم الامتحان');
    }
    if (!mins || mins <= 0) {
      return Alert.alert('مدة غير صحيحة', 'أدخل مدة الامتحان بالدقائق (أكبر من 0)');
    }
    if (!questions.length) {
      return Alert.alert('لا توجد أسئلة', 'يجب إضافة سؤال واحد على الأقل قبل إنشاء الامتحان');
    }

    const newExam = {
      id: `exam_${Date.now()}`,
      subject: cleanSubject,
      title: cleanTitle,
      minutes: mins,
      questions,
      settings: {
        passMark: isNaN(pass) ? 50 : Math.min(100, Math.max(0, pass)),
        shuffleQuestions,
        shuffleOptions,
        maxAttempts: isNaN(attempts) ? 0 : Math.max(0, attempts),
        showAnswers,
        showExplanations,
      },
      qs: questions.map((item) => ({
        q: item.text,
        o: item.type === 'صح أو خطأ' ? ['صح', 'خطأ'] : (item.options || []),
        a: item.correctOptionIndex || 0,
      })),
      createdAt: new Date().toISOString(),
    };

    try {
      const raw = await AsyncStorage.getItem(EXAMS_STORAGE_KEY);
      const list = raw ? JSON.parse(raw) : [];
      await AsyncStorage.setItem(EXAMS_STORAGE_KEY, JSON.stringify([newExam, ...list]));
      await AsyncStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {}

    setExams((prev) => [newExam, ...prev]);
    if (pendingExamForLecture?.returnToAddLecture) {
      setPendingExamForLecture(newExam);
    }

    Alert.alert('تم إنشاء الامتحان', `تم حفظ "${cleanTitle}" (${questions.length} أسئلة · ${totalQuestionsPoints} درجة) بنجاح`);
    back();
  };

  const ToggleRow = ({ label, value, onToggle }) => (
    <Pressable
      onPress={onToggle}
      style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(16,14,69,0.08)' }}
    >
      <T s={15} w="700" style={{ flex: 1 }}>{label}</T>
      <F name={value ? 'check-square' : 'square'} size={22} color={value ? C.p1 : C.mute} />
    </Pressable>
  );

  return (
    <Screen>
      <Head title="إنشاء امتحان" back={back} />

      <Card>
        <T s={18} w="800">بيانات الامتحان</T>
        <Field label="اسم المادة" value={subject} onChangeText={setSubject} placeholder="اكتب اسم المادة..." />
        <Field label="اسم الامتحان" value={title} onChangeText={setTitle} placeholder="مثال: اختبار الفصل الأول" />
        <Field label="مدة الامتحان (بالدقائق)" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" placeholder="30" />
      </Card>

      <Card>
        <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
          <T s={18} w="800">{editingQuestionId ? 'تعديل سؤال' : 'إعداد سؤال جديد'}</T>
          {editingQuestionId && (
            <Pressable onPress={resetQuestionEditor}>
              <T s={13} c={C.red}>إلغاء التعديل</T>
            </Pressable>
          )}
        </View>

        <T s={14} style={{ marginTop: 10 }}>نوع السؤال</T>
        <Chips
          items={QUESTION_TYPES}
          value={qType}
          onChange={(t) => {
            setQType(t);
            if (t === 'اختيار من متعدد' && qOptions.length < 2) {
              setQOptions(['', '', '', '']);
              setQCorrectIdx(0);
            }
          }}
        />

        <Field label="نص السؤال" value={qText} onChangeText={setQText} placeholder="اكتب نص السؤال..." multiline numberOfLines={2} />
        <Field label="درجة السؤال" value={qPoints} onChangeText={setQPoints} keyboardType="number-pad" placeholder="5" />

        <T s={14} style={{ marginTop: 12, marginBottom: 4 }}>صورة السؤال (اختياري)</T>
        <Btn title={qImage ? 'تغيير صورة السؤال' : 'إرفاق صورة بالسؤال'} icon="image" kind="light" onPress={pickQuestionImage} />
        {!!qImage && (
          <View style={{ marginTop: 6 }}>
            <Image source={{ uri: qImage }} style={{ width: '100%', height: 150, borderRadius: 16 }} resizeMode="cover" />
            <Pressable onPress={() => setQImage(null)} style={{ marginTop: 6 }}>
              <T s={12} c={C.red}>إزالة الصورة</T>
            </Pressable>
          </View>
        )}

        {qType === 'اختيار من متعدد' && (
          <View style={{ marginTop: 10 }}>
            <T s={14}>الخيارات (اضغط الدائرة لتحديد الإجابة الصحيحة)</T>
            {qOptions.map((opt, idx) => (
              <View key={idx} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Field value={opt} placeholder={`الخيار ${idx + 1}`} onChangeText={(val) => setQOptions((prev) => prev.map((x, j) => (j === idx ? val : x)))} />
                </View>
                <Pressable onPress={() => setQCorrectIdx(idx)} style={{ marginTop: 10 }}>
                  <F name={qCorrectIdx === idx ? 'check-circle' : 'circle'} size={24} color={qCorrectIdx === idx ? C.green : C.mute} />
                </Pressable>
                <Pressable onPress={() => removeOptionField(idx)} style={{ marginTop: 10 }}>
                  <F name="trash-2" size={20} color={C.red} />
                </Pressable>
              </View>
            ))}
            <Btn title="إضافة خيار" icon="plus" kind="light" onPress={addOptionField} />
          </View>
        )}

        {qType === 'صح أو خطأ' && (
          <View style={{ marginTop: 10 }}>
            <T s={14}>الإجابة الصحيحة</T>
            <Chips items={['صح', 'خطأ']} value={qBool ? 'صح' : 'خطأ'} onChange={(label) => setQBool(label === 'صح')} />
          </View>
        )}

        {qType === 'إجابة قصيرة' && (
          <Field label="الإجابة الصحيحة المعتمدة" value={qShortAnswer} onChangeText={setQShortAnswer} placeholder="اكتب الإجابة الصحيحة..." />
        )}

        <Field label="تفسير الإجابة (اختياري)" value={qExplanation} onChangeText={setQExplanation} placeholder="اشرح سبب صحة الإجابة..." multiline numberOfLines={2} />

        <View style={{ marginTop: 10 }}>
          <Btn title={editingQuestionId ? 'حفظ تعديل السؤال' : 'إضافة سؤال جديد'} icon={editingQuestionId ? 'check' : 'plus-circle'} onPress={handleSaveQuestion} />
        </View>
      </Card>

      <Card>
        <T s={18} w="800">الأسئلة المضافة ({questions.length})</T>
        <T s={13} c={C.p1} style={{ marginTop: 2, marginBottom: 8 }}>
          مجموع الدرجات: {totalQuestionsPoints} · الحفظ التلقائي مفعّل
        </T>

        {questions.map((item, idx) => (
          <View key={item.id} style={{ backgroundColor: C.hi, borderRadius: 18, padding: 12, marginVertical: 6 }}>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
              <T s={15} w="800" style={{ flex: 1 }} numberOfLines={2}>
                {idx + 1}. {item.text}
              </T>
              <T s={12} c={C.p1}>{item.points} د</T>
            </View>
            <T s={12} c={C.mute} style={{ marginTop: 2 }}>
              {item.type} · الصحيحة: {formatCorrectAnswerDisplay(item)}
            </T>

            <View style={{ flexDirection: 'row-reverse', gap: 14, marginTop: 8 }}>
              <Pressable onPress={() => startEditQuestion(item)} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 4 }}>
                <F name="edit-2" size={15} color={C.p1} />
                <T s={12} c={C.p1}>تعديل</T>
              </Pressable>
              <Pressable onPress={() => moveQuestion(idx, -1)} disabled={idx === 0} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 4, opacity: idx === 0 ? 0.4 : 1 }}>
                <F name="arrow-up" size={15} color={C.ink} />
                <T s={12}>أعلى</T>
              </Pressable>
              <Pressable onPress={() => moveQuestion(idx, 1)} disabled={idx === questions.length - 1} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 4, opacity: idx === questions.length - 1 ? 0.4 : 1 }}>
                <F name="arrow-down" size={15} color={C.ink} />
                <T s={12}>أسفل</T>
              </Pressable>
              <Pressable onPress={() => deleteQuestion(item.id)} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 4 }}>
                <F name="trash-2" size={15} color={C.red} />
                <T s={12} c={C.red}>حذف</T>
              </Pressable>
            </View>
          </View>
        ))}

        {!questions.length && <Empty text="لم تتم إضافة أسئلة بعد" sub="أضف سؤالًا من القسم بالأعلى ليظهر هنا" />}
      </Card>

      <Card>
        <T s={18} w="800">إعدادات الامتحان</T>
        <Field label="درجة النجاح (%)" value={passMark} onChangeText={setPassMark} keyboardType="number-pad" placeholder="50" />
        <Field label="عدد المحاولات المسموح بها (0 = غير محدود)" value={maxAttempts} onChangeText={setMaxAttempts} keyboardType="number-pad" placeholder="0" />

        <View style={{ marginTop: 8 }}>
          <ToggleRow label="خلط ترتيب الأسئلة" value={shuffleQuestions} onToggle={() => setShuffleQuestions((v) => !v)} />
          <ToggleRow label="خلط خيارات الإجابة" value={shuffleOptions} onToggle={() => setShuffleOptions((v) => !v)} />
          <ToggleRow label="إظهار الإجابات الصحيحة بعد الانتهاء" value={showAnswers} onToggle={() => setShowAnswers((v) => !v)} />
          <ToggleRow label="إظهار تفسير الإجابات" value={showExplanations} onToggle={() => setShowExplanations((v) => !v)} />
        </View>
      </Card>

      <Btn title="إنشاء الامتحان" icon="check-circle" onPress={handleCreateExam} />
    </Screen>
  );
}