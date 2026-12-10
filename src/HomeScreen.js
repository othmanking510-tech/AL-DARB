import React from 'react';
import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather as F } from '@expo/vector-icons';
import { C, shadow, Screen, T, Wave, Rise } from './ui';

export default function HomeScreen({ user, go, subjects, books, exams, isStaff, setTab }) {
  const cards = [
    {
      k: 'lectures',
      t: 'المحاضرات',
      n: `${subjects.length} المحاضرات`,
      ic: 'book-open',
      c: ['#5E60CE', '#7E57C2'],
      go: () => go('lectures'),
    },
    {
      k: 'books',
      t: 'الكتب الدراسية',
      n: `${books.length} كتب`,
      ic: 'book',
      c: ['#3B82F6', '#6366F1'],
      go: () => go('books'),
    },
    {
      k: 'exams',
      t: 'الامتحانات',
      n: `${exams.length} امتحانات`,
      ic: 'clipboard',
      c: ['#8B5CF6', '#EC4899'],
      go: () => go('exams'),
    },
    {
      k: 'camps',
      t: 'المعسكرات',
      n: 'ابدأ جلسة تركيز',
      ic: 'target',
      c: ['#4F46E5', '#06B6D4'],
      go: () => go('camps'),
    },
  ];

  return (
    <Screen>
      <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
        <T s={28} w="900">الدرب</T>
        <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
          {isStaff && (
            <Wave
              onPress={() => go('staff')}
              style={[{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.hi, alignItems: 'center', justifyContent: 'center' }, shadow]}
            >
              <F name="settings" size={20} color={C.p1} />
            </Wave>
          )}
          <Wave
            onPress={() => setTab('account')}
            style={[{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.hi, alignItems: 'center', justifyContent: 'center' }, shadow]}
          >
            <F name="bell" size={20} color={C.p1} />
          </Wave>
        </View>
      </View>

      <Rise delay={60}>
        <T s={28} w="900" style={{ textAlign: 'center', marginTop: 18 }}>أهلًا بك يا {user.name}</T>
        <T s={15} c={C.mute} style={{ textAlign: 'center', marginTop: 4 }}>جاهز لتكمل رحلتك التعليمية اليوم؟</T>
      </Rise>

      <T s={20} w="800" style={{ marginTop: 26, marginBottom: 12 }}>استكشف</T>

      <View
        style={{
          flexDirection: 'row-reverse',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          rowGap: 14,
        }}
      >
        {cards.map((x, i) => (
          <View key={x.k} style={{ width: '48.2%' }}>
            <Rise delay={110 + i * 50}>
              <Wave onPress={x.go} style={[{ borderRadius: 28, backgroundColor: C.card }, shadow]}>
                <View style={{ paddingVertical: 20, paddingHorizontal: 14, alignItems: 'center' }}>
                  <LinearGradient
                    colors={x.c}
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: 22,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 12,
                    }}
                  >
                    <F name={x.ic} size={28} color="#fff" />
                  </LinearGradient>
                  <T s={16} w="800" numberOfLines={1} style={{ textAlign: 'center', width: '100%' }}>
                    {x.t}
                  </T>
                  <T s={13} c={C.mute} numberOfLines={1} style={{ textAlign: 'center', width: '100%', marginTop: 4 }}>
                    {x.n}
                  </T>
                </View>
              </Wave>
            </Rise>
          </View>
        ))}
      </View>
    </Screen>
  );
}