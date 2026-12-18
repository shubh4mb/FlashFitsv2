import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  FlatList,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  getOrderChat,
  sendOrderChatMessage,
  updateOrderRiderInstructions,
} from '@/api/orders';
import { useTheme } from '@/context/ThemeContext';

const CUSTOMER_QUICK_REPLIES = [
  "I'm coming down now",
  'Call me when you reach',
  'Near the main gate',
  'Please wait 2 mins',
];

export const RIDER_INSTRUCTION_SUGGESTIONS = [
  'Call on arrival',
  'Leave at security / gate',
  'Ring the doorbell',
  "Don't ring doorbell",
  'Wait 2 mins, coming down',
];

interface Props {
  visible: boolean;
  orderId: string;
  riderName?: string;
  initialInstructions?: string;
  onClose: () => void;
  onInstructionsSaved?: (text: string) => void;
}

export const CustomerOrderChatModal: React.FC<Props> = ({
  visible,
  orderId,
  riderName = 'Delivery Partner',
  initialInstructions = '',
  onClose,
  onInstructionsSaved,
}) => {
  const { tokens } = useTheme();
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<any[]>([]);
  const [isChatActive, setIsChatActive] = useState(true);
  const [input, setInput] = useState('');
  const [instructions, setInstructions] = useState(initialInstructions);
  const [savingNote, setSavingNote] = useState(false);
  const listRef = useRef<FlatList>(null);

  const loadChat = async () => {
    if (!orderId) return;
    try {
      const res = await getOrderChat(orderId);
      setMessages(Array.isArray(res?.messages) ? res.messages : []);
      setIsChatActive(res?.isChatActive !== false);
      if (typeof res?.riderInstructions === 'string') {
        setInstructions(res.riderInstructions);
      }
    } catch {
      // Ignore silent poll errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!visible || !orderId) return;
    setLoading(true);
    loadChat();
    const timer = setInterval(loadChat, 5000);
    return () => clearInterval(timer);
  }, [visible, orderId]);

  const handleSend = async (textToSend: string, isQuickReply = false) => {
    const clean = textToSend.trim();
    if (!clean || !orderId || sending || !isChatActive) return;
    try {
      setSending(true);
      if (!isQuickReply) setInput('');
      const res = await sendOrderChatMessage(orderId, clean, isQuickReply);
      if (res?.message) {
        setMessages((prev) => [...prev, res.message]);
        setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
      }
    } catch {
      // Ignore
    } finally {
      setSending(false);
    }
  };

  const handleSaveNote = async (textToSave: string) => {
    if (!orderId || savingNote) return;
    try {
      setSavingNote(true);
      const clean = textToSave.trim();
      setInstructions(clean);
      await updateOrderRiderInstructions(orderId, clean);
      onInstructionsSaved?.(clean);
    } catch {
      // Ignore
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Chat with {riderName}</Text>
            <Text style={styles.subtitle}>Phone numbers stay private</Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={20} color="#0F172A" />
          </TouchableOpacity>
        </View>

        {/* Quick Delivery Instructions */}
        <View style={styles.instructionsBox}>
          <Text style={styles.instructionsTitle}>Delivery Instructions for Rider</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
            {RIDER_INSTRUCTION_SUGGESTIONS.map((s) => {
              const selected = instructions === s;
              return (
                <TouchableOpacity
                  key={s}
                  onPress={() => handleSaveNote(s)}
                  style={[
                    styles.suggestionChip,
                    selected && { backgroundColor: tokens.brand.primary, borderColor: tokens.brand.primary },
                  ]}
                >
                  <Text style={[styles.suggestionText, selected && { color: '#fff' }]}>{s}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <View style={styles.noteInputRow}>
            <TextInput
              style={styles.noteInput}
              placeholder="Or type custom gate / landmark note..."
              value={instructions}
              onChangeText={setInstructions}
              maxLength={200}
            />
            <TouchableOpacity
              onPress={() => handleSaveNote(instructions)}
              disabled={savingNote}
              style={[styles.saveNoteBtn, { backgroundColor: tokens.brand.primary }]}
            >
              <Text style={styles.saveNoteText}>{savingNote ? '...' : 'Save'}</Text>
            </TouchableOpacity>
          </View>
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={tokens.brand.primary} />
            </View>
          ) : (
            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={(item, idx) => String(item._id || idx)}
              contentContainerStyle={styles.listContent}
              ListEmptyComponent={
                <Text style={styles.emptyText}>
                  No messages yet. Send a quick message or instruction to your delivery partner.
                </Text>
              }
              renderItem={({ item }) => {
                const isCustomer = item.senderRole === 'customer';
                return (
                  <View
                    style={[
                      styles.bubble,
                      isCustomer
                        ? [styles.bubbleRight, { backgroundColor: tokens.brand.primary }]
                        : styles.bubbleLeft,
                    ]}
                  >
                    <Text style={[styles.bubbleText, isCustomer && { color: '#fff' }]}>
                      {item.text}
                    </Text>
                  </View>
                );
              }}
            />
          )}

          {isChatActive ? (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
                {CUSTOMER_QUICK_REPLIES.map((chip) => (
                  <TouchableOpacity
                    key={chip}
                    style={styles.quickChip}
                    onPress={() => handleSend(chip, true)}
                  >
                    <Text style={styles.quickChipText}>{chip}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.input}
                  placeholder="Message delivery partner..."
                  value={input}
                  onChangeText={setInput}
                  returnKeyType="send"
                  onSubmitEditing={() => handleSend(input, false)}
                />
                <TouchableOpacity
                  onPress={() => handleSend(input, false)}
                  disabled={!input.trim() || sending}
                  style={[
                    styles.sendBtn,
                    { backgroundColor: tokens.brand.primary },
                    (!input.trim() || sending) && { opacity: 0.5 },
                  ]}
                >
                  <Ionicons name="send" size={16} color="#fff" />
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <View style={styles.closedBanner}>
              <Text style={styles.closedText}>Chat is closed for this order.</Text>
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  title: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  subtitle: { fontSize: 12, color: '#64748B', marginTop: 2 },
  closeBtn: { padding: 6, backgroundColor: '#F1F5F9', borderRadius: 999 },
  instructionsBox: {
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 8,
  },
  instructionsTitle: { fontSize: 12, fontWeight: '700', color: '#334155' },
  chipsRow: { gap: 8, paddingVertical: 2, paddingHorizontal: 12 },
  suggestionChip: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
    backgroundColor: '#F8FAFC',
  },
  suggestionText: { fontSize: 11.5, fontWeight: '600', color: '#334155' },
  noteInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  noteInput: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    fontSize: 13,
    color: '#0F172A',
  },
  saveNoteBtn: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  saveNoteText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 16, gap: 10 },
  emptyText: { textAlign: 'center', color: '#64748B', marginTop: 28, fontSize: 13 },
  bubble: { maxWidth: '80%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14 },
  bubbleRight: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  bubbleLeft: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0', borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 14, color: '#0F172A' },
  quickChip: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  quickChipText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  inputRow: {
    flexDirection: 'row',
    padding: 12,
    gap: 8,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  sendBtn: { borderRadius: 12, padding: 11, justifyContent: 'center', alignItems: 'center' },
  closedBanner: { padding: 14, alignItems: 'center', backgroundColor: '#F1F5F9' },
  closedText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
});
