import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import { getInitials } from '../lib/relayStorage.ts';

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isGroup?: boolean;
  showPresence?: boolean;
  isOnline?: boolean;
  inverted?: boolean;
}

const SIZE_MAP = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-12 w-12 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-24 w-24 text-2xl',
};

const DOT_MAP = {
  xs: 'h-2 w-2 border',
  sm: 'h-2.5 w-2.5 border-2',
  md: 'h-3 w-3 border-2',
  lg: 'h-3.5 w-3.5 border-2',
  xl: 'h-4 w-4 border-2',
};

export function Avatar({
  name,
  src,
  size = 'md',
  isGroup = false,
  showPresence = false,
  isOnline = false,
  inverted = false,
}: AvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const showImage = Boolean(src) && !imgError;

  const baseTone = inverted
    ? 'bg-white text-[#FF7900] border border-[#FFE2C7]'
    : 'bg-[#FF7900] text-white';

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`${SIZE_MAP[size]} ${
          showImage ? 'bg-[#FFF4EA] border border-[#FFE2C7]' : baseTone
        } flex items-center justify-center rounded-full font-semibold overflow-hidden select-none`}
      >
        {showImage ? (
          <img
            src={src!}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : isGroup ? (
          <Users
            className={
              size === 'xl' ? 'h-10 w-10' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5'
            }
          />
        ) : (
          <span>{getInitials(name)}</span>
        )}
      </div>

      {showPresence && (
        <span
          title={isOnline ? 'Online' : 'Offline'}
          aria-label={isOnline ? 'Online' : 'Offline'}
          className={`${DOT_MAP[size]} absolute bottom-0 right-0 rounded-full ${
            isOnline
              ? 'bg-[#FF7900] border-white'
              : 'bg-white border-[#FF7900]'
          }`}
        />
      )}
    </div>
  );
}
