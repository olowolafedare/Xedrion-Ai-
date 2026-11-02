import { API_BASE_URL } from './config';
import { supabase } from './supabase';
import type { ChatMessage, ResponseMode, Source } from './types';

async function authHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function post<T>(path: string, body: unknown, timeoutMs = 90000, auth = false): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(auth ? await authHeader() : {}) },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const payload = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) throw new Error(payload.error || `Request failed (${res.status}).`);
    return payload;
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw new Error('The request took too long. Please try again.');
    if (e instanceof TypeError) throw new Error('Can’t reach Xedrion. Check your connection and try again.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export async function askXedrion(query: string, history: ChatMessage[], responseMode: ResponseMode) {
  const conversation = history.filter((m) => !m.error).slice(-12).map((m) => ({ role: m.role, content: m.content }));
  return post<{ answer: string; sources?: Source[] }>('/api/search', { query, responseMode, conversation });
}

export async function generateImage(prompt: string) {
  return post<{ image: string }>('/api/media/image', { prompt }, 130000);
}

export async function sendFeedback(input: { query: string; answer: string; rating: 'helpful' | 'needs_work'; note?: string }) {
  return post<{ ok?: boolean }>('/api/feedback', {
    query: input.query,
    answer: input.answer.slice(0, 12000),
    rating: input.rating,
    taskType: 'general',
    feedbackNote: input.note || '',
  }, 20000);
}

export async function deleteAccount() {
  return post<{ ok: boolean }>('/api/account/delete', {}, 30000, true);
}
