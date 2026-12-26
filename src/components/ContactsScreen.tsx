import { useMemo, useState } from 'react';
import { MessageCircle, Phone, Search, UserSearch, X } from 'lucide-react';
import type { Contact } from '../types/relay.ts';
import { Avatar } from './Avatar.tsx';

interface ContactsScreenProps {
  contacts: Contact[];
  onStartChat: (contact: Contact) => void;
}

export function ContactsScreen({ contacts, onStartChat }: ContactsScreenProps) {
  const [search, setSearch] = useState('');
  const [previewContact, setPreviewContact] = useState<Contact | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const digitsQuery = search.replace(/\D/g, '');
    if (!q) return contacts;
    return contacts.filter((c) => {
      if (c.displayName.toLowerCase().includes(q)) return true;
      if (c.phoneNumber.toLowerCase().includes(q)) return true;
      if (digitsQuery && c.phoneNumber.replace(/\D/g, '').includes(digitsQuery)) {
        return true;
      }
      return false;
    });
  }, [contacts, search]);

  return (
    <div className="flex flex-col h-full bg-white">
      <header className="px-4 pt-4 pb-3 border-b border-[#FFE2C7] shrink-0">
        <div className="flex items-center justify-between mb-3.5">
          <h1 className="text-xl font-bold text-[#7A3700] tracking-tight">
            Contacts
          </h1>
          <span className="text-xs font-medium text-[#B85A00] tabular-nums">
            {contacts.length} people
          </span>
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
            placeholder="Search by name or phone number..."
            aria-label="Search contacts by name or phone number"
            className="w-full min-h-[42px] rounded-xl bg-[#FFF4EA] border border-[#FFE2C7] pl-10 pr-4 text-sm text-[#7A3700] placeholder:text-[#B85A00]/70 focus:outline-none focus:ring-2 focus:ring-[#FF7900] focus:bg-white"
          />
        </div>
      </header>

      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center px-6 py-16">
            <div className="h-14 w-14 rounded-2xl bg-[#FFF4EA] text-[#FF7900] flex items-center justify-center mb-4">
              <UserSearch className="h-7 w-7" />
            </div>
            <h2 className="text-base font-bold text-[#7A3700]">
              No contacts found
            </h2>
            <p className="mt-1.5 text-sm text-[#9E4A00] max-w-[260px]">
              Try searching by a different name or phone number.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#FFE2C7]/70">
            {filtered.map((contact) => (
              <li
                key={contact.id}
                className="flex items-center gap-3 px-4 py-3 hover:bg-[#FFF4EA]/60 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setPreviewContact(contact)}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer min-h-[48px]"
                >
                  <Avatar
                    name={contact.displayName}
                    src={contact.photoUrl}
                    size="md"
                    showPresence
                    isOnline={contact.isOnline}
                  />
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-[#7A3700] truncate">
                      {contact.displayName}
                    </p>
                    <p className="text-xs text-[#9E4A00] tabular-nums truncate">
                      {contact.phoneNumber} · {contact.isOnline ? 'Online' : 'Offline'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onStartChat(contact)}
                  className="min-h-[38px] px-3.5 rounded-xl border border-[#FF7900] text-[#FF7900] hover:bg-[#FF7900] hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Start Chat</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Contact Profile Preview Modal */}
      {previewContact && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#7A3700]/35 px-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${previewContact.displayName} profile`}
          onClick={() => setPreviewContact(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white border border-[#FFE2C7] p-6 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewContact(null)}
              aria-label="Close profile preview"
              className="absolute top-3 right-3 h-10 w-10 rounded-full hover:bg-[#FFF4EA] text-[#9E4A00] flex items-center justify-center cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex flex-col items-center text-center pt-2">
              <Avatar
                name={previewContact.displayName}
                src={previewContact.photoUrl}
                size="xl"
                showPresence
                isOnline={previewContact.isOnline}
              />
              <h3 className="mt-4 text-xl font-bold text-[#7A3700]">
                {previewContact.displayName}
              </h3>
              <p className="mt-1 text-sm text-[#9E4A00] tabular-nums inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-[#FF7900]" />
                <span>{previewContact.phoneNumber}</span>
              </p>
              <p
                className={`mt-1 text-xs font-semibold ${
                  previewContact.isOnline ? 'text-[#FF7900]' : 'text-[#B85A00]'
                }`}
              >
                {previewContact.isOnline ? 'Online' : previewContact.lastSeen}
              </p>

              <div className="mt-5 w-full rounded-2xl bg-[#FFF4EA] border border-[#FFE2C7] p-4 text-left">
                <p className="text-xs font-medium text-[#B85A00]">About</p>
                <p className="mt-1 text-sm text-[#7A3700]">
                  {previewContact.about}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  const target = previewContact;
                  setPreviewContact(null);
                  onStartChat(target);
                }}
                className="mt-5 w-full min-h-[48px] rounded-2xl bg-[#FF7900] hover:bg-[#E66C00] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Start Chat</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
