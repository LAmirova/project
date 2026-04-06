// src/api/chats.ts
import { http } from './http';

export type ChatThread = {
  id: number;
  title?: string | null;
  item_id?: number | null;
  deal_id?: number | null;
  last_message?: string | null;
  updated_at?: string | null;
  [key: string]: any;
};

export type ChatMessage = {
  id: number;
  chat_id: number;
  text?: string | null;
  created_at?: string | null;
  from_user_id?: number | null;
  [key: string]: any;
};

export async function listChats(): Promise<ChatThread[]> {
  const { data } = await http.get<ChatThread[]>('/chats');
  return data;
}

export async function listMessages(chatId: number, params: { limit?: number; offset?: number } = {}): Promise<ChatMessage[]> {
  const { data } = await http.get<ChatMessage[]>(`/chats/${chatId}/messages`, { params });
  return data;
}

export async function sendMessage(chatId: number, payload: { text: string }): Promise<ChatMessage> {
  const { data } = await http.post<ChatMessage>(`/chats/${chatId}/messages`, payload);
  return data;
}
