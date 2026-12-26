import { MessageCircle, User, UserPlus, Users, type LucideIcon } from 'lucide-react';
import type { MainTab, UserAccount } from '../types/relay.ts';
import { Avatar } from './Avatar.tsx';
import { RelayLogo } from './RelayLogo.tsx';

const TABS: Array<{ id: MainTab; label: string; icon: LucideIcon }> = [
  { id: 'chats', label: 'Chats', icon: MessageCircle },
  { id: 'groups', label: 'Groups', icon: Users },
  { id: 'contacts', label: 'Contacts', icon: UserPlus },
  { id: 'profile', label: 'Profile', icon: User },
];

interface NavProps {
  activeTab: MainTab;
  onChange: (tab: MainTab) => void;
  chatsUnread: number;
  groupsUnread: number;
}

export function MobileBottomNav({
  activeTab,
  onChange,
  chatsUnread,
  groupsUnread,
}: NavProps) {
  return (
    <nav
      aria-label="Bottom navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[64px] bg-white border-t border-[#FFE2C7] grid grid-cols-4 items-center pb-safe"
    >
      {TABS.map(({ id, label, icon: Icon }) => {
        const active = activeTab === id;
        const badge =
          id === 'chats' ? chatsUnread : id === 'groups' ? groupsUnread : 0;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-current={active ? 'page' : undefined}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              active ? 'text-[#FF7900]' : 'text-[#9E4A00]'
            }`}
          >
            <div className="relative">
              <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.9} />
              {badge > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#FF7900] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {badge > 99 ? '99+' : badge}
                </span>
              )}
            </div>
            <span
              className={`text-[11px] leading-tight whitespace-nowrap ${
                active ? 'font-bold' : 'font-medium'
              }`}
            >
              {label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

interface DesktopRailProps extends NavProps {
  account: UserAccount;
}

export function DesktopNavRail({
  activeTab,
  onChange,
  chatsUnread,
  groupsUnread,
  account,
}: DesktopRailProps) {
  return (
    <nav
      aria-label="Main navigation"
      className="hidden lg:flex w-[76px] bg-[#FF7900] text-white flex-col items-center justify-between py-5 shrink-0"
    >
      <div className="flex flex-col items-center gap-6">
        <button
          type="button"
          onClick={() => onChange('chats')}
          aria-label="Relay home"
          className="cursor-pointer rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <RelayLogo size={40} inverted />
        </button>

        <div className="flex flex-col items-center gap-2">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            const badge =
              id === 'chats' ? chatsUnread : id === 'groups' ? groupsUnread : 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChange(id)}
                title={label}
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                className={`relative h-12 w-12 rounded-2xl flex items-center justify-center transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[#FF7900]'
                    : 'text-white hover:bg-white/20'
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 2} />
                {badge > 0 && !active && (
                  <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-white text-[#FF7900] text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={() => onChange('profile')}
        title={account.displayName}
        aria-label="Open profile"
        className="cursor-pointer rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <Avatar
          name={account.displayName}
          src={account.photoUrl}
          size="sm"
          inverted
        />
      </button>
    </nav>
  );
}
