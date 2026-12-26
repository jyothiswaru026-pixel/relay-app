import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, Camera, Check, Search } from 'lucide-react';
import type { Contact } from '../types/relay.ts';
import { compressImageFile } from '../lib/format.ts';
import { Avatar } from './Avatar.tsx';

interface CreateGroupScreenProps {
  contacts: Contact[];
  onCancel: () => void;
  onCreate: (params: {
    name: string;
    photoUrl: string | null;
    memberIds: string[];
  }) => void;
}

export function CreateGroupScreen({
  contacts,
  onCancel,
  onCreate,
}: CreateGroupScreenProps) {
  const [groupName, setGroupName] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        c.phoneNumber.toLowerCase().includes(q),
    );
  }, [contacts, search]);

  const toggleContact = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    if (error) setError(null);
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageFile(file, 256);
      setPhotoUrl(compressed);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load selected image.',
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (groupName.trim().length < 2) {
      setError('Please enter a group name (at least 2 characters).');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Select at least one contact to create a group.');
      return;
    }
    onCreate({
      name: groupName.trim(),
      photoUrl,
      memberIds: selectedIds,
    });
  };

  return (
    <div className="flex flex-col h-full bg-white">
      <header className="h-[64px] px-4 border-b border-[#FFE2C7] flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Back to groups"
          className="h-10 w-10 -ml-2 rounded-full hover:bg-[#FFF4EA] text-[#7A3700] flex items-center justify-center transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-lg font-bold text-[#7A3700]">Create Group</h1>
      </header>

      <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
        <div className="flex-1 overflow-y-auto px-5 py-6 max-w-2xl w-full mx-auto space-y-6">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#FF7900] bg-[#FFF4EA] px-4 py-3 text-sm font-medium text-[#7A3700]"
            >
              {error}
            </div>
          )}

          {/* Group Photo + Name */}
          <div className="flex items-center gap-4">
            <div className="relative">
              <Avatar
                name={groupName || 'Group'}
                src={photoUrl}
                size="lg"
                isGroup
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Upload group photo"
                className="absolute -bottom-1 -right-1 h-8 w-8 rounded-full bg-white border-2 border-[#FF7900] text-[#FF7900] hover:bg-[#FFF4EA] flex items-center justify-center cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handlePhotoUpload}
                className="hidden"
              />
            </div>

            <div className="flex-1 min-w-0">
              <label
                htmlFor="new-group-name"
                className="block text-sm font-medium text-[#7A3700] mb-1.5"
              >
                Group name
              </label>
              <input
                id="new-group-name"
                type="text"
                maxLength={50}
                value={groupName}
                onChange={(e) => {
                  setGroupName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g. Weekend Crew"
                className="w-full min-h-[46px] rounded-xl border border-[#FFC999] bg-white px-4 text-sm text-[#7A3700] placeholder:text-[#B85A00]/60 focus:outline-none focus:ring-2 focus:ring-[#FF7900]"
                required
              />
            </div>
          </div>

          {/* Multi-Select Contacts */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="text-sm font-semibold text-[#7A3700]">
                Select contacts ({selectedIds.length} selected)
              </h2>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-xs font-semibold text-[#FF7900] hover:underline cursor-pointer"
                >
                  Clear all
                </button>
              )}
            </div>

            <div className="relative mb-3">
              <Search
                className="h-4 w-4 text-[#B85A00] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search contacts by name or phone..."
                className="w-full min-h-[42px] rounded-xl bg-[#FFF4EA] border border-[#FFE2C7] pl-10 pr-4 text-sm text-[#7A3700] placeholder:text-[#B85A00]/70 focus:outline-none focus:ring-2 focus:ring-[#FF7900] focus:bg-white"
              />
            </div>

            <ul className="border border-[#FFE2C7] rounded-2xl divide-y divide-[#FFE2C7]/70 overflow-hidden">
              {filteredContacts.map((contact) => {
                const selected = selectedIds.includes(contact.id);
                return (
                  <li key={contact.id}>
                    <button
                      type="button"
                      onClick={() => toggleContact(contact.id)}
                      className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#FFF4EA]'
                          : 'bg-white hover:bg-[#FFF4EA]/60'
                      }`}
                    >
                      <Avatar
                        name={contact.displayName}
                        src={contact.photoUrl}
                        size="sm"
                        showPresence
                        isOnline={contact.isOnline}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[#7A3700] truncate">
                          {contact.displayName}
                        </p>
                        <p className="text-xs text-[#9E4A00] tabular-nums truncate">
                          {contact.phoneNumber}
                        </p>
                      </div>
                      <span
                        className={`h-6 w-6 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                          selected
                            ? 'bg-[#FF7900] border-[#FF7900] text-white'
                            : 'bg-white border-[#FFC999]'
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                      </span>
                    </button>
                  </li>
                );
              })}
              {filteredContacts.length === 0 && (
                <li className="px-4 py-8 text-center text-sm text-[#9E4A00]">
                  No contacts match your search.
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* Sticky Bottom CTA */}
        <div className="px-5 py-4 border-t border-[#FFE2C7] bg-white shrink-0 pb-safe">
          <div className="max-w-2xl mx-auto flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[46px] px-5 rounded-xl border border-[#FFC999] text-[#7A3700] hover:bg-[#FFF4EA] text-sm font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[46px] px-6 rounded-xl bg-[#FF7900] hover:bg-[#E66C00] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Create Group
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
