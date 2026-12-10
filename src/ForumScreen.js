import React, { useState, useEffect } from 'react';
import { View, Pressable, ScrollView, Alert, Modal } from 'react-native';
import { Feather as F } from '@expo/vector-icons';
import { supabase } from '../supabase';
import { C, EMOJIS, shadow, Screen, T, Wave, Btn, Card, Field, Chips, Head, Empty } from './ui';

export default function ForumScreen({ user }) {
  const [mode, setMode] = useState('groups');
  const [forums, setForums] = useState([]);
  const [activeForum, setActiveForum] = useState(null);
  const [messages, setMessages] = useState([]);
  const [msgText, setMsgText] = useState('');

  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [enteredCode, setEnteredCode] = useState('');

  const [showSettings, setShowSettings] = useState(false);
  const [modInput, setModInput] = useState('');

  const [members, setMembers] = useState([]);
  const [dmPeer, setDmPeer] = useState(null);
  const [dmList, setDmList] = useState([]);
  const [dmText, setDmText] = useState('');

  const loadForums = async () => {
    const { data } = await supabase.from('forums').select('*').order('created_at', { ascending: false });
    if (data) setForums(data);
  };

  const loadMessages = async (forumId) => {
    const { data } = await supabase.from('forum_messages').select('*').eq('forum_id', forumId).order('created_at', { ascending: true });
    if (data) setMessages(data);
  };

  const loadMembersAndDm = async (peerId) => {
    const { data: profs } = await supabase.from('profiles').select('id, name, username, role');
    if (profs) setMembers(profs.filter((p) => p.id !== user.uid));
    if (peerId && user.uid) {
      const { data: chats } = await supabase
        .from('direct_messages')
        .select('*')
        .or(`and(sender_id.eq.${user.uid},receiver_id.eq.${peerId}),and(sender_id.eq.${peerId},receiver_id.eq.${user.uid})`)
        .order('created_at', { ascending: true });
      if (chats) setDmList(chats);
    }
  };

  useEffect(() => { loadForums(); loadMembersAndDm(null); }, []);
  useEffect(() => { if (activeForum) loadMessages(activeForum.id); }, [activeForum?.id]);
  useEffect(() => { if (dmPeer) loadMembersAndDm(dmPeer.id); }, [dmPeer?.id]);

  const canManageForum = (f) => {
    if (!f || !user) return false;
    const mods = Array.isArray(f.moderators) ? f.moderators : [];
    return user.role === 'owner' || f.owner_id === user.uid || mods.includes(user.id) || mods.includes(user.email);
  };

  const createForum = async () => {
    if (!newName.trim()) return Alert.alert('تنبيه', 'اكتب اسم المنتدى أولاً');
    const code = isPrivate ? (inviteCode.trim() || Math.random().toString(36).slice(2, 7).toUpperCase()) : null;
    const { data, error } = await supabase.from('forums').insert({
      name: newName.trim(),
      description: newDesc.trim() || 'منتدى نقاش طلابي',
      is_private: isPrivate,
      invite_code: code,
      owner_id: user.uid,
      moderators: [user.id],
      allow_reactions: true,
    }).select().single();

    if (error) return Alert.alert('خطأ', error.message);
    setForums((prev) => [data, ...prev]);
    setNewName(''); setNewDesc(''); setIsPrivate(false); setInviteCode('');
    setShowCreate(false);
    setActiveForum(data);
    if (code) Alert.alert('تم إنشاء المنتدى الخاص', `كود الدعوة: ${code}`);
  };

  const openForum = (f) => {
    if (f.is_private && !canManageForum(f)) {
      if (!enteredCode.trim() || enteredCode.trim().toUpperCase() !== (f.invite_code || '').toUpperCase()) {
        return Alert.alert('منتدى خاص', 'أدخل كود الانضمام الصحيح لفتح هذا المنتدى الخاص');
      }
    }
    setEnteredCode('');
    setActiveForum(f);
  };

  const sendForumMessage = async () => {
    if (!msgText.trim() || !activeForum) return;
    const body = msgText.trim();
    setMsgText('');
    const { data, error } = await supabase.from('forum_messages').insert({
      forum_id: activeForum.id,
      sender_id: user.uid,
      sender_name: user.name,
      body,
      reactions: {},
    }).select().single();
    if (!error && data) setMessages((prev) => [...prev, data]);
  };

  const toggleReaction = async (m, emoji) => {
    if (!activeForum?.allow_reactions) return Alert.alert('التفاعلات متوقفة في هذا المنتدى');
    const current = { ...(m.reactions || {}) };
    current[emoji] = (current[emoji] || 0) + 1;
    setMessages((prev) => prev.map((x) => x.id === m.id ? { ...x, reactions: current } : x));
    await supabase.from('forum_messages').update({ reactions: current }).eq('id', m.id);
  };

  const addForumModerator = async () => {
    const val = modInput.trim().toLowerCase();
    if (!val || !activeForum) return;
    const updatedMods = Array.from(new Set([...(activeForum.moderators || []), val]));
    const { data, error } = await supabase.from('forums').update({ moderators: updatedMods }).eq('id', activeForum.id).select().single();
    if (!error && data) {
      setActiveForum(data);
      setForums((prev) => prev.map((x) => x.id === data.id ? data : x));
      setModInput('');
      Alert.alert('تم', 'تمت إضافة المشرف للمنتدى');
    }
  };

  const toggleForumReactionsSetting = async () => {
    if (!activeForum) return;
    const nextVal = !activeForum.allow_reactions;
    const { data } = await supabase.from('forums').update({ allow_reactions: nextVal }).eq('id', activeForum.id).select().single();
    if (data) {
      setActiveForum(data);
      setForums((prev) => prev.map((x) => x.id === data.id ? data : x));
    }
  };

  const sendDirectMessage = async () => {
    if (!dmText.trim() || !dmPeer || !user.uid) return;
    const body = dmText.trim();
    setDmText('');
    const { data, error } = await supabase.from('direct_messages').insert({
      sender_id: user.uid,
      sender_name: user.name,
      receiver_id: dmPeer.id,
      receiver_name: dmPeer.name,
      body,
    }).select().single();
    if (!error && data) setDmList((prev) => [...prev, data]);
  };

  if (mode === 'dm' && dmPeer) {
    return (
      <Screen scroll={false}>
        <View style={{ flex: 1, padding: 20, maxWidth: 480, width: '100%', alignSelf: 'center' }}>
          <Head title={dmPeer.name} back={() => setDmPeer(null)} />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 16 }}>
            {dmList.map((m) => {
              const mine = m.sender_id === user.uid;
              return (
                <Card key={m.id} style={{ backgroundColor: mine ? '#DCE3FF' : C.card, alignSelf: mine ? 'flex-start' : 'flex-end', width: '85%' }}>
                  <T s={12} c={C.p1} w="800">{m.sender_name}</T>
                  <T s={15} style={{ marginTop: 4 }}>{m.body}</T>
                </Card>
              );
            })}
            {!dmList.length && <Empty text={`ابدأ محادثة خاصة مع ${dmPeer.name}`} />}
          </ScrollView>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8, paddingTop: 8 }}>
            <View style={{ flex: 1 }}><Field value={dmText} onChangeText={setDmText} placeholder="اكتب رسالة خاصة..." /></View>
            <Wave onPress={sendDirectMessage} style={[{ width: 54, height: 54, borderRadius: 27, backgroundColor: C.p1, alignItems: 'center', justifyContent: 'center', marginTop: 10 }, shadow]}>
              <F name="send" size={22} color="#fff" />
            </Wave>
          </View>
        </View>
      </Screen>
    );
  }

  if (activeForum) {
    return (
      <Screen scroll={false}>
        <View style={{ flex: 1, padding: 20, maxWidth: 480, width: '100%', alignSelf: 'center' }}>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 8 }}>
            <T s={24} w="800" style={{ flex: 1 }} numberOfLines={1}>{activeForum.name}</T>
            {canManageForum(activeForum) && (
              <Wave onPress={() => setShowSettings(true)} style={[{ width: 42, height: 42, borderRadius: 21, backgroundColor: C.hi, alignItems: 'center', justifyContent: 'center' }, shadow]}>
                <F name="settings" size={20} color={C.p1} />
              </Wave>
            )}
            <Wave onPress={() => setActiveForum(null)} style={[{ width: 42, height: 42, borderRadius: 21, backgroundColor: C.hi, alignItems: 'center', justifyContent: 'center' }, shadow]}>
              <F name="chevron-left" size={22} color={C.p1} />
            </Wave>
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 14 }}>
            {messages.map((m) => {
              const rx = m.reactions || {};
              return (
                <Card key={m.id}>
                  <T s={13} c={C.p1} w="800">{m.sender_name}</T>
                  <T s={15} style={{ marginTop: 4 }}>{m.body}</T>
                  {activeForum.allow_reactions && (
                    <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                      {EMOJIS.map((em) => (
                        <Pressable key={em} onPress={() => toggleReaction(m, em)} style={{ backgroundColor: C.hi, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14, flexDirection: 'row-reverse', alignItems: 'center', gap: 4 }}>
                          <T s={14}>{em}</T>
                          {!!rx[em] && <T s={12} c={C.p1} w="800">{rx[em]}</T>}
                        </Pressable>
                      ))}
                    </View>
                  )}
                </Card>
              );
            })}
            {!messages.length && <Empty text="لا توجد رسائل بعد" sub="كن أول من يبدأ النقاش في هذا المنتدى" />}
          </ScrollView>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 40, marginBottom: 4 }}>
            <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
              {EMOJIS.map((em) => (
                <Pressable key={em} onPress={() => setMsgText((prev) => `${prev}${em}`)} style={{ backgroundColor: C.hi, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14 }}>
                  <T s={15}>{em}</T>
                </Pressable>
              ))}
            </View>
          </ScrollView>

          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}><Field value={msgText} onChangeText={setMsgText} placeholder="اكتب رسالة..." /></View>
            <Wave onPress={sendForumMessage} style={[{ width: 54, height: 54, borderRadius: 27, backgroundColor: C.p1, alignItems: 'center', justifyContent: 'center', marginTop: 10 }, shadow]}>
              <F name="send" size={22} color="#fff" />
            </Wave>
          </View>
        </View>

        <Modal visible={showSettings} transparent animationType="slide" onRequestClose={() => setShowSettings(false)}>
          <View style={{ flex: 1, backgroundColor: 'rgba(16,14,69,0.45)', justifyContent: 'center', padding: 20 }}>
            <Card style={{ padding: 20 }}>
              <T s={20} w="800">إعدادات المنتدى</T>
              <T s={13} c={C.mute} style={{ marginTop: 4 }}>النوع: {activeForum.is_private ? `خاص (كود: ${activeForum.invite_code})` : 'عام'}</T>
              <Btn title={activeForum.allow_reactions ? 'التفاعلات والإيموجيات: مفعّلة' : 'التفاعلات والإيموجيات: متوقفة'} icon="smile" kind="light" onPress={toggleForumReactionsSetting} />
              <Field label="إضافة مشرف للمنتدى" value={modInput} onChangeText={setModInput} placeholder="معرّف أو بريد المشرف" autoCapitalize="none" />
              <Btn title="إضافة مشرف للقروب" icon="user-plus" onPress={addForumModerator} />
              <Btn title="إغلاق" icon="x" kind="red" onPress={() => setShowSettings(false)} />
            </Card>
          </View>
        </Modal>
      </Screen>
    );
  }

  const filteredForums = forums.filter((f) =>
    f.name.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
    (f.description || '').toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <Screen scroll={false}>
      <View style={{ flex: 1, padding: 20, paddingBottom: 105, maxWidth: 480, width: '100%', alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <T s={30} w="800">المنتدى</T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Wave onPress={() => setShowSearch((s) => !s)} style={[{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.hi, alignItems: 'center', justifyContent: 'center' }, shadow]}>
              <F name="search" size={20} color={C.p1} />
            </Wave>
            <Wave onPress={() => setShowCreate(true)} style={[{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.p1, alignItems: 'center', justifyContent: 'center' }, shadow]}>
              <F name="plus" size={22} color="#fff" />
            </Wave>
          </View>
        </View>

        {showSearch && <Field value={searchQuery} onChangeText={setSearchQuery} placeholder="ابحث عن منتدى معين..." />}
        <Chips items={['المنتديات', 'الخاص']} value={mode === 'groups' ? 'المنتديات' : 'الخاص'} onChange={(v) => setMode(v === 'المنتديات' ? 'groups' : 'dm')} />

        {mode === 'groups' ? (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }}>
            {filteredForums.some((f) => f.is_private && !canManageForum(f)) && (
              <Field value={enteredCode} onChangeText={setEnteredCode} placeholder="كود الانضمام للمنتدى الخاص (إن وُجد)" autoCapitalize="none" />
            )}
            {filteredForums.map((f) => (
              <Wave key={f.id} onPress={() => openForum(f)}>
                <Card>
                  <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                    <T s={18} w="800">{f.name}</T>
                    <T s={12} c={f.is_private ? C.red : '#2E8A5C'}>{f.is_private ? '🔒 خاص' : '🌐 عام'}</T>
                  </View>
                  {!!f.description && <T s={13} c={C.mute} style={{ marginTop: 4 }}>{f.description}</T>}
                </Card>
              </Wave>
            ))}
            {!filteredForums.length && <Empty text="لا توجد منتديات مطابقة" sub="اضغط زر (+) بالأعلى لإنشاء منتدى عام أو خاص" />}
          </ScrollView>
        ) : (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }}>
            <T s={15} c={C.mute} style={{ marginBottom: 8 }}>اختر شخصاً لبدء شات خاص بينكما:</T>
            {members.map((m) => (
              <Wave key={m.id} onPress={() => setDmPeer(m)}>
                <Card style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View>
                    <T s={17} w="800">{m.name}</T>
                    <T s={12} c={C.mute}>@{m.username}</T>
                  </View>
                  <F name="message-circle" size={22} color={C.p1} />
                </Card>
              </Wave>
            ))}
            {!members.length && <Empty text="لا يوجد أعضاء آخرون بعد" />}
          </ScrollView>
        )}

        {mode === 'groups' && filteredForums.length > 0 && (
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}><Field value={msgText} onChangeText={setMsgText} placeholder="اكتب رسالة سريعة لأول منتدى..." /></View>
            <Wave
              onPress={async () => {
                if (!msgText.trim()) return;
                setActiveForum(filteredForums[0]);
                await sendForumMessage();
              }}
              style={[{ width: 54, height: 54, borderRadius: 27, backgroundColor: C.p1, alignItems: 'center', justifyContent: 'center', marginTop: 10 }, shadow]}
            >
              <F name="send" size={22} color="#fff" />
            </Wave>
          </View>
        )}
      </View>

      <Modal visible={showCreate} transparent animationType="slide" onRequestClose={() => setShowCreate(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(16,14,69,0.45)', justifyContent: 'center', padding: 20 }}>
          <Card style={{ padding: 20 }}>
            <T s={22} w="800">إنشاء منتدى جديد</T>
            <Field label="اسم المنتدى" value={newName} onChangeText={setNewName} placeholder="مثال: تجمع طلاب الثالث الثانوي" />
            <Field label="وصف المنتدى" value={newDesc} onChangeText={setNewDesc} placeholder="نبذة عن المنتدى..." />
            <T s={14} style={{ marginTop: 12 }}>نوع المنتدى</T>
            <Chips items={['عام', 'خاص']} value={isPrivate ? 'خاص' : 'عام'} onChange={(v) => setIsPrivate(v === 'خاص')} />
            {isPrivate && <Field label="كود الانضمام (اختياري - يُنشأ تلقائياً إذا تُرك فارغاً)" value={inviteCode} onChangeText={setInviteCode} autoCapitalize="none" />}
            <View style={{ marginTop: 12 }}>
              <Btn title="إنشاء المنتدى" icon="check" onPress={createForum} />
              <Btn title="إلغاء" icon="x" kind="light" onPress={() => setShowCreate(false)} />
            </View>
          </Card>
        </View>
      </Modal>
    </Screen>
  );
}