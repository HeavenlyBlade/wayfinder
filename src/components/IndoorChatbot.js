/**
 * WAYFINDER — Indoor AI Chatbot Component
 *
 * Full-screen modal assistant styled with WAYFINDER's dark-forest & emerald
 * design system (colors.background #071209, colors.surface #0d1a10, #00C853).
 * Supports both standalone campus-wide Q&A (HomeScreen) and building-scoped
 * guidance (BuildingCard / ArrivalPrompt).
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useIndoorChat } from '../hooks/useIndoorChat';
import { BUILDINGS } from '../constants/buildings';
import { colors, radius } from '../constants/theme';

const INDOOR_BUILDING_IDS = [
  'main_building',
  'new_building',
  'ea_tower',
  'sr_building',
  'kitchen_hall',
  'ibed',
];

const STANDALONE_STARTERS = [
  'Where is the Registrar?',
  'Where is the Library?',
  'Where is the Dental Clinic?',
  'Where is the Admission Office?',
];

function getBuildingStarters(buildingId, currentFloor) {
  const floorPart = currentFloor ? ` on ${currentFloor.toUpperCase()}` : '';
  const starters = [
    `What rooms are${floorPart || ' here'}?`,
    'Where is the nearest Comfort Room?',
    'Show me all facilities',
  ];
  if (buildingId === 'ea_tower') {
    starters.push('Where are the stairs?');
  }
  return starters;
}

const IndoorChatbot = ({
  visible,
  onClose,
  buildingId,
  currentFloor,
  standalone = false,
  onNavigateToBuilding,
}) => {
  const [inputText, setInputText] = useState('');
  const scrollViewRef = useRef(null);
  const { messages, isLoading, sendMessage, clearChat, retry } = useIndoorChat(
    buildingId,
    currentFloor,
    standalone,
  );

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollViewRef.current) {
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages, isLoading]);

  // BUILDINGS is a keyed dictionary object, not an array
  const building = buildingId ? BUILDINGS[buildingId] : null;
  const buildingName = building?.name || 'Building';
  const indoorBuildings = INDOOR_BUILDING_IDS.map((id) => BUILDINGS[id]).filter(Boolean);

  const floorBadge = !standalone && currentFloor ? ` · ${currentFloor.toUpperCase()}` : '';
  const headerSubtitle = standalone
    ? 'Campus-wide Guide'
    : `${buildingName}${floorBadge}`;

  const handleSend = () => {
    if (inputText.trim() && !isLoading) {
      sendMessage(inputText);
      setInputText('');
      Keyboard.dismiss();
    }
  };

  const handleSuggestionPress = (suggestion) => {
    if (!isLoading) {
      sendMessage(suggestion);
    }
  };

  const showEmptyStarters = messages.length === 1 && !isLoading;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        {/* ── Header ── */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.headerIconWrap}>
              <Ionicons name="sparkles" size={18} color={colors.primary} />
            </View>
            <View style={styles.headerText}>
              <Text style={styles.headerTitle}>Indoor Assistant</Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {headerSubtitle}
              </Text>
            </View>
          </View>

          <View style={styles.headerActions}>
            {messages.length > 1 && (
              <TouchableOpacity
                onPress={clearChat}
                style={styles.iconBtn}
                disabled={isLoading}
                accessibilityLabel="Clear conversation"
              >
                <Ionicons name="refresh" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={onClose}
              style={styles.iconBtn}
              accessibilityLabel="Close assistant"
            >
              <Ionicons name="close" size={20} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        <KeyboardAvoidingView
          behavior="padding"
          style={styles.keyboardAvoid}
          keyboardVerticalOffset={0}
        >
          {/* ── Messages ── */}
          <ScrollView
            ref={scrollViewRef}
            style={styles.messagesContainer}
            contentContainerStyle={styles.messagesContent}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
          >
            {messages.map((message, index) => {
              const isUser = message.role === 'user';
              const isLast = index === messages.length - 1;

              return (
                <View key={message.id} style={styles.msgGroup}>
                  {!isUser && (
                    <View style={styles.aiLabelRow}>
                      <View style={styles.aiDot} />
                      <Text style={styles.aiLabel}>WAYFINDER AI</Text>
                    </View>
                  )}

                  <View
                    style={[
                      styles.messageBubble,
                      isUser ? styles.userBubble : styles.aiBubble,
                      message.isError && styles.errorBubble,
                    ]}
                  >
                    <Text
                      style={[
                        styles.messageText,
                        isUser ? styles.userText : styles.aiText,
                      ]}
                    >
                      {message.content}
                    </Text>
                  </View>

                  {/* Retry action on failed response */}
                  {message.isError && isLast && (
                    <TouchableOpacity
                      style={styles.retryBtn}
                      onPress={retry}
                      disabled={isLoading}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="reload" size={14} color={colors.warning} />
                      <Text style={styles.retryText}>Tap to Retry</Text>
                    </TouchableOpacity>
                  )}

                  {/* Direct Navigate CTA in standalone mode when a building is identified */}
                  {standalone &&
                    onNavigateToBuilding &&
                    !isUser &&
                    message.suggestedBuildingId &&
                    BUILDINGS[message.suggestedBuildingId] && (
                      <TouchableOpacity
                        style={styles.navActionBtn}
                        onPress={() => onNavigateToBuilding(message.suggestedBuildingId)}
                        activeOpacity={0.85}
                      >
                        <Ionicons name="navigate" size={15} color={colors.primaryText} />
                        <Text style={styles.navActionText}>
                          Navigate to {BUILDINGS[message.suggestedBuildingId].name}
                        </Text>
                        <Ionicons name="arrow-forward" size={14} color={colors.primaryText} />
                      </TouchableOpacity>
                    )}

                  {/* Quick reply suggestions (only on the latest AI reply) */}
                  {!isUser &&
                    isLast &&
                    message.suggestions &&
                    message.suggestions.length > 0 && (
                      <View style={styles.suggestionsContainer}>
                        {message.suggestions.map((suggestion, idx) => (
                          <TouchableOpacity
                            key={idx}
                            style={styles.suggestionChip}
                            onPress={() => handleSuggestionPress(suggestion)}
                            disabled={isLoading}
                            activeOpacity={0.75}
                          >
                            <Text style={styles.suggestionText}>{suggestion}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                </View>
              );
            })}

            {/* ── Initial Starter Cards ── */}
            {showEmptyStarters && (
              <View style={styles.startersSection}>
                {standalone ? (
                  <>
                    <View style={styles.starterCard}>
                      <Text style={styles.starterTitle}>Explore by Building</Text>
                      <View style={styles.chipsWrap}>
                        {indoorBuildings.map((bldg) => (
                          <TouchableOpacity
                            key={bldg.id}
                            style={styles.buildingChip}
                            onPress={() => sendMessage(`Tell me about ${bldg.name}`)}
                            activeOpacity={0.75}
                          >
                            <Text style={styles.buildingChipText}>{bldg.name}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>

                    <View style={styles.starterCard}>
                      <Text style={styles.starterTitle}>Popular Questions</Text>
                      <View style={styles.chipsWrap}>
                        {STANDALONE_STARTERS.map((q) => (
                          <TouchableOpacity
                            key={q}
                            style={styles.suggestionChip}
                            onPress={() => handleSuggestionPress(q)}
                            activeOpacity={0.75}
                          >
                            <Text style={styles.suggestionText}>{q}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  </>
                ) : (
                  <View style={styles.starterCard}>
                    <Text style={styles.starterTitle}>Try Asking About {buildingName}</Text>
                    <View style={styles.chipsWrap}>
                      {getBuildingStarters(buildingId, currentFloor).map((q) => (
                        <TouchableOpacity
                          key={q}
                          style={styles.suggestionChip}
                          onPress={() => handleSuggestionPress(q)}
                          activeOpacity={0.75}
                        >
                          <Text style={styles.suggestionText}>{q}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* ── Typing Indicator ── */}
            {isLoading && (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.loadingText}>Finding directions…</Text>
              </View>
            )}
          </ScrollView>

          {/* ── Input Bar ── */}
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              placeholder={
                standalone
                  ? 'Ask where any room or office is…'
                  : `Ask about ${buildingName}…`
              }
              placeholderTextColor={colors.textSecondary}
              value={inputText}
              onChangeText={setInputText}
              onSubmitEditing={handleSend}
              returnKeyType="send"
              multiline
              maxLength={500}
              editable={!isLoading}
            />
            <TouchableOpacity
              style={[
                styles.sendButton,
                (!inputText.trim() || isLoading) && styles.sendButtonDisabled,
              ]}
              onPress={handleSend}
              disabled={!inputText.trim() || isLoading}
              activeOpacity={0.85}
            >
              <Ionicons
                name="send"
                size={18}
                color={!inputText.trim() || isLoading ? colors.textMuted : colors.primaryText}
              />
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGreen,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  headerIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,200,83,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(0,200,83,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    marginLeft: 10,
    flex: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: colors.textPrimary,
    letterSpacing: 0.2,
  },
  headerSubtitle: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: '600',
    marginTop: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyboardAvoid: {
    flex: 1,
  },
  messagesContainer: {
    flex: 1,
  },
  messagesContent: {
    padding: 16,
    paddingBottom: 12,
  },
  msgGroup: {
    marginBottom: 12,
  },
  aiLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 5,
    marginLeft: 4,
  },
  aiDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  aiLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.textSecondary,
    letterSpacing: 0.8,
  },
  messageBubble: {
    maxWidth: '86%',
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: radius.lg,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primary,
    borderBottomRightRadius: 4,
  },
  aiBubble: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.borderGreen,
    borderBottomLeftRadius: 4,
  },
  errorBubble: {
    borderColor: 'rgba(255,85,85,0.45)',
    backgroundColor: 'rgba(255,85,85,0.08)',
  },
  messageText: {
    fontSize: 14,
    lineHeight: 20,
  },
  userText: {
    color: colors.primaryText,
    fontWeight: '700',
  },
  aiText: {
    color: colors.textPrimary,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,193,7,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,193,7,0.35)',
  },
  retryText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.warning,
  },
  navActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.full,
    marginTop: 8,
    gap: 6,
  },
  navActionText: {
    color: colors.primaryText,
    fontSize: 13,
    fontWeight: '800',
  },
  suggestionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  startersSection: {
    gap: 12,
    marginTop: 4,
  },
  starterCard: {
    padding: 14,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  starterTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.textSecondary,
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  buildingChip: {
    backgroundColor: 'rgba(0,200,83,0.12)',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(0,200,83,0.35)',
  },
  buildingChipText: {
    color: colors.primary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  suggestionChip: {
    backgroundColor: colors.surfaceHigh,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderGreen,
  },
  suggestionText: {
    color: colors.textPrimary,
    fontSize: 12.5,
    fontWeight: '600',
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.borderGreen,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.lg,
    borderBottomLeftRadius: 4,
    marginBottom: 12,
    gap: 8,
  },
  loadingText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontStyle: 'italic',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.borderGreen,
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: colors.textPrimary,
    fontSize: 14,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sendButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.border,
  },
});

export default IndoorChatbot;
