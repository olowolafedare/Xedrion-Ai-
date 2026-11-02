import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ChatMessage } from './types';

// Shared between the Chat and History tabs so History can open a chat in the Chat tab.
type ChatState = {
  activeChatId: string | null;
  messages: ChatMessage[];
  setActiveChatId: (id: string | null) => void;
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  reset: () => void;
};

const ChatContext = createContext<ChatState | null>(null);

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const reset = useCallback(() => { setActiveChatId(null); setMessages([]); }, []);
  const value = useMemo(() => ({ activeChatId, messages, setActiveChatId, setMessages, reset }), [activeChatId, messages, reset]);
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatState {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used inside ChatProvider');
  return ctx;
}
