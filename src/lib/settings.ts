import { useSyncExternalStore } from 'react';
import { supabase } from './supabase';

/** 화면 설정. 이 기기에 바로 저장하고, 로그인해 있으면 계정에도 저장해서 휴대폰·PC가 같아져요. */
export type Theme = 'system' | 'light' | 'dark';
export type CoverMode = 'gray-first' | 'color-first';
export type Settings = { theme: Theme; cover: CoverMode };

const KEY = 'jangdokdae-settings';
const DEFAULTS: Settings = { theme: 'system', cover: 'gray-first' };

function clean(v: unknown): Settings {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Settings>;
  return {
    theme: o.theme === 'light' || o.theme === 'dark' ? o.theme : 'system',
    cover: o.cover === 'color-first' ? 'color-first' : 'gray-first',
  };
}

function read(): Settings {
  try { return clean(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return DEFAULTS; }
}

let current = read();
const listeners = new Set<() => void>();

/** <html>에 data-theme / data-cover를 붙여 CSS가 바뀌게 해요. */
export function applySettings(s: Settings = current) {
  const root = document.documentElement;
  if (s.theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', s.theme);
  root.setAttribute('data-cover', s.cover);
  const dark = s.theme === 'dark' || (s.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#161513' : '#faf9f7');
}

function set(next: Settings, sync: boolean) {
  current = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* 저장이 막혀도 이번 화면에는 적용 */ }
  applySettings(next);
  listeners.forEach((f) => f());
  if (sync && supabase) {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) supabase!.auth.updateUser({ data: { settings: next } }).catch(() => { /* 다음에 다시 */ });
    });
  }
}

export function updateSettings(patch: Partial<Settings>) {
  set({ ...current, ...patch }, true);
}

/** 로그인할 때 계정에 저장된 설정을 가져와요. */
export function adoptAccountSettings(meta: Record<string, unknown> | undefined) {
  if (!meta?.settings) return;
  const s = clean(meta.settings);
  if (s.theme !== current.theme || s.cover !== current.cover) set(s, false);
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (f) => { listeners.add(f); return () => listeners.delete(f); },
    () => current,
  );
}

// 시스템 다크 모드가 바뀌면 상단 색도 맞춰요.
try {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applySettings());
} catch { /* 오래된 브라우저 */ }
