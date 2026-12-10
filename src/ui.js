import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, Animated, Image } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather as F } from '@expo/vector-icons';

export const THEME_STORAGE_KEY = '@al_darb_theme_dark_v1';
export const OWNER_EMAIL = 'othman200920092009@gmail.com';

export const LIGHT_COLORS = {
  bg: ['#C5CCF6', '#D5D8FA', '#EFE4F8'],
  hi: '#F4F5FC',
  card: 'rgba(255,255,255,0.88)',
  ink: '#100E45',
  mute: '#6A688A',
  p1: '#5E60CE',
  p2: '#7E57C2',
  red: '#E04F5F',
  green: '#2E8A5C',
  gold: '#D9822B',
};

export const DARK_COLORS = {
  bg: ['#0E0E1A', '#17152B', '#23193D'],
  hi: '#1D1B31',
  card: 'rgba(26,24,44,0.92)',
  ink: '#F3F2FF',
  mute: '#A5A2C4',
  p1: '#7B7DF5',
  p2: '#9E74EB',
  red: '#F06473',
  green: '#3CC281',
  gold: '#F2A949',
};

export let C = { ...LIGHT_COLORS };

export let shadow = {
  shadowColor: '#483D9A',
  shadowOpacity: 0.14,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 8 },
  elevation: 6,
};

export const applyThemeMode = async (isDark) => {
  const next = isDark ? DARK_COLORS : LIGHT_COLORS;
  Object.keys(next).forEach((k) => {
    C[k] = next[k];
  });
  shadow = {
    shadowColor: isDark ? '#05040C' : '#483D9A',
    shadowOpacity: isDark ? 0.36 : 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  };
  try {
    await AsyncStorage.setItem(THEME_STORAGE_KEY, isDark ? '1' : '0');
  } catch {}
};

export const loadSavedThemeMode = async () => {
  try {
    const val = await AsyncStorage.getItem(THEME_STORAGE_KEY);
    const isDark = val === '1';
    await applyThemeMode(isDark);
    return isDark;
  } catch {
    return false;
  }
};

export const SUBJECTS = {
  علمي: ['رياضيات', 'فيزياء', 'كيمياء', 'أحياء', 'إنجليزي'],
  أدبي: ['عربي', 'تاريخ', 'جغرافيا', 'فلسفة', 'إنجليزي'],
};

export const T = ({ s = 15, w = '700', c, style, ...p }) => (
  <Text
    {...p}
    style={[
      {
        fontFamily: w === '900' || w === '800' ? 'Cairo_800ExtraBold' : w === '700' ? 'Cairo_700Bold' : 'Cairo_500Medium',
        fontSize: s,
        color: c || C.ink,
        writingDirection: 'rtl',
        textAlign: 'right',
      },
      style,
    ]}
  />
);

export function Wave({ onPress, style, children }) {
  const scale = useRef(new Animated.Value(1)).current;
  return (
    <Pressable
      onPressIn={() => Animated.spring(scale, { toValue: 0.96, useNativeDriver: true }).start()}
      onPressOut={() => Animated.spring(scale, { toValue: 1, useNativeDriver: true }).start()}
      onPress={onPress}
      style={style}
    >
      <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>
    </Pressable>
  );
}

export function Rise({ children, delay = 0 }) {
  const y = useRef(new Animated.Value(16)).current;
  const op = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(y, { toValue: 0, duration: 380, delay, useNativeDriver: true }),
      Animated.timing(op, { toValue: 1, duration: 380, delay, useNativeDriver: true }),
    ]).start();
  }, []);
  return <Animated.View style={{ opacity: op, transform: [{ translateY: y }] }}>{children}</Animated.View>;
}

export function Fade({ children }) {
  const op = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(op, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, []);
  return <Animated.View style={{ flex: 1, opacity: op }}>{children}</Animated.View>;
}

export function Screen({ children, scroll = true }) {
  return (
    <LinearGradient colors={C.bg} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }}>
      {scroll ? (
        <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 54, paddingBottom: 115, maxWidth: 680, width: '100%', alignSelf: 'center' }} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        children
      )}
    </LinearGradient>
  );
}

export function Btn({ title, onPress, icon, kind = 'grad', style, disabled }) {
  const inner = (
    <View style={[{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 15, paddingHorizontal: 22, borderRadius: 24, opacity: disabled ? 0.5 : 1 }, style]}>
      {icon && <F name={icon} size={19} color={kind === 'light' ? C.ink : '#fff'} />}
      <T s={16} w="800" c={kind === 'light' ? C.ink : '#fff'}>{title}</T>
    </View>
  );
  if (kind === 'light') {
    return (
      <Wave onPress={disabled ? undefined : onPress} style={[{ backgroundColor: C.hi, borderRadius: 24, marginVertical: 6 }, shadow]}>
        {inner}
      </Wave>
    );
  }
  const colors = kind === 'red' ? [C.red, '#FF8A95'] : [C.p1, C.p2];
  return (
    <Wave onPress={disabled ? undefined : onPress} style={[{ borderRadius: 24, marginVertical: 6 }, shadow]}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 24 }}>
        {inner}
      </LinearGradient>
    </Wave>
  );
}

export function Card({ children, style }) {
  return (
    <View style={[{ backgroundColor: C.card, borderRadius: 28, padding: 18, marginVertical: 8 }, shadow, style]}>
      {children}
    </View>
  );
}

export function Field({ label, style, ...p }) {
  return (
    <View style={{ marginTop: 12 }}>
      {label && <T s={14} style={{ marginBottom: 6 }}>{label}</T>}
      <TextInput
        placeholderTextColor={C.mute}
        {...p}
        style={[
          {
            backgroundColor: C.hi,
            borderRadius: 20,
            paddingHorizontal: 16,
            paddingVertical: 13,
            fontFamily: 'Cairo_700Bold',
            color: C.ink,
            textAlign: 'right',
            writingDirection: 'rtl',
          },
          shadow,
          style,
        ]}
      />
    </View>
  );
}

export function Chips({ items, value, onChange }) {
  return (
    <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10, marginVertical: 8 }}>
      {items.map((x) => {
        const on = value === x;
        return (
          <Wave key={x} onPress={() => onChange(x)} style={[{ borderRadius: 20 }, shadow]}>
            <LinearGradient colors={on ? [C.p1, C.p2] : [C.hi, C.hi]} style={{ paddingVertical: 11, paddingHorizontal: 18, borderRadius: 20 }}>
              <T w="800" c={on ? '#fff' : C.ink}>{x}</T>
            </LinearGradient>
          </Wave>
        );
      })}
    </View>
  );
}

export function Head({ title, back }) {
  return (
    <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
      <T s={24} w="800">{title}</T>
      {back ? (
        <Wave onPress={back} style={[{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.hi, alignItems: 'center', justifyContent: 'center' }, shadow]}>
          <F name="chevron-right" size={22} color={C.ink} />
        </Wave>
      ) : (
        <View style={{ width: 44 }} />
      )}
    </View>
  );
}

export function Avatar({ uri, size = 96 }) {
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.hi, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, shadow]}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} /> : <F name="user" size={size * 0.42} color={C.p1} />}
    </View>
  );
}

export function Empty({ text, sub }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: 34 }}>
      <F name="inbox" size={34} color={C.p1} />
      <T s={17} w="800" style={{ marginTop: 10 }}>{text}</T>
      {sub && <T s={13} c={C.mute} style={{ marginTop: 4, textAlign: 'center' }}>{sub}</T>}
    </Card>
  );
}