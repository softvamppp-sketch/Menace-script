import { useEffect, useState, type FormEvent } from 'react';
import { Sparkles, X } from 'lucide-react';
import { POST_LIMITS, type VideoPost, type VideoPostFormValues } from '../types/post';
import { formatPostDate, getYouTubeThumbnailUrl } from '../utils/youtube';

interface PostModalProps {
  isOpen: boolean;
  editingPost: VideoPost | null;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSubmit: (values: VideoPostFormValues) => Promise<void>;
}

export function PostModal({
  isOpen,
  editingPost,
  submitting,
  errorMessage,
  onClose,
  onSubmit,
}: PostModalProps) {
  const [title, setTitle] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [description, setDescription] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [thumbnailManuallyEdited, setThumbnailManuallyEdited] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingPost) {
      setTitle(editingPost.title);
      setVideoUrl(editingPost.videoUrl);
      setDescription(editingPost.description ?? '');
      setThumbnailUrl(editingPost.thumbnailUrl ?? '');
      setThumbnailManuallyEdited(Boolean(editingPost.thumbnailUrl));
    } else {
      setTitle('');
      setVideoUrl('');
      setDescription('');
      setThumbnailUrl('');
      setThumbnailManuallyEdited(false);
    }
    setValidationError(null);
    setPreviewFailed(false);
  }, [isOpen, editingPost]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const detectedYouTubeThumbnail = getYouTubeThumbnailUrl(videoUrl);

  const handleVideoUrlChange = (nextUrl: string) => {
    setVideoUrl(nextUrl);
    setPreviewFailed(false);
    if (!thumbnailManuallyEdited) {
      const autoThumb = getYouTubeThumbnailUrl(nextUrl);
      setThumbnailUrl(autoThumb ?? '');
    }
  };

  const handleApplyYouTubeThumbnail = () => {
    if (detectedYouTubeThumbnail) {
      setThumbnailUrl(detectedYouTubeThumbnail);
      setThumbnailManuallyEdited(false);
      setPreviewFailed(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setValidationError(null);

    const cleanTitle = title.trim();
    const cleanUrl = videoUrl.trim();
    const cleanDescription = description.trim();
    const cleanThumbnail = (thumbnailUrl.trim() || detectedYouTubeThumbnail || '').trim();

    if (cleanTitle.length < POST_LIMITS.TITLE_MIN || cleanTitle.length > POST_LIMITS.TITLE_MAX) {
      setValidationError(`Title must be between 1 and ${POST_LIMITS.TITLE_MAX} characters.`);
      return;
    }

    if (
      cleanUrl.length < POST_LIMITS.URL_MIN ||
      cleanUrl.length > POST_LIMITS.URL_MAX ||
      !POST_LIMITS.HTTP_URL_REGEX.test(cleanUrl)
    ) {
      setValidationError('Video URL must start with http:// or https:// and be valid.');
      return;
    }

    if (cleanDescription.length > POST_LIMITS.DESCRIPTION_MAX) {
      setValidationError(`Description must be ${POST_LIMITS.DESCRIPTION_MAX} characters or fewer.`);
      return;
    }

    if (
      cleanThumbnail &&
      (cleanThumbnail.length < POST_LIMITS.URL_MIN ||
        cleanThumbnail.length > POST_LIMITS.URL_MAX ||
        !POST_LIMITS.HTTP_URL_REGEX.test(cleanThumbnail))
    ) {
      setValidationError('Thumbnail URL must start with http:// or https://.');
      return;
    }

    await onSubmit({
      title: cleanTitle,
      videoUrl: cleanUrl,
      description: cleanDescription,
      thumbnailUrl: cleanThumbnail,
    });
  };

  const activePreviewUrl = thumbnailUrl.trim() || detectedYouTubeThumbnail || '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-modal-title"
    >
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h2
              id="post-modal-title"
              className="font-display text-xl font-bold tracking-tight text-zinc-950 dark:text-white"
            >
              {editingPost ? 'Edit Video Post' : 'Add Video Post'}
            </h2>
            <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 mt-1">
              {editingPost
                ? `Posted ${formatPostDate(editingPost.createdAt)}`
                : 'Date posted is generated automatically on publish'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close modal"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {(validationError || errorMessage) && (
          <div className="mb-5 rounded-xl border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
            {validationError || errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="post-title"
                className="text-sm font-medium text-zinc-900 dark:text-zinc-200"
              >
                Video Title <span className="text-amber-500">*</span>
              </label>
              <span className="text-xs font-mono tabular-nums text-zinc-500">
                {title.length}/{POST_LIMITS.TITLE_MAX}
              </span>
            </div>
            <input
              id="post-title"
              type="text"
              required
              maxLength={POST_LIMITS.TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Auto-Aim & Recoil Script Showcase"
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-4 py-2.5 text-sm text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="post-video-url"
              className="block text-sm font-medium text-zinc-900 dark:text-zinc-200 mb-1.5"
            >
              Video URL <span className="text-amber-500">*</span>
            </label>
            <input
              id="post-video-url"
              type="url"
              required
              maxLength={POST_LIMITS.URL_MAX}
              value={videoUrl}
              onChange={(e) => handleVideoUrlChange(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-4 py-2.5 text-sm font-mono text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="post-description"
                className="text-sm font-medium text-zinc-900 dark:text-zinc-200"
              >
                Short Description
              </label>
              <span className="text-xs font-mono tabular-nums text-zinc-500">
                {description.length}/{POST_LIMITS.DESCRIPTION_MAX}
              </span>
            </div>
            <textarea
              id="post-description"
              rows={3}
              maxLength={POST_LIMITS.DESCRIPTION_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview of what this script video demonstrates..."
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-4 py-2.5 text-sm text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-amber-500 transition-colors resize-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="post-thumbnail-url"
                className="text-sm font-medium text-zinc-900 dark:text-zinc-200"
              >
                Thumbnail Image URL
              </label>
              {detectedYouTubeThumbnail && (
                <button
                  type="button"
                  onClick={handleApplyYouTubeThumbnail}
                  className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Use YouTube Thumbnail
                </button>
              )}
            </div>
            <input
              id="post-thumbnail-url"
              type="url"
              maxLength={POST_LIMITS.URL_MAX}
              value={thumbnailUrl}
              onChange={(e) => {
                setThumbnailUrl(e.target.value);
                setThumbnailManuallyEdited(true);
                setPreviewFailed(false);
              }}
              placeholder="Optional (auto-filled for YouTube links)"
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-4 py-2.5 text-sm font-mono text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>

          {activePreviewUrl && !previewFailed && (
            <div className="rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 aspect-video bg-zinc-950">
              <img
                src={activePreviewUrl}
                alt="Thumbnail preview"
                referrerPolicy="no-referrer"
                onError={() => setPreviewFailed(true)}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting
                ? editingPost
                  ? 'Saving...'
                  : 'Publishing...'
                : editingPost
                  ? 'Save Changes'
                  : 'Publish Video'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
