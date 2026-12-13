import { useState } from 'react';
import { ArrowUpRight, Pencil, Play, Trash2 } from 'lucide-react';
import type { VideoPost } from '../types/post';
import { formatPostDate, getHostnameLabel, getYouTubeThumbnailUrl } from '../utils/youtube';

interface VideoCardProps {
  post: VideoPost;
  isOwner: boolean;
  onEdit: (post: VideoPost) => void;
  onDelete: (post: VideoPost) => void;
}

export function VideoCard({ post, isOwner, onEdit, onDelete }: VideoCardProps) {
  const resolvedThumbnail = post.thumbnailUrl || getYouTubeThumbnailUrl(post.videoUrl);
  const [imageFailed, setImageFailed] = useState(false);
  const hostLabel = getHostnameLabel(post.videoUrl);
  const dateLabel = formatPostDate(post.createdAt);

  return (
    <article className="group flex flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] overflow-hidden transition-transform duration-200 hover:-translate-y-0.5">
      {/* 16:9 Media Container */}
      <a
        href={post.videoUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${post.title} in a new tab`}
        className="relative aspect-video w-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden block focus-visible:outline-2 focus-visible:outline-amber-500"
      >
        {resolvedThumbnail && !imageFailed ? (
          <>
            <img
              src={resolvedThumbnail}
              alt={post.title}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setImageFailed(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent opacity-80 group-hover:opacity-90 transition-opacity" />
            <div className="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-zinc-950/80 border border-white/15 text-white flex items-center justify-center transition-transform duration-200 group-hover:scale-105 group-hover:bg-amber-500 group-hover:text-zinc-950 group-hover:border-amber-400">
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </div>
          </>
        ) : (
          <div className="w-full h-full flex flex-col justify-between p-5 bg-gradient-to-br from-zinc-900 via-zinc-950 to-black text-zinc-100">
            <div className="flex items-center justify-between text-xs font-mono text-zinc-400">
              <span>{hostLabel}</span>
              <ArrowUpRight className="w-4 h-4 text-amber-400" />
            </div>
            <div className="flex items-end justify-between gap-4">
              <p className="font-display text-base font-semibold text-zinc-100 line-clamp-2 leading-snug">
                {post.title}
              </p>
              <div className="w-10 h-10 shrink-0 rounded-full bg-amber-500 text-zinc-950 flex items-center justify-center">
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </div>
            </div>
          </div>
        )}
      </a>

      {/* Card Body */}
      <div className="flex-1 flex flex-col p-6">
        {/* Clean unboxed metadata with typographic separator */}
        <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mb-2.5">
          <span>{dateLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{hostLabel}</span>
        </div>

        <h3 className="font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-snug mb-2 line-clamp-2">
          <a
            href={post.videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
          >
            {post.title}
          </a>
        </h3>

        {post.description ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-3 mb-5">
            {post.description}
          </p>
        ) : (
          <div className="mb-5" />
        )}

        {/* Footer Actions */}
        <div className="mt-auto pt-4 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-3">
          <a
            href={post.videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-amber-400 hover:text-amber-600 dark:hover:text-amber-300 transition-colors whitespace-nowrap py-1"
          >
            Watch Video
            <ArrowUpRight className="w-4 h-4" />
          </a>

          {isOwner && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onEdit(post)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => onDelete(post)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
