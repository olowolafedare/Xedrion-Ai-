import { supabase } from './supabase';
import type { ChatItem, ChatMessage, Source } from './types';

export async function listChats(accountId: string): Promise<ChatItem[]> {
  const { data, error } = await supabase
    .from('xedrion_chats')
    .select('id,title,updated_at')
    .eq('account_id', accountId)
    .order('updated_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return data || [];
}

export async function loadMessages(accountId: string, chatId: string): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from('xedrion_chat_messages')
    .select('id,role,content,sources,image_url')
    .eq('chat_id', chatId)
    .eq('account_id', accountId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []).map((m: { id: string; role: 'user' | 'assistant'; content: string; sources?: Source[]; image_url?: string | null }) => ({
    id: String(m.id),
    role: m.role,
    content: m.content,
    sources: Array.isArray(m.sources) ? m.sources : [],
    imageUrl: m.image_url || undefined,
  }));
}

export async function createChat(accountId: string, title: string): Promise<ChatItem> {
  const { data, error } = await supabase
    .from('xedrion_chats')
    .insert({ account_id: accountId, title: title.slice(0, 80) || 'New chat' })
    .select('id,title,updated_at')
    .single();
  if (error || !data) throw new Error(error?.message || 'Could not create chat.');
  return data;
}

export async function saveMessage(accountId: string, chatId: string, m: { role: 'user' | 'assistant'; content: string; sources?: Source[]; imageUrl?: string }) {
  const { error } = await supabase.from('xedrion_chat_messages').insert({
    chat_id: chatId,
    account_id: accountId,
    role: m.role,
    content: m.content,
    sources: m.sources || [],
    image_url: m.imageUrl || null,
  });
  if (error) console.warn('Could not save message:', error.message);
  await supabase.from('xedrion_chats').update({ updated_at: new Date().toISOString() }).eq('id', chatId).eq('account_id', accountId);
}

export async function deleteChat(accountId: string, chatId: string) {
  await supabase.from('xedrion_chat_messages').delete().eq('chat_id', chatId).eq('account_id', accountId);
  const { error } = await supabase.from('xedrion_chats').delete().eq('id', chatId).eq('account_id', accountId);
  if (error) throw new Error(error.message);
}
