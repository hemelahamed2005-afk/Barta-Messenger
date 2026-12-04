import React, { useRef, useState } from 'react';
import { Lock, Video, Timer, Feather, ArrowRight, Upload, Laptop } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallModal.tsx';

interface OnboardingViewProps {
  onRegister: (displayName: string, handle: string) => Promise<unknown>;
  onImportBackup: (jsonRaw: string) => void;
  onClaimCompanion: (code: string, deviceLabel: string) => Promise<void>;
  onOpenInstallGuide: () => void;
  inviteCode?: string | null;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  onRegister,
  onImportBackup,
  onClaimCompanion,
  onOpenInstallGuide,
  inviteCode,
}) => {
  const [mode, setMode] = useState<'create' | 'companion'>('create');
  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [linkCode, setLinkCode] = useState('');
  const [deviceLabel, setDeviceLabel] = useState('Desktop Browser');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'companion') {
      setBusy(true);
      try {
        await onClaimCompanion(linkCode, deviceLabel);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Companion linking failed.');
        setBusy(false);
      }
      return;
    }

    const derivedHandle =
      handle.trim() ||
      displayName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '')
        .slice(0, 20);

    if (!displayName.trim() || !derivedHandle) {
      setError('Enter a display name and handle to generate your encryption keys.');
      return;
    }

    setBusy(true);
    try {
      await onRegister(displayName.trim(), derivedHandle);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create identity.');
      setBusy(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      onImportBackup(text);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import key backup.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F0F2F5] dark:bg-[#0B141A] text-slate-900 dark:text-slate-100 flex flex-col justify-between p-6 md:p-12">
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between gap-8 pb-6 border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <img
            src="/assets/aistudio/image_647ba41f.png"
            alt="Barta logo"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-xl object-cover shrink-0"
          />
          <span className="text-lg font-bold tracking-tight">Barta</span>
        </div>
        <div className="flex items-center gap-4">
          <div className="hidden sm:flex text-xs text-slate-500 dark:text-slate-400 items-center gap-2 whitespace-nowrap">
            <span>Web Crypto ECDH P-256</span>
            <span aria-hidden="true">·</span>
            <span>Multi-device &amp; Meta AI</span>
          </div>
          <PWAInstallButton onOpenGuide={onOpenInstallGuide} />
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto my-auto py-10 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-7 space-y-8">
          <div className="space-y-4">
            {inviteCode && (
              <p className="text-sm font-medium text-[#008069] dark:text-[#25D366]">
                Group invite detected ({inviteCode}) — sign in or link a device to join
              </p>
            )}
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1] text-balance">
              Private messaging, group calls, and Meta AI in one fast workspace.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
              Built with device-native end-to-end encryption, companion multi-device linking, disappearing timers, 24-hour status updates, and 8-person WebRTC video calls.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Lock className="w-4 h-4 text-[#00A884] shrink-0" />
                <span>E2EE, Chat Lock &amp; 2FA</span>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                Two-step PIN protection, passcode-locked chats, and granular last-seen &amp; read-receipt privacy controls.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Video className="w-4 h-4 text-[#00A884] shrink-0" />
                <span>8-Person Group Video &amp; Status</span>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                WebRTC group calls with screen sharing alongside 24-hour text, photo, and video status stories.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Laptop className="w-4 h-4 text-[#00A884] shrink-0" />
                <span>Companion &amp; Multi-Account</span>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                Link up to 4 independent companion devices or switch between Personal and Work accounts instantly.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Timer className="w-4 h-4 text-[#00A884] shrink-0" />
                <span>Disappearing &amp; View-Once Audio</span>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                Synced local and server TTL auto-purge, message pinning, 15-minute edits, and view-once voice notes.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('create');
                  setError(null);
                }}
                className={`h-9 rounded-lg text-xs font-semibold cursor-pointer ${
                  mode === 'create'
                    ? 'bg-white dark:bg-[#111B21] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                New Account
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('companion');
                  setError(null);
                }}
                className={`h-9 rounded-lg text-xs font-semibold cursor-pointer ${
                  mode === 'companion'
                    ? 'bg-white dark:bg-[#111B21] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Link Companion Device
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'create' ? (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                      Display name
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Nadia Rahman"
                      maxLength={40}
                      className="w-full h-11 px-3.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm focus:outline-none focus:ring-2 focus:ring-[#00A884]/30"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                      Username handle
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">@</span>
                      <input
                        type="text"
                        value={handle}
                        onChange={(e) =>
                          setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, ''))
                        }
                        placeholder="nadia"
                        maxLength={24}
                        className="w-full h-11 pl-8 pr-3.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#00A884]/30"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                      6-digit Companion Link Code
                    </label>
                    <input
                      type="text"
                      value={linkCode}
                      onChange={(e) => setLinkCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-center text-lg tracking-[0.4em] font-mono focus:outline-none focus:ring-2 focus:ring-[#00A884]/30"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                      Device label
                    </label>
                    <input
                      type="text"
                      value={deviceLabel}
                      onChange={(e) => setDeviceLabel(e.target.value)}
                      placeholder="Work Laptop"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm focus:outline-none"
                    />
                  </div>
                </>
              )}

              {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-[#00A884] hover:bg-[#008069] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>
                  {busy
                    ? mode === 'companion'
                      ? 'Syncing encrypted keys...'
                      : 'Generating ECDH keys...'
                    : mode === 'companion'
                      ? 'Link & Sync Independently'
                      : 'Generate Keys & Start'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                <Feather className="w-3.5 h-3.5 text-[#00A884]" />
                <span>Lite Mode Ready</span>
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={handleFileChange}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#008069] dark:text-[#25D366] hover:underline cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import Key Backup</span>
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
