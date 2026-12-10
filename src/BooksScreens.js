import React, { useState } from 'react';
import { View, Alert, Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { Feather as F } from '@expo/vector-icons';
import { C, Screen, T, Wave, Btn, Card, Field, Chips, Head, Empty } from './ui';

export function BooksScreen({ back, books, isStaff, go }) {
  const [kind, setKind] = useState('رئيسي');
  const filtered = books.filter((b) => b.kind === kind);

  return (
    <Screen>
      <Head title="الكتب الدراسية" back={back} />
      <Chips items={['رئيسي', 'خارجي']} value={kind} onChange={setKind} />

      {filtered.map((b) => (
        <Card key={b.id} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 64, height: 84, borderRadius: 14, backgroundColor: C.hi, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            {b.cover
              ? <Image source={{ uri: b.cover }} style={{ width: 64, height: 84 }} />
              : <F name="book" size={28} color={C.p1} />}
          </View>
          <View style={{ flex: 1 }}>
            <T s={17} w="800">{b.title}</T>
            <T s={12} c={C.mute} style={{ marginTop: 2 }}>{b.kind}</T>
            {!!b.pdfName && <T s={12} c={C.p1} style={{ marginTop: 4 }} numberOfLines={1}>📄 {b.pdfName}</T>}
            <View style={{ marginTop: 6 }}>
              <Btn title="فتح / تحميل" icon="download" kind="light" onPress={() => Alert.alert(b.title, b.pdfName ? `ملف الكتاب: ${b.pdfName}` : 'بدأ التحميل')} />
            </View>
          </View>
        </Card>
      ))}

      {!filtered.length && <Empty text="لا توجد كتب بعد" />}
      {isStaff && <Btn title="إضافة كتاب" icon="plus" onPress={() => go('addBook')} />}
    </Screen>
  );
}

export function AddBookScreen({ back, setBooks, isStaff }) {
  const [kind, setKind] = useState('رئيسي');
  const [title, setTitle] = useState('');
  const [cover, setCover] = useState(null);
  const [pdfFile, setPdfFile] = useState(null);

  if (!isStaff) return null;

  const pickCover = async () => {
    const p = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!p.granted) return Alert.alert('نحتاج إذن الوصول إلى الصور');
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.85,
    });
    if (!r.canceled) setCover(r.assets[0].uri);
  };

  const pickPdf = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: 'application/pdf',
      copyToCacheDirectory: true,
    });
    if (!res.canceled && res.assets?.[0]) {
      setPdfFile(res.assets[0]);
    }
  };

  const saveBook = () => {
    if (!title.trim()) return Alert.alert('تنبيه', 'اكتب اسم الكتاب أولاً');
    if (!pdfFile) return Alert.alert('تنبيه', 'ارفع ملف PDF للكتاب من الجهاز أولاً');

    setBooks((b) => [
      ...b,
      {
        id: Date.now(),
        kind,
        title: title.trim(),
        cover,
        pdfUri: pdfFile.uri,
        pdfName: pdfFile.name,
      },
    ]);
    Alert.alert('تمت الإضافة', `تمت إضافة كتاب "${title.trim()}" بنجاح`);
    back();
  };

  return (
    <Screen>
      <Head title="إضافة كتاب" back={back} />

      <T>نوع الكتاب</T>
      <Chips items={['رئيسي', 'خارجي']} value={kind} onChange={setKind} />

      <Field label="اسم الكتاب" value={title} onChangeText={setTitle} placeholder="اكتب اسم الكتاب..." />

      <T s={15} style={{ marginTop: 14, marginBottom: 6 }}>غلاف الكتاب</T>
      <Wave
        onPress={pickCover}
        style={{ height: 155, borderRadius: 20, backgroundColor: C.hi, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
      >
        {cover ? (
          <Image source={{ uri: cover }} style={{ width: '100%', height: '100%' }} />
        ) : (
          <View style={{ alignItems: 'center', gap: 6 }}>
            <F name="image" size={32} color={C.p1} />
            <T s={14} c={C.mute}>اضغط لإضافة غلاف الكتاب</T>
          </View>
        )}
      </Wave>

      <T s={15} style={{ marginTop: 14, marginBottom: 4 }}>ملف الكتاب (PDF)</T>
      <Btn
        title={pdfFile ? `تم اختيار: ${pdfFile.name}` : 'رفع ملف PDF من الجهاز'}
        icon="file-text"
        kind="light"
        onPress={pickPdf}
      />

      <View style={{ marginTop: 10 }}>
        <Btn title="إضافة كتاب" icon="plus" onPress={saveBook} />
      </View>
    </Screen>
  );
}