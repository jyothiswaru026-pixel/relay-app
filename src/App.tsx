import { useCallback, useEffect, useMemo, useState } from 'react';
import { INITIAL_CONTACTS } from './data/mockData.ts';
import {
  findAccountByPhone,
  formatNowTime,
  getActiveAccount,
  loadConversationsForAccount,
  saveAccount,
  saveConversationsForAccount,
  setActivePhone,
} from './lib/relayStorage.ts';
import type {
  AuthStep,
  Contact,
  Conversation,
  MainTab,
  UserAccount,
} from './types/relay.ts';
import { DesktopNavRail, MobileBottomNav } from './components/BottomNav.tsx';
import { ChatDetailScreen } from './components/ChatDetailScreen.tsx';
import { ChatsScreen } from './components/ChatsScreen.tsx';
import { ContactsScreen } from './components/ContactsScreen.tsx';
import { CreateGroupScreen } from './components/CreateGroupScreen.tsx';
import { CreateProfileScreen } from './components/CreateProfileScreen.tsx';
import { GroupsScreen } from './components/GroupsScreen.tsx';
import { PhoneLoginScreen } from './components/PhoneLoginScreen.tsx';
import { ProfileSettingsScreen } from './components/ProfileSettingsScreen.tsx';
import { RelayLogo } from './components/RelayLogo.tsx';
import { WelcomeScreen } from './components/WelcomeScreen.tsx';

