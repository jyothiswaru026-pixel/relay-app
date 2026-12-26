import type { Conversation, UserAccount } from '../types/relay.ts';
import { INITIAL_CONVERSATIONS } from '../data/mockData.ts';

const ACCOUNTS_KEY = 'relay_accounts_v1';
const ACTIVE_PHONE_KEY = 'relay_active_phone_v1';
const CONVERSATIONS_KEY_PREFIX = 'relay_conversations_v1_';

export function normalizePhoneNumber(countryCode: string, digits: string): string {
  const cleanDigits = digits.replace(/\D/g, '');
  return `${countryCode}${cleanDigits}`;
}

export function formatDisplayPhone(countryCode: string, digits: string): string {
  const cleanDigits = digits.replace(/\D/g, '');
  if (cleanDigits.length === 10) {
    return `${countryCode} ${cleanDigits.slice(0, 5)} ${cleanDigits.slice(5)}`;
  }
  return `${countryCode} ${cleanDigits}`;
}

export function formatNowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getSavedAccounts(): Record<string, UserAccount> {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, UserAccount>)
      : {};
  } catch {
    return {};
  }
}

export function findAccountByPhone(normalizedPhone: string): UserAccount | null {
  const accounts = getSavedAccounts();
  return accounts[normalizedPhone] ?? null;
}

export function saveAccount(account: UserAccount): void {
  const accounts = getSavedAccounts();
  accounts[account.normalizedPhone] = account;
  window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function setActivePhone(normalizedPhone: string | null): void {
  if (normalizedPhone) {
    window.localStorage.setItem(ACTIVE_PHONE_KEY, normalizedPhone);
  } else {
    window.localStorage.removeItem(ACTIVE_PHONE_KEY);
  }
}

export function getActiveAccount(): UserAccount | null {
  try {
    const activePhone = window.localStorage.getItem(ACTIVE_PHONE_KEY);
    if (!activePhone) return null;
    return findAccountByPhone(activePhone);
  } catch {
    return null;
  }
}

export function loadConversationsForAccount(normalizedPhone: string): Conversation[] {
  try {
    const raw = window.localStorage.getItem(
      `${CONVERSATIONS_KEY_PREFIX}${normalizedPhone}`,
    );
    if (!raw) return INITIAL_CONVERSATIONS;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as Conversation[]) : INITIAL_CONVERSATIONS;
  } catch {
    return INITIAL_CONVERSATIONS;
  }
}

export function saveConversationsForAccount(
  normalizedPhone: string,
  conversations: Conversation[],
): void {
  try {
    window.localStorage.setItem(
      `${CONVERSATIONS_KEY_PREFIX}${normalizedPhone}`,
      JSON.stringify(conversations),
    );
  } catch {
    // Ignore storage quota issues for temporary preview data
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'R';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
