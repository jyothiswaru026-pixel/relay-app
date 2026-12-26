import { useMemo, useState } from 'react';
import { Check, CheckCheck, MessageCircle, Search, SquarePen } from 'lucide-react';
import type { Contact, Conversation } from '../types/relay.ts';
import { Avatar } from './Avatar.tsx';
import { RelayLogo } from './RelayLogo.tsx';

interface ChatsScreenProps {
  conversations: Conversation[];
  contacts: Contact[];
  selectedId: string | null;
  onSelectChat: (conversation: Conversation) => void;
  onNewChat: () => void;
}

export function ChatsScreen({
  conversations,
  contacts,
  selectedId,
  onSelectChat,
  onNewChat,
}: ChatsScreenProps) {
  const [search, setSearch] = useState('');

  const contactById = useMemo(() => {
    const map = new Map<string, Contact>();
    for (const c of contacts) map.set(c.id, c);
    return map;
  }, [contacts]);

  const directChats = useMemo(() => {
    const base = conversations
      .filter((c) => c.type === 'direct')
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((conv) => {
      if (conv.name.toLowerCase().includes(q)) return true;
      const lastText = conv.messages[conv.messages.length - 1]?.text ?? '';
      return lastText.toLowerCase().includes(q);
    });
  }, [conversations, search]);

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Header with Relay Logo, Name, and New Chat Icon */}
      <header className="px-4 pt-4 pb-3 border-b border-[#FFE2C7] shrink-0">
        <div className="flex items-center justify-between gap-3 mb-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <RelayLogo size={32} />
            <h1 className="text-xl font-bold text-[#7A3700] tracking-tight truncate">
              Relay
            </h1>
          </div>
          <button
            type="button"
            onClick={onNewChat}
            aria-label="Start new chat"
            title="New chat"
            className="h-10 w-10 rounded-full bg-[#FF7900] hover:bg-[#E66C00] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <SquarePen className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search
            className="h-4 w-4 text-[#B85A00] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search chats..."
            aria-label="Search chats"
            className="w-full min-h-[42px] rounded-xl bg-[#FFF4EA] border border-[#FFE2C7] pl-10 pr-4 text-sm text-[#7A3700] placeholder:text-[#B85A00]/70 focus:outline-none focus:ring-2 focus:ring-[#FF7900] focus:bg-white"
          />
        </div>
      </header>

      {/* Conversations List */}
      <div className="flex-1 overflow-y-auto">
        {directChats.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center px-6 py-16">
            <div className="h-14 w-14 rounded-2xl bg-[#FFF4EA] text-[#FF7900] flex items-center justify-center mb-4">
              <MessageCircle className="h-7 w-7" />
            </div>
            <h2 className="text-base font-bold text-[#7A3700]">
              {search.trim() ? 'No matching chats' : 'No chats yet'}
            </h2>
            <p className="mt-1.5 text-sm text-[#9E4A00] max-w-[260px]">
              {search.trim()
                ? 'Try a different contact name or message keyword.'
                : 'Tap the new chat button to message someone from Contacts.'}
            </p>
            {!search.trim() && (
              <button
                type="button"
                onClick={onNewChat}
                className="mt-5 min-h-[42px] px-5 rounded-xl bg-[#FF7900] hover:bg-[#E66C00] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Start a chat
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[#FFE2C7]/70">
            {directChats.map((conv) => {
              const contact = conv.contactId
                ? contactById.get(conv.contactId)
                : undefined;
              const lastMsg = conv.messages[conv.messages.length - 1];
              const isSelected = conv.id === selectedId;
              const isMine = lastMsg?.senderId === 'me';

              return (
                <li key={conv.id}>
                  <button
                    type="button"
                    onClick={() => onSelectChat(conv)}
                    className={`w-full flex items-center gap-3.5 px-4 py-3.5 text-left transition-colors min-h-[72px] cursor-pointer ${
                      isSelected
                        ? 'bg-[#FFF4EA]'
                        : 'bg-white hover:bg-[#FFF4EA]/60'
                    }`}
                  >
                    <Avatar
                      name={conv.name}
                      src={contact?.photoUrl ?? conv.photoUrl}
                      size="md"
                      showPresence
                      isOnline={Boolean(contact?.isOnline)}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-semibold text-[#7A3700] truncate">
                          {conv.name}
                        </span>
                        <span
                          className={`text-xs tabular-nums shrink-0 ${
                            conv.unreadCount > 0
                              ? 'text-[#FF7900] font-semibold'
                              : 'text-[#B85A00]'
                          }`}
                        >
                          {lastMsg?.timestamp ?? ''}
                        </span>
                      </div>

                      <div className="mt-1 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 min-w-0">
                          {isMine && lastMsg && (
                            <span
                              className={`inline-flex shrink-0 ${
                                lastMsg.status === 'read'
                                  ? 'text-[#FF7900]'
                                  : 'text-[#B85A00]'
                              }`}
                              aria-label={lastMsg.status ?? 'sent'}
                            >
                              {lastMsg.status === 'sent' ? (
                                <Check className="h-3.5 w-3.5" strokeWidth={2.2} />
                              ) : (
                                <CheckCheck
                                  className="h-3.5 w-3.5"
                                  strokeWidth={lastMsg.status === 'read' ? 2.6 : 2}
                                />
                              )}
                            </span>
                          )}
                          <span
                            className={`text-xs truncate ${
                              conv.unreadCount > 0
                                ? 'text-[#7A3700] font-medium'
                                : 'text-[#9E4A00]'
                            }`}
                          >
                            {lastMsg?.text ?? 'Tap to start messaging'}
                          </span>
                        </div>

                        {conv.unreadCount > 0 && (
                          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FF7900] text-white text-[11px] font-bold flex items-center justify-center tabular-nums shrink-0">
                            {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
