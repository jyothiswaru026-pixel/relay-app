interface RelayLogoProps {
  size?: number;
  inverted?: boolean;
}

export function RelayLogo({ size = 40, inverted = false }: RelayLogoProps) {
  const bg = inverted ? '#FFFFFF' : '#FF7900';
  const fg = inverted ? '#FF7900' : '#FFFFFF';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="44" height="44" rx="14" fill={bg} />
      <path
        d="M12.5 15.5C12.5 13.8431 13.8431 12.5 15.5 12.5H28.5C30.1569 12.5 31.5 13.8431 31.5 15.5V24.5C31.5 26.1569 30.1569 27.5 28.5 27.5H20.5L14.5 32.5V27.5C13.3954 27.5 12.5 26.6046 12.5 25.5V15.5Z"
        fill={fg}
      />
      <path
        d="M18.2 20H25.8M25.8 20L22.6 16.8M25.8 20L22.6 23.2"
        stroke={bg}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
