import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, Camera, Check, Phone } from 'lucide-react';
import { compressImageFile } from '../lib/format.ts';
import { Avatar } from './Avatar.tsx';
import { RelayLogo } from './RelayLogo.tsx';

interface CreateProfileScreenProps {
  formattedPhone: string;
  onBack: () => void;
  onCreateAccount: (displayName: string, photoUrl: string | null) => void;
}

export function CreateProfileScreen({
  formattedPhone,
  onBack,
  onCreateAccount,
}: CreateProfileScreenProps) {
  const [displayName, setDisplayName] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      setError('Please enter your display name (at least 2 characters).');
      return;
    }
    onCreateAccount(trimmed, photoUrl);
  };

  return (
    <div className="min-h-[100dvh] w-full bg-white flex flex-col">
      <header className="h-[64px] px-4 sm:px-6 flex items-center border-b border-[#FFE2C7] shrink-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to phone login"
          className="h-11 w-11 -ml-2 rounded-full hover:bg-[#FFF4EA] text-[#7A3700] flex items-center justify-center transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="ml-2 flex items-center gap-2.5">
          <RelayLogo size={30} />
          <span className="text-base font-bold text-[#7A3700]">Relay</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-md">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#7A3700] tracking-tight">
            Create your profile
          </h1>
          <p className="mt-2 text-sm text-[#9E4A00]">
            Add your name and optional photo so contacts can recognize you.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-[#FF7900] bg-[#FFF4EA] px-4 py-3 text-sm font-medium text-[#7A3700]"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-8 space-y-6" noValidate>
            {/* Photo Upload UI */}
            <div className="flex flex-col items-center">
              <div className="relative">
                <Avatar
                  name={displayName || 'Relay'}
                  src={photoUrl}
                  size="xl"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Upload profile photo"
                  className="absolute bottom-0 right-0 h-9 w-9 rounded-full bg-white border-2 border-[#FF7900] text-[#FF7900] hover:bg-[#FFF4EA] flex items-center justify-center transition-colors cursor-pointer"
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
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-3 text-xs font-semibold text-[#FF7900] hover:underline cursor-pointer"
              >
                {photoUrl ? 'Change profile photo' : 'Upload profile photo'}
              </button>
            </div>

            {/* Display Name */}
            <div>
              <label
                htmlFor="create-display-name"
                className="block text-sm font-medium text-[#7A3700] mb-1.5"
              >
                Display name
              </label>
              <input
                id="create-display-name"
                type="text"
                autoFocus
                autoComplete="name"
                maxLength={50}
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Enter your name"
                className="w-full min-h-[50px] rounded-2xl border border-[#FFC999] bg-white px-4 text-base text-[#7A3700] placeholder:text-[#B85A00]/60 focus:outline-none focus:ring-2 focus:ring-[#FF7900] focus:border-[#FF7900]"
                required
              />
            </div>

            {/* Phone Number Display */}
            <div>
              <span className="block text-sm font-medium text-[#7A3700] mb-1.5">
                Phone number
              </span>
              <div className="w-full min-h-[50px] rounded-2xl border border-[#FFE2C7] bg-[#FFF4EA] px-4 flex items-center gap-2.5 text-sm font-semibold text-[#9E4A00] tabular-nums">
                <Phone className="h-4 w-4 text-[#FF7900]" />
                <span>{formattedPhone}</span>
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[52px] rounded-2xl bg-[#FF7900] hover:bg-[#E66C00] active:scale-[0.99] text-white text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Check className="h-5 w-5" />
              <span>Create Account</span>
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
