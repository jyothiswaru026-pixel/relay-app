import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, Phone } from 'lucide-react';
import { COUNTRY_CODES } from '../data/mockData.ts';
import {
  formatDisplayPhone,
  normalizePhoneNumber,
} from '../lib/relayStorage.ts';
import { RelayLogo } from './RelayLogo.tsx';

interface PhoneLoginScreenProps {
  initialCountryCode?: string;
  initialPhone?: string;
  onBack: () => void;
  onContinue: (normalizedPhone: string, formattedPhone: string, countryCode: string, rawDigits: string) => void;
}

export function PhoneLoginScreen({
  initialCountryCode = '+91',
  initialPhone = '',
  onBack,
  onContinue,
}: PhoneLoginScreenProps) {
  const [countryCode, setCountryCode] = useState(initialCountryCode);
  const [phoneDigits, setPhoneDigits] = useState(initialPhone);
  const [error, setError] = useState<string | null>(null);

  const handlePhoneChange = (value: string) => {
    const onlyDigits = value.replace(/\D/g, '').slice(0, 15);
    setPhoneDigits(onlyDigits);
    if (error) setError(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = phoneDigits.replace(/\D/g, '');
    if (cleaned.length < 7) {
      setError('Please enter a valid phone number.');
      return;
    }
    const normalized = normalizePhoneNumber(countryCode, cleaned);
    const formatted = formatDisplayPhone(countryCode, cleaned);
    onContinue(normalized, formatted, countryCode, cleaned);
  };

  return (
    <div className="min-h-[100dvh] w-full bg-white flex flex-col">
      {/* Compact Header */}
      <header className="h-[64px] px-4 sm:px-6 flex items-center border-b border-[#FFE2C7] shrink-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to welcome"
          className="h-11 w-11 -ml-2 rounded-full hover:bg-[#FFF4EA] text-[#7A3700] flex items-center justify-center transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="ml-2 flex items-center gap-2.5">
          <RelayLogo size={30} />
          <span className="text-base font-bold text-[#7A3700]">Relay</span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-md">
          <div className="h-12 w-12 rounded-2xl bg-[#FFF4EA] text-[#FF7900] flex items-center justify-center mb-6">
            <Phone className="h-6 w-6" />
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-[#7A3700] tracking-tight">
            Enter your phone number
          </h1>
          <p className="mt-2 text-sm text-[#9E4A00] leading-relaxed">
            Use your phone number to access your account or create a new one. No
            password or verification code needed.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-[#FF7900] bg-[#FFF4EA] px-4 py-3 text-sm font-medium text-[#7A3700]"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-7 space-y-5" noValidate>
            <div>
              <label
                htmlFor="country-code"
                className="block text-sm font-medium text-[#7A3700] mb-2"
              >
                Phone number
              </label>
              <div className="flex gap-2.5">
                {/* Country Code Selector */}
                <div className="relative w-[112px] shrink-0">
                  <select
                    id="country-code"
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    aria-label="Country code"
                    className="w-full min-h-[52px] appearance-none rounded-2xl border border-[#FFC999] bg-[#FFF4EA] pl-4 pr-9 text-sm font-semibold text-[#7A3700] focus:outline-none focus:ring-2 focus:ring-[#FF7900] focus:bg-white cursor-pointer"
                  >
                    {COUNTRY_CODES.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.code}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="h-4 w-4 text-[#9E4A00] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                </div>

                {/* Digits Input */}
                <input
                  id="phone-number-input"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  autoFocus
                  value={phoneDigits}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  placeholder="98765 43210"
                  aria-label="Phone number"
                  className="flex-1 min-w-0 min-h-[52px] rounded-2xl border border-[#FFC999] bg-white px-4 text-base font-medium text-[#7A3700] tabular-nums placeholder:text-[#B85A00]/60 focus:outline-none focus:ring-2 focus:ring-[#FF7900] focus:border-[#FF7900]"
                />
              </div>
              <p className="mt-2 text-xs text-[#B85A00]">
                {COUNTRY_CODES.find((c) => c.code === countryCode)?.country ?? ''}
                {' · '}
                Returning numbers open your saved account directly.
              </p>
            </div>

            <button
              type="submit"
              className="w-full min-h-[52px] rounded-2xl bg-[#FF7900] hover:bg-[#E66C00] active:scale-[0.99] text-white text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Continue</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