export default function App() {
  const [account, setAccount] = useState<UserAccount | null>(() =>
    getActiveAccount(),
  );
  const [authStep, setAuthStep] = useState<AuthStep>('welcome');
  const [pendingPhone, setPendingPhone] = useState<{
    normalized: string;
    formatted: string;
    countryCode: string;
    digits: string;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<MainTab>('chats');
  const [conversations, setConversations] = useState<Conversation[]>(() => {
    const active = getActiveAccount();
    return active ? loadConversationsForAccount(active.normalizedPhone) : [];
  });
  const [selectedConversationId, setSelectedConversationId] = useState<
    string | null
  >(null);
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);

  const contacts: Contact[] = INITIAL_CONTACTS;

  // Persist local UI preview conversations whenever they change for the signed-in account
  useEffect(() => {
    if (account) {
      saveConversationsForAccount(account.normalizedPhone, conversations);
    }
  }, [account, conversations]);

  const chatsUnread = useMemo(
    () =>
      conversations
        .filter((c) => c.type === 'direct')
        .reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations],
  );

  const groupsUnread = useMemo(
    () =>
      conversations
        .filter((c) => c.type === 'group')
        .reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations],
  );

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.id === selectedConversationId) ?? null,
    [conversations, selectedConversationId],
  );

  // Phone Login: returning users open their saved account directly; new users go to Create Profile
  const handlePhoneContinue = useCallback(
    (
      normalized: string,
      formatted: string,
      countryCode: string,
      digits: string,
    ) => {
      const existing = findAccountByPhone(normalized);
      if (existing) {
        setActivePhone(existing.normalizedPhone);
        setAccount(existing);
        setConversations(loadConversationsForAccount(existing.normalizedPhone));
        setActiveTab('chats');
        setSelectedConversationId(null);
        setIsCreatingGroup(false);
        return;
      }
      setPendingPhone({ normalized, formatted, countryCode, digits });
      setAuthStep('create-profile');
    },
    [],
  );

  // First-time registration: save account info locally for future logins
  const handleCreateAccount = useCallback(
    (displayName: string, photoUrl: string | null) => {
      if (!pendingPhone) return;
      const newAccount: UserAccount = {
        id: `user-${Date.now()}`,
        phoneNumber: pendingPhone.formatted,
        normalizedPhone: pendingPhone.normalized,
        displayName,
        photoUrl,
        about: 'Available on Relay',
        createdAt: new Date().toISOString(),
        showOnlineStatus: true,
        enterToSend: true,
        messageSounds: true,
      };
      saveAccount(newAccount);
      setActivePhone(newAccount.normalizedPhone);
      setAccount(newAccount);
      setConversations(loadConversationsForAccount(newAccount.normalizedPhone));
      setActiveTab('chats');
      setSelectedConversationId(null);
      setIsCreatingGroup(false);
    },
    [pendingPhone],
  );

  const handleUpdateAccount = useCallback((patch: Partial<UserAccount>) => {
    setAccount((prev) => {
      if (!prev) return null;
      const updated = { ...prev, ...patch };
      saveAccount(updated);
      return updated;
    });
  }, []);

  const handleLogout = useCallback(() => {
    setActivePhone(null);
    setAccount(null);
    setSelectedConversationId(null);
    setIsCreatingGroup(false);
    setActiveTab('chats');
    setAuthStep('welcome');
    setPendingPhone(null);
  }, []);

  const handleSelectConversation = useCallback((conversation: Conversation) => {
    setIsCreatingGroup(false);
    setSelectedConversationId(conversation.id);
    setConversations((prev) =>
      prev.map((c) =>
        c.id === conversation.id ? { ...c, unreadCount: 0 } : c,
      ),
    );
  }, []);

  const handleStartChatWithContact = useCallback(
    (contact: Contact) => {
      setIsCreatingGroup(false);
      const existing = conversations.find(
        (c) => c.type === 'direct' && c.contactId === contact.id,
      );
      if (existing) {
        setActiveTab('chats');
        handleSelectConversation(existing);
        return;
      }
      const newChat: Conversation = {
        id: `chat-${contact.id}`,
        type: 'direct',
        name: contact.displayName,
        photoUrl: contact.photoUrl,
        contactId: contact.id,
        memberIds: [contact.id],
        messages: [],
        unreadCount: 0,
        updatedAt: new Date().toISOString(),
      };
      setConversations((prev) => [newChat, ...prev]);
      setActiveTab('chats');
      setSelectedConversationId(newChat.id);
    },
    [conversations, handleSelectConversation],
  );

  const handleCreateGroup = useCallback(
    (params: { name: string; photoUrl: string | null; memberIds: string[] }) => {
      const newGroup: Conversation = {
        id: `grp-${Date.now()}`,
        type: 'group',
        name: params.name,
        photoUrl: params.photoUrl,
        description: `${params.memberIds.length + 1} members`,
        memberIds: params.memberIds,
        messages: [],
        unreadCount: 0,
        updatedAt: new Date().toISOString(),
      };
      setConversations((prev) => [newGroup, ...prev]);
      setIsCreatingGroup(false);
      setActiveTab('groups');
      setSelectedConversationId(newGroup.id);
    },
    [],
  );

  const handleSendMessage = useCallback(
    (conversationId: string, text: string) => {
      const nowIso = new Date().toISOString();
      const newMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        senderId: 'me',
        senderName: account?.displayName ?? 'You',
        text,
        timestamp: formatNowTime(),
        createdAt: nowIso,
        status: 'sent' as const,
      };
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                messages: [...c.messages, newMessage],
                updatedAt: nowIso,
                unreadCount: 0,
              }
            : c,
        ),
      );
    },
    [account?.displayName],
  );

  const handleAddGroupMember = useCallback(
    (conversationId: string, contactId: string) => {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== conversationId || c.memberIds.includes(contactId)) {
            return c;
          }
          return { ...c, memberIds: [...c.memberIds, contactId] };
        }),
      );
    },
    [],
  );

  const handleRemoveGroupMember = useCallback(
    (conversationId: string, contactId: string) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                memberIds: c.memberIds.filter((id) => id !== contactId),
              }
            : c,
        ),
      );
    },
    [],
  );

  const handleLeaveGroup = useCallback((conversationId: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== conversationId));
    setSelectedConversationId((prev) => (prev === conversationId ? null : prev));
  }, []);

  const handleTabChange = useCallback((tab: MainTab) => {
    setActiveTab(tab);
    setIsCreatingGroup(false);
    if (tab === 'contacts' || tab === 'profile') {
      setSelectedConversationId(null);
    }
  }, []);

  // --- Screens 1–3: Phone-Only Onboarding Flow ---
  if (!account) {
    if (authStep === 'welcome') {
      return <WelcomeScreen onGetStarted={() => setAuthStep('phone')} />;
    }
    if (authStep === 'phone') {
      return (
        <PhoneLoginScreen
          initialCountryCode={pendingPhone?.countryCode ?? '+91'}
          initialPhone={pendingPhone?.digits ?? ''}
          onBack={() => setAuthStep('welcome')}
          onContinue={handlePhoneContinue}
        />
      );
    }
    return (
      <CreateProfileScreen
        formattedPhone={pendingPhone?.formatted ?? '+91'}
        onBack={() => setAuthStep('phone')}
        onCreateAccount={handleCreateAccount}
      />
    );
  }

  // --- Screens 4–10: Authenticated App Shell ---
  const showFullMobileOverlay = Boolean(selectedConversation) || isCreatingGroup;

  return (
    <div className="h-[100dvh] w-full bg-white flex flex-col lg:flex-row overflow-hidden">
      {/* Desktop Left Navigation Rail */}
      <DesktopNavRail
        activeTab={activeTab}
        onChange={handleTabChange}
        chatsUnread={chatsUnread}
        groupsUnread={groupsUnread}
        account={account}
      />

      {activeTab === 'profile' ? (
        <main className="flex-1 min-h-0 overflow-hidden pb-[64px] lg:pb-0">
          <ProfileSettingsScreen
            account={account}
            onUpdateAccount={handleUpdateAccount}
            onLogout={handleLogout}
          />
        </main>
      ) : (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Pane: Chats / Groups / Contacts */}
          <aside
            className={`${
              showFullMobileOverlay ? 'hidden lg:flex' : 'flex'
            } flex-col w-full lg:w-[370px] lg:border-r border-[#FFE2C7] bg-white shrink-0 min-h-0 ${
              showFullMobileOverlay ? '' : 'pb-[64px] lg:pb-0'
            }`}
          >
            {activeTab === 'chats' && (
              <ChatsScreen
                conversations={conversations}
                contacts={contacts}
                selectedId={selectedConversationId}
                onSelectChat={handleSelectConversation}
                onNewChat={() => setActiveTab('contacts')}
              />
            )}

            {activeTab === 'groups' && (
              <GroupsScreen
                conversations={conversations}
                selectedId={selectedConversationId}
                onSelectGroup={handleSelectConversation}
                onCreateGroup={() => {
                  setSelectedConversationId(null);
                  setIsCreatingGroup(true);
                }}
              />
            )}

            {activeTab === 'contacts' && (
              <ContactsScreen
                contacts={contacts}
                onStartChat={handleStartChatWithContact}
              />
            )}
          </aside>

          {/* Right Pane: Create Group / Individual Chat / Group Chat / Empty State */}
          <main
            className={`${
              showFullMobileOverlay ? 'flex' : 'hidden lg:flex'
            } flex-1 min-w-0 min-h-0 bg-[#FFF4EA]`}
          >
            {isCreatingGroup ? (
              <div className="w-full h-full">
                <CreateGroupScreen
                  contacts={contacts}
                  onCancel={() => setIsCreatingGroup(false)}
                  onCreate={handleCreateGroup}
                />
              </div>
            ) : selectedConversation ? (
              <ChatDetailScreen
                conversation={selectedConversation}
                contacts={contacts}
                account={account}
                onBack={() => setSelectedConversationId(null)}
                onSendMessage={handleSendMessage}
                onAddMember={handleAddGroupMember}
                onRemoveMember={handleRemoveGroupMember}
                onLeaveGroup={handleLeaveGroup}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center px-8">
                <RelayLogo size={60} />
                <h2 className="mt-5 text-2xl font-bold text-[#7A3700] tracking-tight">
                  Relay
                </h2>
                <p className="mt-2 text-sm text-[#9E4A00] max-w-sm leading-relaxed">
                  Select a conversation to start messaging, browse Contacts, or
                  create a new group.
                </p>
                <div className="mt-6 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('contacts')}
                    className="min-h-[44px] px-5 rounded-xl bg-[#FF7900] hover:bg-[#E66C00] text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Start Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('groups');
                      setIsCreatingGroup(true);
                    }}
                    className="min-h-[44px] px-5 rounded-xl border border-[#FF7900] bg-white text-[#FF7900] hover:bg-[#FFF4EA] text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Create Group
                  </button>
                </div>
              </div>
            )}
          </main>
        </div>
      )}

      {/* Mobile Bottom Navigation: Chats, Groups, Contacts, Profile */}
      {!showFullMobileOverlay && (
        <MobileBottomNav
          activeTab={activeTab}
          onChange={handleTabChange}
          chatsUnread={chatsUnread}
          groupsUnread={groupsUnread}
        />
      )}
    </div>
  );
}
