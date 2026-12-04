import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Laptop,
  Share,
  Smartphone,
  Store,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';

const SHARED_APP_URL = 'https://ais-pre-gngizevc3t4jfthezcurkw-55524187848.asia-east1.run.app';

interface PWAInstallButtonProps {
  onOpenGuide: () => void;
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  onOpenGuide,
  compact = false,
  className = '',
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    onOpenGuide();
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={handleClick}
        title={isInstallable ? 'Install Barta App' : 'Get Windows & Play Store App'}
        aria-label="Install Barta App"
        className={`w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0 ${className}`}
      >
        <Download className="w-4.5 h-4.5 text-[#00A884]" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`h-9 px-3.5 rounded-xl bg-[#00A884] hover:bg-[#008069] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${className}`}
    >
      <Download className="w-3.5 h-3.5 shrink-0" />
      <span>{isInstallable ? 'Install Barta' : 'Get App (PC & Mobile)'}</span>
    </button>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-medium shadow-lg flex items-center gap-2"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline mode — cached chats remain readable; messages send when reconnected.</span>
    </div>
  );
};

interface InstallGuideModalProps {
  onClose: () => void;
}

type PlatformTab = 'windows' | 'playstore' | 'ios';

export const InstallGuideModal: React.FC<InstallGuideModalProps> = ({ onClose }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [tab, setTab] = useState<PlatformTab>(() =>
    isIOS ? 'ios' : isAndroid ? 'playstore' : 'windows'
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const isDevPreview =
    typeof window !== 'undefined' &&
    (window.location.hostname.includes('ais-dev-') || window.location.hostname === 'localhost');

  const appUrl =
    typeof window !== 'undefined' && !isDevPreview
      ? window.location.origin
      : SHARED_APP_URL;

  const bubblewrapCmd = `npm i -g @bubblewrap/cli && bubblewrap init --manifest ${appUrl}/manifest.webmanifest && bubblewrap build`;

  const copyText = (id: string, value: string) => {
    navigator.clipboard.writeText(value).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 h-14 bg-[#F0F2F5] dark:bg-[#202C33] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/pwa-192x192.png"
              alt="Barta icon"
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-lg object-cover shrink-0"
            />
            <h3 className="text-sm font-semibold">Install Barta on Windows PC &amp; Mobile</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install guide"
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 flex gap-4 text-xs font-semibold overflow-x-auto">
          {(
            [
              { id: 'windows', label: 'Windows PC', icon: <Laptop className="w-3.5 h-3.5" /> },
              { id: 'playstore', label: 'Play Store & Android', icon: <Store className="w-3.5 h-3.5" /> },
              { id: 'ios', label: 'iPhone & iPad', icon: <Smartphone className="w-3.5 h-3.5" /> },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`pb-2.5 border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === item.id
                  ? 'border-[#00A884] text-[#008069] dark:text-[#25D366]'
                  : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto slim-scroll text-xs leading-relaxed">
          {isInstallable && !isInstalled && (
            <div className="p-3.5 rounded-xl bg-[#00A884]/10 border border-[#00A884]/30 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Direct browser install is ready
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  Install Barta as a standalone desktop or mobile app in one click.
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  install().catch(() => {});
                }}
                className="h-9 px-4 rounded-xl bg-[#00A884] hover:bg-[#008069] text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Install Now
              </button>
            </div>
          )}

          {isInstalled && (
            <div className="p-3 rounded-xl bg-[#00A884]/10 border border-[#00A884]/30 text-[#008069] dark:text-[#25D366] font-medium">
              Barta is currently running as an installed standalone app.
            </div>
          )}

          {isDevPreview && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 space-y-1">
              <div className="font-semibold">Deploy publicly before using PWABuilder or sharing</div>
              <p>
                Private AI Studio preview URLs (<code>ais-dev-*</code> / gated <code>ais-pre-*</code>) require Google sign-in, so PWABuilder cannot read the manifest from them. Use <strong>Deploy App</strong> (rocket icon in AI Studio) with public access to get a public Cloud Run URL, or install directly from your own logged-in Chrome/Edge browser.
              </p>
            </div>
          )}

          <div className="p-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Current App URL (use your public Cloud Run URL for PWABuilder)
              </span>
              <button
                type="button"
                onClick={() => copyText('url', appUrl)}
                className="inline-flex items-center gap-1 text-[#008069] dark:text-[#25D366] font-semibold cursor-pointer whitespace-nowrap"
              >
                {copiedId === 'url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedId === 'url' ? 'Copied' : 'Copy URL'}</span>
              </button>
            </div>
            <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 break-all">
              {appUrl}
            </div>
          </div>

          {tab === 'windows' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                  Option A — Install on Windows 10 / 11 immediately (Chrome or Edge)
                </div>
                <ol className="list-decimal pl-4 space-y-1.5 text-slate-600 dark:text-slate-300">
                  <li>Open Barta in Microsoft Edge or Google Chrome on Windows (outside an embedded preview frame).</li>
                  <li>Click the <strong>Install Barta</strong> icon on the right side of the address bar (or open Edge menu → <strong>Apps → Install this site as an app</strong>).</li>
                  <li>Pin Barta to your Windows Taskbar, Start Menu, or Desktop — it runs in its own window with offline caching and notifications.</li>
                </ol>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                  Option B — Package for Microsoft Store (.msix)
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Deploy Barta to a public URL first (using AI Studio&apos;s <strong>Deploy App</strong> to Cloud Run with unauthenticated/public access), then paste that public URL into <strong>PWABuilder</strong> to download a Windows Store <code>.msix</code> package:
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href={`https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(appUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Barta in PWABuilder</span>
                  </a>
                </div>
              </div>
            </div>
          )}

          {tab === 'playstore' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                  Option A — Direct Android Install (No Play Store wait)
                </div>
                <ol className="list-decimal pl-4 space-y-1.5 text-slate-600 dark:text-slate-300">
                  <li>Open the Barta URL above in <strong>Google Chrome</strong> on your Android phone.</li>
                  <li>Tap <strong>Install app</strong> (or menu ⋮ → <strong>Add to Home screen → Install</strong>).</li>
                  <li>Android creates a native WebAPK with the Barta icon on your app drawer and home screen.</li>
                </ol>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                  Option B — Build Google Play Store Bundle (.aab) via TWA
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Barta already ships a valid <code>/manifest.webmanifest</code>, maskable adaptive icon, and <code>/.well-known/assetlinks.json</code>. Generate a Play Console <code>.aab</code> using PWABuilder or Bubblewrap CLI:
                </p>
                <div className="p-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] font-mono text-[11px] break-all space-y-2">
                  <div>{bubblewrapCmd}</div>
                  <button
                    type="button"
                    onClick={() => copyText('bw', bubblewrapCmd)}
                    className="inline-flex items-center gap-1 text-[#008069] dark:text-[#25D366] font-sans font-semibold cursor-pointer"
                  >
                    {copiedId === 'bw' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === 'bw' ? 'Copied CLI Command' : 'Copy Bubblewrap Command'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  After generating your signing key, paste its SHA-256 fingerprint into <code>public/.well-known/assetlinks.json</code> so Android hides the browser URL bar inside your Play Store release.
                </p>
              </div>
            </div>
          )}

          {tab === 'ios' && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                Install on iPhone or iPad (Safari)
              </div>
              <ol className="list-decimal pl-4 space-y-2 text-slate-600 dark:text-slate-300">
                <li>Open the Barta URL above in <strong>Safari</strong>.</li>
                <li className="flex items-center gap-1.5 flex-wrap">
                  <span>Tap the</span>
                  <Share className="w-3.5 h-3.5 text-[#00A884] inline" />
                  <strong>Share</strong>
                  <span>button at the bottom toolbar.</span>
                </li>
                <li>Select <strong>Add to Home Screen</strong>, confirm the name <strong>Barta</strong>, and tap <strong>Add</strong>.</li>
              </ol>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
