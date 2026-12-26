export type MainTab = 'chats' | 'groups' | 'contacts' | 'profile';

export type AuthStep = 'welcome' | 'phone' | 'create-profile';

export interface UserAccount {
  id: string;
  phoneNumber: string; // E.g. "+91 9876543210"
  normalizedPhone: string; // E.g. "+919876543210"
  displayName: string;
  photoUrl: string | null;
  about: string;
  createdAt: string;
  showOnlineStatus: boolean;
  enterToSend: boolean;
  messageSounds: boolean;
}

export interface Contact {
  id: string;
  displayName: string;
  phoneNumber: string;
  photoUrl: string | null;
  about: string;
  isOnline: boolean;
  lastSeen: string;
}

export type MessageDeliveryState = 'sent' | 'delivered' | 'read';

export interface ChatMessage {
  id: string;
  senderId: string; // 'me' or contact.id
  senderName: string;
  text: string;
  timestamp: string; // Formatted display time e.g. "10:24 AM"
  createdAt: string; // ISO string for ordering
  status?: MessageDeliveryState;
}

export interface Conversation {
  id: string;
  type: 'direct' | 'group';
  name: string;
  photoUrl: string | null;
  description?: string;
  contactId?: string; // For direct chats
  memberIds: string[]; // Contact IDs (plus 'me' implicitly for groups)
  messages: ChatMessage[];
  unreadCount: number;
  updatedAt: string;
}

export interface CountryCodeOption {
  code: string;
  country: string;
}
