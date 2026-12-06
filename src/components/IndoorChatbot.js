/**
 * WAYFINDER — Indoor AI Chatbot Component
 * 
 * Full-screen chat modal for indoor navigation assistance.
 * Provides conversational AI guidance for finding rooms and facilities.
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

const INDOOR_BUILDING_IDS = ['main_building', 'new_building', 'ea_tower', 'sr_building', 'kitchen_hall', 'ibed'];

const IndoorChatbot = ({ visible, onClose, buildingId, currentFloor, standalone = false, onNavigateToBuilding }) => {
  const [inputText, setInputText] = useState('');
  const scrollViewRef = useRef(null);
  const { messages, isLoading, sendMessage } = useIndoorChat(buildingId, currentFloor, standalone);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollViewRef.current) {
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages]);

  // Get building name (BUILDINGS is a keyed object, not an array)
  const building = buildingId ? BUILDINGS[buildingId] : null;
  const buildingName = building?.name || 'Building';
  const indoorBuildings = INDOOR_BUILDING_IDS.map(id => BUILDINGS[id]).filter(Boolean);
  
  // Header subtitle based on mode
  const headerSubtitle = standalone ? 'Campus-wide Assistant' : buildingName;

  // Building quick actions for standalone mode
  const renderQuickActions = () => {
    if (!standalone || messages.length > 1) return null;
    
    return (
      <View style={styles.quickActionsContainer}>
        <Text style={styles.quickActionsTitle}>Quick Access</Text>
        <View style={styles.buildingChipsRow}>
          {indoorBuildings.map((bldg) => (
            <TouchableOpacity
              key={bldg.id}
              style={styles.buildingChip}
              onPress={() => sendMessage(`Tell me about ${bldg.name}`)}
              disabled={isLoading}
            >
              <Text style={styles.buildingChipText}>{bldg.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  };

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

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Ionicons name="chatbubble-ellipses" size={24} color="#10b981" />
            <View style={styles.headerText}>
              <Text style={styles.headerTitle}>Indoor Assistant</Text>
              <Text style={styles.headerSubtitle}>{headerSubtitle}</Text>
            </View>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Ionicons name="close" size={28} color="#fff" />
          </TouchableOpacity>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboardAvoid}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
        >
          {/* Messages */}
          <ScrollView
            ref={scrollViewRef}
            style={styles.messagesContainer}
            contentContainerStyle={styles.messagesContent}
            onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
          >
            {/* Quick Actions for Standalone Mode */}
            {renderQuickActions()}

            {messages.map((message) => (
              <View key={message.id}>
                <View
                  style={[
                    styles.messageBubble,
                    message.role === 'user' ? styles.userBubble : styles.aiBubble,
                  ]}
                >
                  <Text
                    style={[
                      styles.messageText,
                      message.role === 'user' ? styles.userText : styles.aiText,
                    ]}
                  >
                    {message.content}
                  </Text>
                </View>

                {/* Direct Navigate CTA in standalone mode when a building is identified */}
                {standalone && onNavigateToBuilding && message.role === 'assistant' && message.suggestedBuildingId && BUILDINGS[message.suggestedBuildingId] && (
                  <TouchableOpacity
                    style={styles.navActionBtn}
                    onPress={() => onNavigateToBuilding(message.suggestedBuildingId)}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="navigate" size={16} color="#071209" />
                    <Text style={styles.navActionText}>
                      Navigate to {BUILDINGS[message.suggestedBuildingId].name}
                    </Text>
                  </TouchableOpacity>
                )}

                {/* Quick Reply Suggestions */}
                {message.role === 'assistant' && message.suggestions && message.suggestions.length > 0 && (
                  <View style={styles.suggestionsContainer}>
                    {message.suggestions.map((suggestion, idx) => (
                      <TouchableOpacity
                        key={idx}
                        style={styles.suggestionChip}
                        onPress={() => handleSuggestionPress(suggestion)}
                        disabled={isLoading}
                      >
                        <Text style={styles.suggestionText}>{suggestion}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            ))}

            {/* Loading Indicator */}
            {isLoading && (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="small" color="#10b981" />
                <Text style={styles.loadingText}>AI is typing...</Text>
              </View>
            )}
          </ScrollView>

          {/* Input Area */}
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              placeholder="Ask about any room or facility..."
              placeholderTextColor="#6b7280"
              value={inputText}
              onChangeText={setInputText}
              onSubmitEditing={handleSend}
              returnKeyType="send"
              multiline
              maxLength={500}
              editable={!isLoading}
            />
            <TouchableOpacity
              style={[styles.sendButton, (!inputText.trim() || isLoading) && styles.sendButtonDisabled]}
              onPress={handleSend}
              disabled={!inputText.trim() || isLoading}
            >
              <Ionicons
                name="send"
                size={20}
                color={!inputText.trim() || isLoading ? '#6b7280' : '#fff'}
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
    backgroundColor: '#1a1a1a',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#262626',
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  headerText: {
    marginLeft: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#9ca3af',
    marginTop: 2,
  },
  closeButton: {
    padding: 4,
  },
  keyboardAvoid: {
    flex: 1,
  },
  messagesContainer: {
    flex: 1,
  },
  messagesContent: {
    padding: 16,
    paddingBottom: 8,
  },
  messageBubble: {
    maxWidth: '80%',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    marginBottom: 12,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#10b981',
    borderBottomRightRadius: 4,
  },
  aiBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#262626',
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 20,
  },
  userText: {
    color: '#fff',
  },
  aiText: {
    color: '#e5e7eb',
  },
  suggestionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 12,
    marginLeft: 4,
  },
  suggestionChip: {
    backgroundColor: '#1f2937',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    marginRight: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#10b981',
  },
  suggestionText: {
    color: '#10b981',
    fontSize: 13,
    fontWeight: '500',
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#262626',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    borderBottomLeftRadius: 4,
    marginBottom: 12,
  },
  loadingText: {
    color: '#9ca3af',
    fontSize: 14,
    marginLeft: 8,
    fontStyle: 'italic',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#262626',
    borderTopWidth: 1,
    borderTopColor: '#333',
  },
  input: {
    flex: 1,
    backgroundColor: '#1a1a1a',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    paddingTop: 10,
    color: '#fff',
    fontSize: 15,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: '#333',
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  sendButtonDisabled: {
    backgroundColor: '#1f2937',
  },
  quickActionsContainer: {
    marginBottom: 16,
    padding: 12,
    backgroundColor: '#262626',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#333',
  },
  quickActionsTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#9ca3af',
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  buildingChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  buildingChip: {
    backgroundColor: '#1f2937',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#10b981',
  },
  buildingChipText: {
    color: '#10b981',
    fontSize: 13,
    fontWeight: '600',
  },
  navActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#10b981',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 16,
    marginBottom: 10,
    gap: 6,
  },
  navActionText: {
    color: '#071209',
    fontSize: 13,
    fontWeight: '800',
  },
});

export default IndoorChatbot;
