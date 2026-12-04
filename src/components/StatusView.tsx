import React, { useMemo, useRef, useState } from 'react';
import { Eye, Image as ImageIcon, Plus, Send, Type, Video, X } from 'lucide-react';
import type { LocalAccount, StatusUpdate, UserProfile } from '../types.ts';
import { compressImageToDataUrl, fileToDataUrl } from '../lib/media.ts';

interface StatusViewProps {
  account: LocalAccount;
  users: Record<string, UserProfile>;
  statuses: StatusUpdate[];
  liteMode: boolean;
  onCreateStatus: (payload: {
    kind: 'text' | 'image' | 'video';
    text: string;
    bgColor: string;
    mediaUrl?: string;
  }) => void;
  onViewStatus: (statusId: string) => void;
  onReplyToStatus: (userId: string, text: string) => void;
}

const BG_OPTIONS = ['#008069', '#0284C7', '#7C3AED', '#BE185D', '#D97706', '#1E293B'];

export const StatusView: React.FC<StatusViewProps> = ({
  account,
  users,
  statuses,
  liteMode,
  onCreateStatus,
  onViewStatus,
  onReplyToStatus,
}) => {
  const [composerOpen, setComposerOpen] = useState(false);
  const [kind, setKind] = useState<'text' | 'image' | 'video'>('text');
  const [text, setText] = useState('');
  const [bgColor, setBgColor] = useState(BG_OPTIONS[0]);
  const [mediaUrl, setMediaUrl] = useState<string | undefined>(undefined);
  const [viewerStatus, setViewerStatus] = useState<StatusUpdate | null>(null);
  const [replyText, setReplyText] = useState('');

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const myStatuses = useMemo(
    () => statuses.filter((s) => s.userId === account.id).sort((a, b) => b.createdAt - a.createdAt),
    [account.id, statuses]
  );

  const recentOthers = useMemo(
    () => statuses.filter((s) => s.userId !== account.id).sort((a, b) => b.createdAt - a.createdAt),
    [account.id, statuses]
  );

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const { dataUrl } = await compressImageToDataUrl(file, liteMode);
    setKind('image');
    setMediaUrl(dataUrl);
    setComposerOpen(true);
  };

  const handleVideoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      alert('Max status video size is 10 MB.');
      return;
    }
    const dataUrl = await fileToDataUrl(file);
    setKind('video');
    setMediaUrl(dataUrl);
    setComposerOpen(true);
  };

  const submitStatus = (e: React.FormEvent) => {
    e.preventDefault();
    if (kind === 'text' && !text.trim()) return;
    onCreateStatus({ kind, text: text.trim(), bgColor, mediaUrl });
    setText('');
    setMediaUrl(undefined);
    setKind('text');
    setComposerOpen(false);
  };

  const openStory = (st: StatusUpdate) => {
    setViewerStatus(st);
    onViewStatus(st.id);
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#111B21]">
      <div className="px-4 h-16 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Status</h2>
        <div className="flex items-center gap-1">
          <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={handleImagePick} />
          <input ref={videoInputRef} type="file" accept="video/*" className="hidden" onChange={handleVideoPick} />
          <button
            type="button"
            onClick={() => {
              setKind('text');
              setMediaUrl(undefined);
              setComposerOpen(true);
            }}
            title="New text status"
            className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Type className="w-4.5 h-4.5" />
          </button>
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            title="New photo status"
            className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ImageIcon className="w-4.5 h-4.5" />
          </button>
          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            title="New video status"
            className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Video className="w-4.5 h-4.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto slim-scroll p-4 space-y-6">
        {/* My Status */}
        <div>
          <button
            type="button"
            onClick={() => {
              if (myStatuses.length > 0) openStory(myStatuses[0]);
              else {
                setKind('text');
                setMediaUrl(undefined);
                setComposerOpen(true);
              }
            }}
            className="w-full flex items-center gap-3 text-left p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
          >
            <div className="relative shrink-0">
              <div
                className={`w-12 h-12 rounded-full flex items-center justify-center text-white text-sm font-semibold ${
                  myStatuses.length > 0 ? 'ring-2 ring-[#00A884] ring-offset-2 dark:ring-offset-[#111B21]' : ''
                }`}
                style={{ backgroundColor: account.avatarColor }}
              >
                {account.displayName.slice(0, 2).toUpperCase()}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#00A884] text-white flex items-center justify-center ring-2 ring-white dark:ring-[#111B21]">
                <Plus className="w-3 h-3" />
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold">My status</div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {myStatuses.length > 0
                  ? `${myStatuses.length} active · Tap to view (${myStatuses[0].viewedBy.length} views)`
                  : 'Tap to post a 24-hour text, photo, or video update'}
              </p>
            </div>
          </button>
        </div>

        {/* Recent Updates */}
        <div className="space-y-2">
          <div className="px-2 text-xs font-semibold text-[#008069] dark:text-[#25D366]">
            Recent updates
          </div>
          {recentOthers.length === 0 ? (
            <p className="px-2 py-4 text-xs text-slate-500 dark:text-slate-400">
              No status updates from contacts in the last 24 hours.
            </p>
          ) : (
            recentOthers.map((st) => {
              const author = users[st.userId];
              const viewed = st.viewedBy.includes(account.id);
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => openStory(st)}
                  className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/40 text-left cursor-pointer"
                >
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center text-white text-sm font-semibold shrink-0 ring-2 ring-offset-2 dark:ring-offset-[#111B21] ${
                      viewed ? 'ring-slate-300 dark:ring-slate-600' : 'ring-[#25D366]'
                    }`}
                    style={{ backgroundColor: author?.avatarColor || '#00A884' }}
                  >
                    {(author?.displayName || 'U').slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold truncate">
                      {author?.displayName || 'Contact'}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {st.kind} ·{' '}
                      {new Date(st.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Status Composer Modal */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={submitStatus}
            className="w-full max-w-md rounded-2xl overflow-hidden shadow-2xl border border-slate-700 bg-[#111B21] text-white"
          >
            <div className="px-4 h-12 flex items-center justify-between border-b border-slate-800">
              <span className="text-xs font-semibold">Post 24-Hour Status ({kind})</span>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className="p-6 min-h-[260px] flex flex-col items-center justify-center gap-4"
              style={{ backgroundColor: kind === 'text' ? bgColor : '#0B1114' }}
            >
              {kind === 'image' && mediaUrl && (
                <img
                  src={mediaUrl}
                  alt="Status preview"
                  referrerPolicy="no-referrer"
                  className="max-h-56 rounded-xl object-contain"
                />
              )}
              {kind === 'video' && mediaUrl && (
                <video src={mediaUrl} controls className="max-h-56 rounded-xl" />
              )}
              <textarea
                rows={kind === 'text' ? 4 : 2}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={kind === 'text' ? 'Type a status update...' : 'Add a caption (optional)...'}
                className="w-full bg-black/25 text-white placeholder:text-white/70 rounded-xl p-3 text-center text-base focus:outline-none resize-none"
              />
            </div>

            <div className="p-4 flex items-center justify-between gap-3 border-t border-slate-800">
              {kind === 'text' ? (
                <div className="flex items-center gap-1.5">
                  {BG_OPTIONS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setBgColor(c)}
                      className={`w-6 h-6 rounded-full cursor-pointer ${
                        bgColor === c ? 'ring-2 ring-white' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              ) : (
                <span className="text-xs text-slate-400">Expires automatically in 24h</span>
              )}

              <button
                type="submit"
                className="h-9 px-4 rounded-xl bg-[#00A884] hover:bg-[#008069] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Share Status</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Fullscreen Status Viewer */}
      {viewerStatus && (
        <div className="fixed inset-0 z-50 bg-black/95 text-white flex flex-col">
          <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
            <div className="flex items-center gap-3">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold"
                style={{
                  backgroundColor: users[viewerStatus.userId]?.avatarColor || '#00A884',
                }}
              >
                {(users[viewerStatus.userId]?.displayName || 'U').slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="text-sm font-semibold">
                  {viewerStatus.userId === account.id
                    ? 'My Status'
                    : users[viewerStatus.userId]?.displayName || 'Contact'}
                </div>
                <div className="text-xs text-slate-400 tabular-nums">
                  {new Date(viewerStatus.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <span className="text-xs text-slate-300 flex items-center gap-1 tabular-nums">
                <Eye className="w-4 h-4" />
                {viewerStatus.viewedBy.length}
              </span>
              <button
                type="button"
                onClick={() => setViewerStatus(null)}
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 flex flex-col items-center justify-center p-6 text-center"
            style={{
              backgroundColor: viewerStatus.kind === 'text' ? viewerStatus.bgColor : '#000',
            }}
          >
            {viewerStatus.kind === 'image' && viewerStatus.mediaUrl && (
              <img
                src={viewerStatus.mediaUrl}
                alt="Status media"
                referrerPolicy="no-referrer"
                className="max-h-[70vh] rounded-xl object-contain mb-4"
              />
            )}
            {viewerStatus.kind === 'video' && viewerStatus.mediaUrl && (
              <video
                src={viewerStatus.mediaUrl}
                controls
                autoPlay
                className="max-h-[70vh] rounded-xl mb-4"
              />
            )}
            {viewerStatus.text && (
              <p className="text-xl sm:text-2xl font-medium max-w-xl whitespace-pre-wrap">
                {viewerStatus.text}
              </p>
            )}
          </div>

          {viewerStatus.userId !== account.id && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!replyText.trim()) return;
                onReplyToStatus(viewerStatus.userId, `Replied to status: ${replyText.trim()}`);
                setReplyText('');
                setViewerStatus(null);
              }}
              className="p-4 border-t border-white/10 flex items-center gap-2 max-w-xl w-full mx-auto"
            >
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Reply privately to this status..."
                className="flex-1 h-10 px-4 rounded-xl bg-white/10 text-sm text-white placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-[#00A884] text-white text-xs font-semibold cursor-pointer"
              >
                Reply
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
