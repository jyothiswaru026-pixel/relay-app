import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Check, LogOut, Pencil, Phone, Trash2 } from 'lucide-react';
import type { UserAccount } from '../types/relay.ts';
import { compressImageFile } from '../lib/format.ts';
import { Avatar } from './Avatar.tsx';

interface ProfileSettingsScreenProps {
  account: UserAccount;
  onUpdateAccount: (patch: Partial<UserAccount>) => void;
  onLogout: () => void;
}

interface SettingToggleProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

function SettingToggle({
  id,
  label,
  description,
  checked,
  onChange,
}: SettingToggleProps) {
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <label htmlFor={id} className="cursor-pointer min-w-0">
        <p className="text-sm font-semibold text-[#7A3700]">{label}</p>
        <p className="text-xs text-[#9E4A00] mt-0.5">{description}</p>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
          checked
            ? 'bg-[#FF7900] border-[#FF7900]'
            : 'bg-[#FFF4EA] border-[#FFC999]'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full transition-transform ${
            checked ? 'translate-x-6 bg-white' : 'translate-x-1 bg-[#FF7900]'
          }`}
        />
      </button>
    </div>
  );
}

export function ProfileSettingsScreen({
  account,
  onUpdateAccount,
  onLogout,
}: ProfileSettingsScreenProps) {
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(account.displayName);
  const [about, setAbout] = useState(account.about);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDisplayName(account.displayName);
    setAbout(account.about);
  }, [account]);

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);
    try {
      const compressed = await compressImageFile(file, 256);
      onUpdateAccount({ photoUrl: compressed });
      setNotice('Profile photo updated.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load selected image.',
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (displayName.trim().length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }
    onUpdateAccount({
      displayName: displayName.trim(),
      about: about.trim() || 'Available on Relay',
    });
    setEditing(false);
    setNotice('Profile saved.');
  };

  return (
    <div className="h-full overflow-y-auto bg-white">
      <div className="max-w-xl mx-auto px-5 py-6 sm:py-10">
        <h1 className="text-2xl font-bold text-[#7A3700] tracking-tight">
          Profile & Settings
        </h1>

        {/* Profile Card */}
        <section className="mt-6 flex flex-col sm:flex-row items-center gap-5 pb-6 border-b border-[#FFE2C7]">
          <div className="relative">
            <Avatar
              name={account.displayName}
              src={account.photoUrl}
              size="xl"
              showPresence
              isOnline={account.showOnlineStatus}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Change profile photo"
              className="absolute bottom-0 right-0 h-9 w-9 rounded-full bg-white border-2 border-[#FF7900] text-[#FF7900] hover:bg-[#FFF4EA] flex items-center justify-center cursor-pointer"
            >
              <Camera className="h-4 w-4" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handlePhotoUpload}
              className="hidden"
            />
          </div>

          <div className="flex-1 min-w-0 text-center sm:text-left">
            <h2 className="text-xl font-bold text-[#7A3700] truncate">
              {account.displayName}
            </h2>
            <p className="mt-1 text-sm text-[#9E4A00] tabular-nums inline-flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-[#FF7900]" />
              <span>{account.phoneNumber}</span>
            </p>
            <p className="mt-1 text-xs text-[#9E4A00]">{account.about}</p>

            <div className="mt-4 flex flex-wrap items-center justify-center sm:justify-start gap-2">
              {!editing && (
                <button
                  type="button"
                  onClick={() => {
                    setEditing(true);
                    setNotice(null);
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-[#FF7900] hover:bg-[#E66C00] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit Profile</span>
                </button>
              )}
              {account.photoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateAccount({ photoUrl: null });
                    setNotice('Profile photo removed.');
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl border border-[#FFC999] text-[#9E4A00] hover:bg-[#FFF4EA] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove photo</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-[#FF7900] bg-[#FFF4EA] px-4 py-3 text-sm font-medium text-[#7A3700]"
          >
            {error}
          </div>
        )}
        {notice && (
          <div
            role="status"
            className="mt-5 rounded-xl border border-[#FFC999] bg-[#FFF4EA] px-4 py-3 text-sm font-medium text-[#7A3700]"
          >
            {notice}
          </div>
        )}

        {/* Edit Profile Form */}
        {editing && (
          <form
            onSubmit={handleSave}
            className="mt-6 rounded-2xl bg-[#FFF4EA] border border-[#FFE2C7] p-5 space-y-4"
          >
            <div>
              <label
                htmlFor="edit-display-name"
                className="block text-sm font-medium text-[#7A3700] mb-1.5"
              >
                Display name
              </label>
              <input
                id="edit-display-name"
                type="text"
                maxLength={50}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-[#FFC999] bg-white px-4 text-sm text-[#7A3700] focus:outline-none focus:ring-2 focus:ring-[#FF7900]"
                required
              />
            </div>

            <div>
              <label
                htmlFor="edit-about"
                className="block text-sm font-medium text-[#7A3700] mb-1.5"
              >
                About
              </label>
              <input
                id="edit-about"
                type="text"
                maxLength={120}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder="Available on Relay"
                className="w-full min-h-[46px] rounded-xl border border-[#FFC999] bg-white px-4 text-sm text-[#7A3700] placeholder:text-[#B85A00]/60 focus:outline-none focus:ring-2 focus:ring-[#FF7900]"
              />
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="submit"
                className="min-h-[42px] px-5 rounded-xl bg-[#FF7900] hover:bg-[#E66C00] text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Check className="h-4 w-4" />
                <span>Save</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setDisplayName(account.displayName);
                  setAbout(account.about);
                  setError(null);
                }}
                className="min-h-[42px] px-4 rounded-xl border border-[#FFC999] bg-white text-[#7A3700] hover:bg-[#FFF4EA] text-sm font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Settings */}
        <section className="mt-8">
          <h3 className="text-xs font-semibold text-[#B85A00] pb-2 border-b border-[#FFE2C7]">
            Settings
          </h3>
          <div className="divide-y divide-[#FFE2C7]/70">
            <SettingToggle
              id="relay-enter-send"
              label="Enter to send"
              description="Press Enter to send messages, or Shift+Enter for a new line."
              checked={account.enterToSend}
              onChange={(val) => onUpdateAccount({ enterToSend: val })}
            />
            <SettingToggle
              id="relay-online-status"
              label="Show online status"
              description="Display your online dot to contacts while using Relay."
              checked={account.showOnlineStatus}
              onChange={(val) => onUpdateAccount({ showOnlineStatus: val })}
            />
            <SettingToggle
              id="relay-message-sounds"
              label="Message sounds"
              description="Keep subtle sound alerts enabled for incoming messages."
              checked={account.messageSounds}
              onChange={(val) => onUpdateAccount({ messageSounds: val })}
            />
          </div>
        </section>

        {/* Logout */}
        <section className="mt-8 pt-6 border-t border-[#FFE2C7]">
          <button
            type="button"
            onClick={onLogout}
            className="w-full sm:w-auto min-h-[46px] px-6 rounded-2xl border border-[#FF7900] text-[#FF7900] hover:bg-[#FF7900] hover:text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Logout</span>
          </button>
          <p className="mt-2 text-xs text-[#B85A00]">
            Your account ({account.phoneNumber}) stays saved so you can log right
            back in anytime.
          </p>
        </section>
      </div>
    </div>
  );
}
