import React from 'react';
import {
  CircleDashed,
  Laptop,
  Lock,
  MessageSquare,
  Moon,
  Phone,
  Settings,
  Star,
  Sun,
} from 'lucide-react';
import type { LocalAccount } from '../types.ts';
import { PWAInstallButton } from './PWAInstallModal.tsx';

export type NavSection =
  | 'chats'
  | 'status'
  | 'calls'
  | 'meta-ai'
  | 'starred'
  | 'locked'
  | 'devices';

interface NavRailProps {
  account: LocalAccount;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  unreadTotal: number;
  statusCount: number;
  lockedCount: number;
  darkMode: boolean;
  onToggleDark: () => void;
  onOpenSettings: () => void;
  onOpenInstallGuide: () => void;
}

export const MetaAiRingIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="metaAiGrad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0082FB" />
        <stop offset="50%" stopColor="#00C6FF" />
        <stop offset="100%" stopColor="#00A884" />
      </linearGradient>
    </defs>
    <circle cx="12" cy="12" r="8.5" stroke="url(#metaAiGrad)" strokeWidth="3.2" />
  </svg>
);

export const NavRail: React.FC<NavRailProps> = ({
  account,
  activeSection,
  onSelectSection,
  unreadTotal,
  statusCount,
  lockedCount,
  darkMode,
  onToggleDark,
  onOpenSettings,
  onOpenInstallGuide,
}) => {
  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'chats', label: 'Chats', icon: <MessageSquare className="w-5 h-5" />, badge: unreadTotal },
    { id: 'status', label: 'Status', icon: <CircleDashed className="w-5 h-5" />, badge: statusCount },
    { id: 'calls', label: 'Calls', icon: <Phone className="w-5 h-5" /> },
    { id: 'meta-ai', label: 'Meta AI', icon: <MetaAiRingIcon className="w-5 h-5" /> },
    { id: 'starred', label: 'Starred', icon: <Star className="w-5 h-5" /> },
    { id: 'locked', label: 'Locked', icon: <Lock className="w-5 h-5" />, badge: lockedCount },
    { id: 'devices', label: 'Devices', icon: <Laptop className="w-5 h-5" /> },
  ];

  return (
    <nav
      aria-label="Primary navigation"
      className="hidden md:flex flex-col items-center justify-between w-[62px] py-3 bg-[#F0F2F5] dark:bg-[#202C33] border-r border-slate-200 dark:border-slate-800 shrink-0 select-none"
    >
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={() => onSelectSection('chats')}
          title="Barta"
          aria-label="Barta Home"
          className="w-10 h-10 mb-1 rounded-xl overflow-hidden shadow-xs hover:opacity-90 transition-opacity cursor-pointer"
        >
          <img
            src="/assets/aistudio/image_647ba41f.png"
            alt="Barta logo"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </button>
        {navItems.map((item) => {
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              title={item.label}
              aria-label={item.label}
              className={`relative w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                active
                  ? 'bg-[#D9FDD3] dark:bg-[#005C4B] text-[#008069] dark:text-[#25D366]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              {item.icon}
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#25D366] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-2">
        <PWAInstallButton compact onOpenGuide={onOpenInstallGuide} className="w-11 h-11" />
        <button
          type="button"
          onClick={onToggleDark}
          title={darkMode ? 'Light theme' : 'Dark theme'}
          aria-label="Toggle theme"
          className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title="Settings & Accounts"
          aria-label="Settings"
          className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <Settings className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title={`${account.displayName} (@${account.handle})`}
          className="w-9 h-9 mt-1 rounded-full flex items-center justify-center text-white text-xs font-semibold cursor-pointer ring-2 ring-transparent hover:ring-[#00A884]"
          style={{ backgroundColor: account.avatarColor }}
        >
          {account.displayName.slice(0, 2).toUpperCase()}
        </button>
      </div>
    </nav>
  );
};
