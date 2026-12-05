/**
 * WAYFINDER — Indoor Chat Hook
 * 
 * Manages indoor AI chatbot state and API communication.
 * Handles message history, loading states, and error handling.
 */

import { useState, useCallback } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

// Get API URL from environment or use defaults
const getApiUrl = () => {
  const apiUrl = Constants.expoConfig?.extra?.apiUrl;
  
  if (apiUrl) return apiUrl;
  
  // Fallback URLs based on platform
  if (Platform.OS === 'android') {
    return __DEV__ ? 'http://10.0.2.2:8000' : 'https://wayfinder-backend-woad.vercel.app';
  } else {
    return __DEV__ ? 'http://localhost:8000' : 'https://wayfinder-backend-woad.vercel.app';
  }
};

const API_URL = getApiUrl();

export const useIndoorChat = (buildingId, currentFloor, standalone = false) => {
  const [messages, setMessages] = useState([
    {
      id: '1',
      role: 'assistant',
      content: standalone 
        ? "Hi! I'm your indoor navigation assistant. Ask me about any room or building on campus." 
        : "Hi! I'm your indoor navigation assistant. Ask me about any room or facility in this building, and I'll help you find it! 🗺️",
      timestamp: Date.now(),
    }
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  /**
   * Send a message to the AI chatbot
   */
  const sendMessage = useCallback(async (userMessage) => {
    if (!userMessage.trim()) return;

    // Add user message to chat
    const userMsg = {
      id: Date.now().toString(),
      role: 'user',
      content: userMessage.trim(),
      timestamp: Date.now(),
    };
    
    setMessages(prev => [...prev, userMsg]);
    setIsLoading(true);
    setError(null);

    try {
      // Prepare chat history (last 10 messages, excluding system messages)
      const chatHistory = messages
        .filter(msg => msg.role !== 'system')
        .slice(-10)
        .map(msg => ({
          role: msg.role,
          content: msg.content,
        }));

      // Call backend API
      const response = await fetch(`${API_URL}/api/indoor/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          building_id: standalone ? null : buildingId,
          floor: standalone ? null : currentFloor,
          user_message: userMessage.trim(),
          chat_history: chatHistory,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.detail || `HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();

      // Add AI response to chat
      const aiMsg = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: data.reply,
        suggestions: data.suggestions || [],
        timestamp: Date.now(),
      };

      setMessages(prev => [...prev, aiMsg]);
      setIsLoading(false);

    } catch (err) {
      console.error('Indoor chat error:', err);
      setError(err.message);
      
      // Add error message to chat
      const errorMsg = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: "Sorry, I'm having trouble right now. Please try again or ask a staff member for help.",
        timestamp: Date.now(),
      };
      
      setMessages(prev => [...prev, errorMsg]);
      setIsLoading(false);
    }
  }, [buildingId, currentFloor, messages, standalone]);

  /**
   * Clear chat history (keep only welcome message)
   */
  const clearChat = useCallback(() => {
    setMessages([{
      id: '1',
      role: 'assistant',
      content: standalone 
        ? "Hi! I'm your indoor navigation assistant. Ask me about any room or building on campus." 
        : "Hi! I'm your indoor navigation assistant. Ask me about any room or facility in this building, and I'll help you find it! 🗺️",
      timestamp: Date.now(),
    }]);
    setError(null);
  }, [standalone]);

  /**
   * Retry last failed message
   */
  const retry = useCallback(() => {
    // Find last user message
    const lastUserMsg = [...messages].reverse().find(msg => msg.role === 'user');
    if (lastUserMsg) {
      // Remove last assistant error message
      setMessages(prev => prev.slice(0, -1));
      // Resend
      sendMessage(lastUserMsg.content);
    }
  }, [messages, sendMessage]);

  return {
    messages,
    isLoading,
    error,
    sendMessage,
    clearChat,
    retry,
  };
};
