import { useMemo, useState } from 'react';
import { Plus, Search, Users } from 'lucide-react';
import type { Conversation } from '../types/relay.ts';
import { Avatar } from './Avatar.tsx';

interface GroupsScreenProps {
  conversations: Conversation[];
  selectedId: string | null;
  onSelectGroup: (conversation: Conversation) => void;
  onCreateGroup: () => void;
}

export function GroupsScreen({
  conversations,
  selectedId,
  onSelectGroup,
  onCreateGroup,
}: GroupsScreenProps) {
  const [search, setSearch] = useState('');

  const groups = useMemo(() => {
    const base = conversations
      .filter((c) => c.type === 'group')
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((g) => {
      if (g.name.toLowerCase().includes(q)) return true;
      const lastText = g.messages[g.messages.length - 1]?.text ?? '';
      return lastText.toLowerCase().includes(q);
    });
  }, [conversations, search]);

  return (
    <div className="flex flex-col h-full bg-white">
      <header className="px-4 pt-4 pb-3 border-b border-[#FFE2C7] shrink-0">
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <h1 className="text-xl font-bold text-[#7A3700] tracking-tight">
            Groups
          </h1>
          <button
            type="button"
            onClick={onCreateGroup}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#FF7900] hover:bg-[#E66C00] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Create Group</span>
          </button>
        </div>

        <div className="relative">
          <Search
            className="h-4 w-4 text-[#B85A00] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search groups..."
            aria-label="Search groups"
            className="w-full min-h-[42px] rounded-xl bg-[#FFF4EA] border border-[#FFE2C7] pl-10 pr-4 text-sm text-[#7A3700] placeholder:text-[#B85A00]/70 focus:outline-none focus:ring-2 focus:ring-[#FF7900] focus:bg-white"
          />
        </div>
      </header>

      <div className="flex-1 overflow-y-auto">
        {groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center px-6 py-16">
            <div className="h-14 w-14 rounded-2xl bg-[#FFF4EA] text-[#FF7900] flex items-center justify-center mb-4">
              <Users className="h-7 w-7" />
            </div>
            <h2 className="text-base font-bold text-[#7A3700]">
              {search.trim() ? 'No matching groups' : 'No groups yet'}
            </h2>
            <p className="mt-1.5 text-sm text-[#9E4A00] max-w-[260px]">
              {search.trim()
                ? 'Try a different group name.'
                : 'Create a group to bring multiple contacts into one conversation.'}
            </p>
            {!search.trim() && (
              <button
                type="button"
                onClick={onCreateGroup}
                className="mt-5 min-h-[42px] px-5 rounded-xl bg-[#FF7900] hover:bg-[#E66C00] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Create Group
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[#FFE2C7]/70">
            {groups.map((group) => {
              const lastMsg = group.messages[group.messages.length - 1];
              const isSelected = group.id === selectedId;
              const preview = lastMsg
                ? `${
                    lastMsg.senderId === 'me'
                      ? 'You'
                      : lastMsg.senderName.split(' ')[0]
                  }: ${lastMsg.text}`
                : `${group.memberIds.length + 1} members`;

              return (
                <li key={group.id}>
                  <button
                    type="button"
                    onClick={() => onSelectGroup(group)}
                    className={`w-full flex items-center gap-3.5 px-4 py-3.5 text-left transition-colors min-h-[74px] cursor-pointer ${
                      isSelected
                        ? 'bg-[#FFF4EA]'
                        : 'bg-white hover:bg-[#FFF4EA]/60'
                    }`}
                  >
                    <Avatar
                      name={group.name}
                      src={group.photoUrl}
                      size="md"
                      isGroup
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-semibold text-[#7A3700] truncate">
                          {group.name}
                        </span>
                        <span
                          className={`text-xs tabular-nums shrink-0 ${
                            group.unreadCount > 0
                              ? 'text-[#FF7900] font-semibold'
                              : 'text-[#B85A00]'
                          }`}
                        >
                          {lastMsg?.timestamp ?? ''}
                        </span>
                      </div>

                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span
                          className={`text-xs truncate ${
                            group.unreadCount > 0
                              ? 'text-[#7A3700] font-medium'
                              : 'text-[#9E4A00]'
                          }`}
                        >
                          {preview}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-[#B85A00] tabular-nums whitespace-nowrap">
                            {group.messages.length}{' '}
                            {group.messages.length === 1 ? 'msg' : 'msgs'}
                          </span>
                          {group.unreadCount > 0 && (
                            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FF7900] text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
                              {group.unreadCount > 99 ? '99+' : group.unreadCount}
                            </span>
                          )}
                        </div>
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
