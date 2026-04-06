// src/lib/auth.ts
import { create } from 'zustand';
import { api } from './api';
import type { UserProfile } from './types';

type LoginPayload = {
  phone?: string; // телефон или логин
  username?: string; // альтернативный логин (если используется)
  password: string;
};

type AuthState = {
  hydrated: boolean;
  init: () => Promise<void>;

  token: string | null;
  user: UserProfile | null;

  login: (payload: LoginPayload) => Promise<void>;
  fetchMe: () => Promise<void>;
  logout: () => void;
};

//  auth-  zustand
export const useAuth = create<AuthState>((set, get) => ({
  hydrated: false,
  token: null,
  user: null,

  // :    localStorage   /me
  async init() {
    if (get().hydrated) return;

    try {
      const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;

      if (!stored) {
        set({ hydrated: true, token: null, user: null });
        return;
      }

      set({ token: stored });
      await get().fetchMe();
      set({ hydrated: true });
    } catch {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('token');
      }
      set({ hydrated: true, token: null, user: null });
    }
  },

  // :   form-data   username + password
  async login(payload: LoginPayload) {
    const username = payload.username ?? payload.phone;
    if (!username) {
      throw new Error('   (/username)');
    }

    const form = new FormData();
    form.append('username', username);
    form.append('password', payload.password);

    // :  "/login",  "/api"    API_BASE
    const { data } = await api.post<any>('/login', form, {
      isFormData: true,
    });

    //
    const token: string | null =
      (data && (data.token as string | undefined)) ??
      (data && (data.access_token as string | undefined)) ??
      null;

    if (token && typeof localStorage !== 'undefined') {
      localStorage.setItem('token', token);
      set({ token });
    }

    //
    await get().fetchMe();
  },

  async fetchMe() {
    const { data } = await api.get<UserProfile>('/me');
    set({ user: data });
  },

  logout() {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('token');
    }
    set({ token: null, user: null });
  },
}));
