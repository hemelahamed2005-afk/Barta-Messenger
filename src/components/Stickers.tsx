import React from 'react';

export interface StickerDef {
  id: string;
  label: string;
  bg: string;
  accent: string;
  caption: string;
}

export const STICKER_PACK: StickerDef[] = [
  { id: 'thumbs_up', label: 'Awesome', bg: '#DCF8C6', accent: '#008069', caption: 'ALL GOOD!' },
  { id: 'encrypted', label: 'Private', bg: '#E0F2FE', accent: '#0284C7', caption: 'E2EE LOCKED' },
  { id: 'on_my_way', label: 'On My Way', bg: '#FEF3C7', accent: '#D97706', caption: 'ON MY WAY' },
  { id: 'coffee', label: 'Coffee Break', bg: '#FCE7F3', accent: '#BE185D', caption: 'COFFEE TIME' },
  { id: 'celebrate', label: 'Congrats', bg: '#EDE9FE', accent: '#6D28D9', caption: 'CELEBRATE' },
  { id: 'heart', label: 'Thanks', bg: '#FFE4E6', accent: '#E11D48', caption: 'THANK YOU' },
];

export const StickerGraphic: React.FC<{ stickerId: string; size?: 'sm' | 'lg' }> = ({
  stickerId,
  size = 'lg',
}) => {
  const def = STICKER_PACK.find((s) => s.id === stickerId) || STICKER_PACK[0];
  const dims = size === 'sm' ? 'w-14 h-14' : 'w-28 h-28';

  return (
    <div
      className={`${dims} rounded-2xl flex flex-col items-center justify-center p-2 select-none border border-black/5`}
      style={{ backgroundColor: def.bg, color: def.accent }}
    >
      <svg viewBox="0 0 48 48" className={size === 'sm' ? 'w-7 h-7' : 'w-14 h-14'} fill="none">
        {stickerId === 'thumbs_up' && (
          <path
            d="M14 22v18H8V22h6zm4 18h14.5c2 0 3.7-1.3 4.2-3.2l2.8-10.5c.7-2.6-1.2-5.3-4-5.3H27l1.5-7.4c.3-1.4-.6-2.8-2-3.1l-1.3-.3L18 22v18z"
            fill="currentColor"
          />
        )}
        {stickerId === 'encrypted' && (
          <>
            <rect x="10" y="20" width="28" height="20" rx="5" fill="currentColor" />
            <path d="M16 20v-5a8 8 0 0 1 16 0v5" stroke="currentColor" strokeWidth="4" />
            <circle cx="24" cy="30" r="3" fill={def.bg} />
          </>
        )}
        {stickerId === 'on_my_way' && (
          <>
            <circle cx="24" cy="24" r="16" stroke="currentColor" strokeWidth="4" />
            <path d="M24 14v10l7 5" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          </>
        )}
        {stickerId === 'coffee' && (
          <>
            <path d="M10 20h22v12a9 9 0 0 1-9 9h-4a9 9 0 0 1-9-9V20z" fill="currentColor" />
            <path d="M32 23h4a4 4 0 0 1 0 8h-4" stroke="currentColor" strokeWidth="3.5" />
            <path d="M16 12c0-2 2-3 2-5M24 12c0-2 2-3 2-5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </>
        )}
        {stickerId === 'celebrate' && (
          <path
            d="M24 6l4.6 9.4 10.4 1.5-7.5 7.3 1.8 10.3L24 29.6l-9.3 4.9 1.8-10.3L9 16.9l10.4-1.5L24 6z"
            fill="currentColor"
          />
        )}
        {stickerId === 'heart' && (
          <path
            d="M24 41S8 30.8 8 18.5C8 13.2 12.2 9 17.5 9c3 0 5.7 1.5 6.5 3.6C24.8 10.5 27.5 9 30.5 9 35.8 9 40 13.2 40 18.5 40 30.8 24 41 24 41z"
            fill="currentColor"
          />
        )}
      </svg>
      <span className="mt-1 font-bold tracking-tight text-[10px]">{def.caption}</span>
    </div>
  );
};
