import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowDown,
  Film,
  LogOut,
  Moon,
  Plus,
  Search,
  ShieldAlert,
  Sun,
  X,
} from 'lucide-react';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { Header } from './components/Header';
import { PostModal } from './components/PostModal';
import { VideoCard } from './components/VideoCard';
import {
  auth,
  db,
  handleFirestoreError,
  isVerifiedOwner,
  OperationType,
  signInOwnerWithGoogle,
  signOutAccount,
} from './firebase';
import {
  OWNER_EMAIL,
  type VideoPost,
  type VideoPostFirestoreDoc,
  type VideoPostFormValues,
} from './types/post';
import { extractYouTubeId, formatPostDate } from './utils/youtube';

type SourceFilter = 'all' | 'youtube' | 'external';

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = window.localStorage.getItem('menace_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [authReady, setAuthReady] = useState(false);
  const [ownerUser, setOwnerUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [accessBanner, setAccessBanner] = useState<string | null>(null);

  const [posts, setPosts] = useState<VideoPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');

  const [postModalOpen, setPostModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<VideoPost | null>(null);
  const [submittingPost, setSubmittingPost] = useState(false);
  const [postFormError, setPostFormError] = useState<string | null>(null);

  const [deletingPost, setDeletingPost] = useState<VideoPost | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const isOwner = Boolean(ownerUser && isVerifiedOwner(ownerUser));

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('menace_theme', theme);
  }, [theme]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        if (isVerifiedOwner(firebaseUser)) {
          setOwnerUser(firebaseUser);
          setAccessBanner(null);
        } else {
          const attemptedEmail = firebaseUser.email ?? 'this Google account';
          setOwnerUser(null);
          try {
            await signOutAccount();
          } catch {
            // Ignore sign-out errors during unauthorized rejection
          }
          setAccessBanner(
            `Access denied for ${attemptedEmail}. Only ${OWNER_EMAIL} can sign in to post or edit videos. Public browsing remains open.`,
          );
        }
      } else {
        setOwnerUser(null);
      }
      setAuthReady(true);
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady) return;

    const postsPath = 'posts';
    const postsQuery = query(
      collection(db, postsPath),
      orderBy('createdAt', 'desc'),
      limit(50),
    );

    const unsubscribe = onSnapshot(
      postsQuery,
      (snapshot) => {
        const nextPosts: VideoPost[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data() as VideoPostFirestoreDoc;
          return {
            id: docSnap.id,
            title: data.title,
            videoUrl: data.videoUrl,
            description: data.description,
            thumbnailUrl: data.thumbnailUrl,
            authorUid: data.authorUid,
            createdAt: data.createdAt ? data.createdAt.toDate() : null,
            updatedAt: data.updatedAt ? data.updatedAt.toDate() : null,
          };
        });
        setPosts(nextPosts);
        setLoadingPosts(false);
      },
      (error) => {
        setLoadingPosts(false);
        handleFirestoreError(error, OperationType.LIST, postsPath);
      },
    );

    return unsubscribe;
  }, [authReady]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAccessBanner(null);
    try {
      const credential = await signInOwnerWithGoogle();
      if (!isVerifiedOwner(credential.user)) {
        const attemptedEmail = credential.user.email ?? 'this Google account';
        await signOutAccount();
        setOwnerUser(null);
        setAccessBanner(
          `Access denied for ${attemptedEmail}. Only ${OWNER_EMAIL} is authorized to manage posts.`,
        );
      }
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setAccessBanner('Google Sign-In could not be completed. Please allow popups and try again.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutAccount();
      setOwnerUser(null);
      setPostModalOpen(false);
      setEditingPost(null);
      setDeletingPost(null);
    } catch {
      setAccessBanner('Unable to sign out right now. Please refresh the page.');
    }
  };

  const handleOpenAddModal = () => {
    if (!isOwner) return;
    setEditingPost(null);
    setPostFormError(null);
    setPostModalOpen(true);
  };

  const handleOpenEditModal = (post: VideoPost) => {
    if (!isOwner) return;
    setEditingPost(post);
    setPostFormError(null);
    setPostModalOpen(true);
  };

  const handleSavePost = async (values: VideoPostFormValues) => {
    if (!isOwner || !ownerUser) return;

    setSubmittingPost(true);
    setPostFormError(null);

    try {
      if (editingPost) {
        const postPath = `posts/${editingPost.id}`;
        try {
          await updateDoc(doc(db, 'posts', editingPost.id), {
            title: values.title,
            videoUrl: values.videoUrl,
            description: values.description ? values.description : deleteField(),
            thumbnailUrl: values.thumbnailUrl ? values.thumbnailUrl : deleteField(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, postPath);
        }
      } else {
        const newPostRef = doc(collection(db, 'posts'));
        const postPath = `posts/${newPostRef.id}`;
        try {
          await setDoc(newPostRef, {
            title: values.title,
            videoUrl: values.videoUrl,
            ...(values.description ? { description: values.description } : {}),
            ...(values.thumbnailUrl ? { thumbnailUrl: values.thumbnailUrl } : {}),
            authorUid: ownerUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, postPath);
        }
      }

      setPostModalOpen(false);
      setEditingPost(null);
    } catch (error) {
      setPostFormError(
        error instanceof Error ? error.message : 'Unable to save post. Please try again.',
      );
    } finally {
      setSubmittingPost(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!isOwner || !deletingPost) return;

    setIsDeleting(true);
    const postPath = `posts/${deletingPost.id}`;
    try {
      await deleteDoc(doc(db, 'posts', deletingPost.id));
      setDeletingPost(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, postPath);
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((post) => {
      const isYouTube = Boolean(extractYouTubeId(post.videoUrl));
      if (sourceFilter === 'youtube' && !isYouTube) return false;
      if (sourceFilter === 'external' && isYouTube) return false;

      if (!q) return true;
      return (
        post.title.toLowerCase().includes(q) ||
        (post.description?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [posts, searchQuery, sourceFilter]);

  const latestPostDate = posts.length > 0 ? formatPostDate(posts[0].createdAt) : '—';

  return (
    <div id="top" className="min-h-screen flex flex-col bg-zinc-50 dark:bg-[#09090b] text-zinc-900 dark:text-zinc-100">
      <Header
        isOwner={isOwner}
        authBusy={authBusy}
        onSignIn={handleSignIn}
        onOpenAddModal={handleOpenAddModal}
      />

      {/* Unauthorized Account Rejection Notice */}
      {accessBanner && (
        <div className="border-b border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40">
          <div className="max-w-[1200px] mx-auto px-6 py-3 flex items-center justify-between gap-4 text-sm text-rose-800 dark:text-rose-200">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{accessBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setAccessBanner(null)}
              aria-label="Dismiss notice"
              className="p-1.5 rounded-md hover:bg-rose-200/60 dark:hover:bg-rose-900/50 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Owner Workspace Bar — strictly rendered only for verified ddhyey379@gmail.com */}
      {isOwner && ownerUser && (
        <div className="border-b border-amber-500/20 bg-amber-500/5 dark:bg-amber-500/[0.06]">
          <div className="max-w-[1200px] mx-auto px-6 py-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs font-mono text-zinc-700 dark:text-zinc-300">
              <span className="font-semibold text-amber-600 dark:text-amber-400">Owner Mode</span>
              <span aria-hidden="true">·</span>
              <span>{ownerUser.email}</span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleOpenAddModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                New Video Link
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1">
        {/* Hero Split */}
        <section className="border-b border-zinc-200/80 dark:border-zinc-800/80">
          <div className="max-w-[1200px] mx-auto px-6 py-12 md:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-xs font-mono tracking-wide text-amber-600 dark:text-amber-400 mb-4">
                  Personal Script Video Hub
                </p>
                <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-zinc-950 dark:text-white leading-[1.08] [text-wrap:balance] mb-5">
                  Script videos, demos, and direct links in one place.
                </h1>
                <p className="text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl mb-8">
                  Browse every published script showcase and walkthrough without an account. Each card links straight to the source video in a new tab.
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  {isOwner ? (
                    <button
                      type="button"
                      onClick={handleOpenAddModal}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Add New Video
                    </button>
                  ) : (
                    <a
                      href="#videos"
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-semibold transition-colors whitespace-nowrap"
                    >
                      Browse Videos
                      <ArrowDown className="w-4 h-4" />
                    </a>
                  )}
                  <a
                    href="#studio"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors whitespace-nowrap"
                  >
                    About This Hub
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative h-64 sm:h-80 lg:h-full min-h-[280px] rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-950">
                  <img
                    src="/src/assets/images/menace_hero_reel_1797151854979.jpg"
                    alt="MENACE SCRIPT dark editing workstation"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                  <div className="absolute bottom-5 left-5 right-5 flex items-center justify-between text-xs font-mono text-zinc-300">
                    <span>MENACE SCRIPT Archive</span>
                    <span>Direct Video Links</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Full-width summary strip below Hero split */}
            <div className="mt-10 pt-8 border-t border-zinc-200/80 dark:border-zinc-800/80 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 mb-1">
                  Published Videos
                </p>
                <p className="font-display text-2xl font-bold tabular-nums text-zinc-950 dark:text-white">
                  {loadingPosts ? '—' : posts.length}
                </p>
              </div>
              <div>
                <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 mb-1">
                  Latest Upload
                </p>
                <p className="font-display text-2xl font-bold tabular-nums text-zinc-950 dark:text-white">
                  {loadingPosts ? '—' : latestPostDate}
                </p>
              </div>
              <div>
                <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 mb-1">
                  Access Policy
                </p>
                <p className="font-display text-lg font-semibold text-zinc-950 dark:text-white pt-0.5">
                  Public View · Owner Write
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Video Grid Section */}
        <section id="videos" className="max-w-[1200px] mx-auto px-6 py-14">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
                Latest Script Videos
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                Ordered newest first · Click any card to open the video in a new tab.
              </p>
            </div>

            {/* Controls Toolbar */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search videos..."
                  aria-label="Search videos"
                  className="w-56 sm:w-64 pl-9 pr-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-amber-500 transition-colors"
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'youtube', label: 'YouTube' },
                    { id: 'external', label: 'Other' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSourceFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      sourceFilter === tab.id
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                className="w-10 h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {loadingPosts ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((slot) => (
                <div
                  key={slot}
                  className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] overflow-hidden animate-pulse"
                >
                  <div className="aspect-video bg-zinc-200 dark:bg-zinc-900" />
                  <div className="p-6 space-y-3">
                    <div className="h-3 w-28 bg-zinc-200 dark:bg-zinc-800 rounded" />
                    <div className="h-5 w-3/4 bg-zinc-200 dark:bg-zinc-800 rounded" />
                    <div className="h-4 w-full bg-zinc-200 dark:bg-zinc-800 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] px-6 py-16 text-center">
              <Film className="w-8 h-8 text-zinc-400 dark:text-zinc-600 mx-auto mb-4" />
              <h3 className="font-display text-lg font-bold text-zinc-950 dark:text-white mb-2">
                {posts.length === 0 ? 'No videos posted yet' : 'No matching videos'}
              </h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto mb-6">
                {posts.length === 0
                  ? isOwner
                    ? 'Publish your first script video link to make it live on the public hub.'
                    : 'This hub is ready. Script video links posted by the creator will appear here automatically.'
                  : 'Try clearing your search term or switching the link filter.'}
              </p>
              {posts.length === 0 && isOwner && (
                <button
                  type="button"
                  onClick={handleOpenAddModal}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Publish First Video
                </button>
              )}
              {posts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSourceFilter('all');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredPosts.map((post) => (
                <VideoCard
                  key={post.id}
                  post={post}
                  isOwner={isOwner}
                  onEdit={handleOpenEditModal}
                  onDelete={setDeletingPost}
                />
              ))}
            </div>
          )}
        </section>

        {/* Creator Studio & Access Section */}
        <section
          id="studio"
          className="border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100/50 dark:bg-[#0c0c0f]"
        >
          <div className="max-w-[1200px] mx-auto px-6 py-14 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-4">
              <div className="aspect-square max-w-[280px] rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-950">
                <img
                  src="/src/assets/images/menace_creator_mark_1797151855272.jpg"
                  alt="MENACE SCRIPT creator portrait"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div id="access" className="md:col-span-8 space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white mb-2">
                  About MENACE SCRIPT
                </h2>
                <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-2xl">
                  MENACE SCRIPT is a focused archive for sharing script showcases, walkthroughs, and project video links. Visitors can explore every post openly, while publishing, editing, and deletion are locked at both the interface and Firestore security rule layers to a single verified creator account.
                </p>
              </div>

              <div className="pt-4 border-t border-zinc-200/80 dark:border-zinc-800/80 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono text-zinc-500 dark:text-zinc-400">
                <span>Public Read Access</span>
                <span aria-hidden="true">·</span>
                <span>Owner-Only Writes ({OWNER_EMAIL})</span>
                <span aria-hidden="true">·</span>
                <span>Auto YouTube Thumbnails</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090b]">
        <div className="max-w-[1200px] mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <span>© {new Date().getFullYear()} MENACE SCRIPT</span>
          <a
            href="#top"
            className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            Back to top
          </a>
        </div>
      </footer>

      {/* Owner-only Modals */}
      {isOwner && (
        <>
          <PostModal
            isOpen={postModalOpen}
            editingPost={editingPost}
            submitting={submittingPost}
            errorMessage={postFormError}
            onClose={() => {
              if (!submittingPost) {
                setPostModalOpen(false);
                setEditingPost(null);
              }
            }}
            onSubmit={handleSavePost}
          />
          <DeleteConfirmModal
            post={deletingPost}
            deleting={isDeleting}
            onCancel={() => {
              if (!isDeleting) setDeletingPost(null);
            }}
            onConfirm={handleConfirmDelete}
          />
        </>
      )}
    </div>
  );
}
