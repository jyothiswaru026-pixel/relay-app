import { ArrowRight } from 'lucide-react';
import { RelayLogo } from './RelayLogo.tsx';

interface WelcomeScreenProps {
  onGetStarted: () => void;
}

export function WelcomeScreen({ onGetStarted }: WelcomeScreenProps) {
  return (
    <div className="min-h-[100dvh] w-full bg-white flex flex-col justify-between">
      {/* Main Centered Welcome Area */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center">
        <div className="max-w-md w-full flex flex-col items-center">
          <RelayLogo size={76} />

          <h1 className="mt-6 text-4xl sm:text-5xl font-bold tracking-tight text-[#7A3700]">
            Relay
          </h1>

          <p className="mt-4 text-base sm:text-lg text-[#9E4A00] leading-relaxed [text-wrap:balance]">
            Simple, fast messaging with the people who matter most. Private
            chats and groups, all in one clean space.
          </p>

          <button
            type="button"
            onClick={onGetStarted}
            className="mt-10 w-full max-w-xs min-h-[52px] px-6 rounded-2xl bg-[#FF7900] hover:bg-[#E66C00] active:scale-[0.99] text-white text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>Get Started</span>
            <ArrowRight className="h-5 w-5" />
          </button>

          <p className="mt-5 text-xs text-[#B85A00]">
            Sign in with your phone number — no password required.
          </p>
        </div>
      </main>

      {/* Subtle Orange Accent Footer Bar */}
      <footer className="py-5 px-6 text-center border-t border-[#FFE2C7]">
        <p className="text-xs font-medium text-[#9E4A00]">
          Relay · Direct & Group Messaging
        </p>
      </footer>
    </div>
  );
}
