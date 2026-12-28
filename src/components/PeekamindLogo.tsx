import React from 'react';

export const PeekamindLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  if (compact) {
    return (
      <div className="inline-flex items-center gap-2 select-none">
        <svg width="28" height="28" viewBox="0 0 40 40" aria-hidden="true" className="shrink-0">
          <rect x="4" y="6" width="32" height="30" rx="9" fill="#38C693" />
          <rect x="4" y="28" width="32" height="8" rx="4" fill="#259A70" opacity="0.55" />
          <circle cx="14.5" cy="19" r="4.2" fill="#FFFDF8" />
          <circle cx="25.5" cy="19" r="4.2" fill="#FFFDF8" />
          <circle cx="15" cy="19.3" r="2.2" fill="#1F2933" />
          <circle cx="26" cy="19.3" r="2.2" fill="#1F2933" />
          <circle cx="15.8" cy="18.3" r="0.9" fill="#FFFFFF" />
          <circle cx="26.8" cy="18.3" r="0.9" fill="#FFFFFF" />
          <path d="M16 26 Q20 29.5 24 26" stroke="#1F2933" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M20 6 Q20 2 24 2" stroke="#259A70" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <ellipse cx="26" cy="2.5" rx="3.5" ry="2" fill="#52D681" transform="rotate(-18 26 2.5)" />
        </svg>
        <span className="font-display text-lg font-bold tracking-tight text-[#1F2933] whitespace-nowrap">
          Peekamind
        </span>
      </div>
    );
  }

  return (
    <svg
      viewBox="0 0 420 118"
      className="w-full max-w-[360px] h-auto drop-shadow-[0_4px_0_rgba(31,41,51,0.12)]"
      role="img"
      aria-label="Peekamind: 3D Brain Puzzle"
    >
      {/* Cute Mint Cube Emblem */}
      <g transform="translate(8, 12)">
        <rect x="4" y="14" width="76" height="72" rx="22" fill="#259A70" />
        <rect x="4" y="8" width="76" height="70" rx="22" fill="#38C693" />
        {/* Sprout */}
        <path d="M42 9 C42 2 46 0 51 2" stroke="#259A70" strokeWidth="4" strokeLinecap="round" fill="none" />
        <ellipse cx="56" cy="3" rx="8" ry="4.5" fill="#F4B92E" transform="rotate(-22 56 3)" />
        {/* Eyes */}
        <circle cx="28" cy="40" r="10.5" fill="#FFFDF8" />
        <circle cx="56" cy="40" r="10.5" fill="#FFFDF8" />
        <circle cx="29.5" cy="41" r="5.5" fill="#1F2933" />
        <circle cx="57.5" cy="41" r="5.5" fill="#1F2933" />
        <circle cx="31.5" cy="38.5" r="2.2" fill="#FFFFFF" />
        <circle cx="59.5" cy="38.5" r="2.2" fill="#FFFFFF" />
        {/* Rosy cheeks */}
        <ellipse cx="18" cy="52" rx="6" ry="3.5" fill="#FF9AA2" opacity="0.85" />
        <ellipse cx="66" cy="52" rx="6" ry="3.5" fill="#FF9AA2" opacity="0.85" />
        {/* Smile */}
        <path d="M35 55 Q42 63 49 55" stroke="#1F2933" strokeWidth="3.8" strokeLinecap="round" fill="none" />
      </g>

      {/* Wordmark */}
      <text
        x="104"
        y="68"
        fontFamily="Fredoka, Plus Jakarta Sans, sans-serif"
        fontSize="58"
        fontWeight="700"
        letterSpacing="-1.2"
        fill="#1F2933"
      >
        Peekamind
      </text>
      <text
        x="107"
        y="94"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontSize="16"
        fontWeight="700"
        letterSpacing="2.2"
        fill="#259A70"
      >
        3D BRAIN PUZZLE
      </text>
    </svg>
  );
};
