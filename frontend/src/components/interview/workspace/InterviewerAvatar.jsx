import React from 'react';

// Original robot illustration. `mood` is speaking | listening | thinking | idle.
export default function InterviewerAvatar({ mood }) {
  return (
    <svg viewBox="0 0 240 240" className="h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id="bot-shell" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d9dcf5" />
        </linearGradient>
      </defs>
      {(mood === 'speaking' || mood === 'listening') && (
        <g className="iv-ring" fill="none" stroke={mood === 'speaking' ? '#8b5cf6' : '#06b6d4'} strokeWidth="2">
          <circle cx="120" cy="106" r="92" />
        </g>
      )}
      <g className="iv-float">
        <line x1="120" y1="34" x2="120" y2="52" stroke="#c4b5fd" strokeWidth="5" strokeLinecap="round" />
        <circle cx="120" cy="30" r="8" fill="#22d3ee" />
        <rect x="56" y="50" width="128" height="100" rx="44" fill="url(#bot-shell)" />
        <rect x="44" y="84" width="16" height="34" rx="8" fill="#8b5cf6" />
        <rect x="180" y="84" width="16" height="34" rx="8" fill="#8b5cf6" />
        <rect x="70" y="66" width="100" height="68" rx="30" fill="#141233" />
        <g className="iv-blink" stroke="#22d3ee" strokeWidth="7" strokeLinecap="round" fill="none">
          <path d="M90 96 q9 -12 18 0" />
          <path d="M132 96 q9 -12 18 0" />
        </g>
        {mood === 'speaking' ? (
          <ellipse className="iv-talk" cx="120" cy="115" rx="13" ry="7" fill="#22d3ee" />
        ) : (
          <path d="M107 112 q13 11 26 0" stroke="#22d3ee" strokeWidth="5" strokeLinecap="round" fill="none" />
        )}
        <path d="M72 160 q48 -16 96 0 q14 40 -8 58 h-80 q-22 -18 -8 -58z" fill="url(#bot-shell)" />
        <path d="M120 172 l5 13 13 5 -13 5 -5 13 -5 -13 -13 -5 13 -5z" fill="#6366f1" />
      </g>
    </svg>
  );
}
