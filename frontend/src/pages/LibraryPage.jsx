import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { listAllArticles, getMyArticles, getArticleById } from '../api/blogApi';
import MarkdownViewer from '../components/viewer/MarkdownViewer';
import { 
  BookOpen, 
  Clock, 
  Search, 
  ArrowLeft, 
  Sparkles, 
  Download, 
  FileText, 
  User, 
  Layers, 
  AlertCircle,
  Plus
} from 'lucide-react';

export default function LibraryPage() {
  const { identifier } = useParams();
  const navigate = useNavigate();
  const { user, session, openAuthModal } = useAuth();

  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'mine'
  const [searchQuery, setSearchQuery] = useState('');
  
  // Single article full view
  const [selectedArticle, setSelectedArticle] = useState(null);
  const [singleLoading, setSingleLoading] = useState(false);

  // 1. If identifier is in URL, fetch and display that single article
  useEffect(() => {
    if (!identifier) {
      setSelectedArticle(null);
      return;
    }

    const fetchSingle = async () => {
      setSingleLoading(true);
      setError(null);
      try {
        const article = await getArticleById(identifier);
        setSelectedArticle(article);
      } catch (err) {
        setError(err.message || 'Article not found.');
      } finally {
        setSingleLoading(false);
      }
    };

    fetchSingle();
  }, [identifier]);

  // 2. Fetch articles list when tab or auth changes
  useEffect(() => {
    if (identifier) return;

    const fetchList = async () => {
      setLoading(true);
      setError(null);
      try {
        if (activeTab === 'mine') {
          if (session?.access_token) {
            const myData = await getMyArticles(session.access_token);
            setArticles(myData);
          } else {
            setArticles([]);
          }
        } else {
          const allData = await listAllArticles(60);
          setArticles(allData);
        }
      } catch (err) {
        setError(err.message || 'Failed to load articles.');
      } finally {
        setLoading(false);
      }
    };

    fetchList();
  }, [activeTab, session, identifier]);

  // Reset to 'all' tab if user logs out while viewing 'mine'
  useEffect(() => {
    if (!user && activeTab === 'mine') {
      setActiveTab('all');
    }
  }, [user, activeTab]);

  // 3. Filter articles by search query
  const filteredArticles = useMemo(() => {
    if (!searchQuery.trim()) return articles;
    const q = searchQuery.toLowerCase();
    return articles.filter(
      (a) =>
        (a.title && a.title.toLowerCase().includes(q)) ||
        (a.topic && a.topic.toLowerCase().includes(q)) ||
        (a.content && a.content.toLowerCase().includes(q))
    );
  }, [articles, searchQuery]);

  const handleSelectArticle = (art) => {
    navigate(`/library/${art.thread_id || art.id}`);
  };

  const handleBackToList = () => {
    navigate('/library');
  };

  const handleDownload = (e, art) => {
    e.stopPropagation();
    const blob = new Blob([art.content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = art.title
      ? art.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 60)
      : 'technical-article';
    a.download = `${slug}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // --- DETAIL VIEW: Show Full Article ---
  if (identifier || selectedArticle) {
    if (singleLoading) {
      return (
        <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-400">
          <div className="h-8 w-8 border-3 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
          <span className="text-sm font-medium">Loading full article...</span>
        </div>
      );
    }

    if (error || !selectedArticle) {
      return (
        <div className="space-y-6">
          <button
            onClick={handleBackToList}
            className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Library</span>
          </button>
          <div className="p-6 rounded-2xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-sm">
            <span className="font-semibold block mb-1">Article Not Found</span>
            {error || "The requested article could not be loaded."}
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-6 animate-in fade-in duration-200">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800 text-xs">
          <button
            onClick={handleBackToList}
            className="inline-flex items-center gap-2 text-slate-400 hover:text-white transition-colors cursor-pointer group"
          >
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
            <span className="font-medium">Back to Articles Library</span>
          </button>

          <span className="text-slate-500 font-mono">
            Saved: {new Date(selectedArticle.created_at).toLocaleDateString()}
          </span>
        </div>

        {/* Full Markdown Viewer Component */}
        <MarkdownViewer
          content={selectedArticle.content}
          threadId={selectedArticle.thread_id}
          topic={selectedArticle.topic}
          style={selectedArticle.style}
          isLibraryView={true}
          ownerId={selectedArticle.user_id}
          onSaveSuccess={(updatedArticle) => setSelectedArticle(updatedArticle)}
          onReset={handleBackToList}
        />
      </div>
    );
  }

  // --- LIST VIEW: Show All Articles Grid ---
  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Article Library
            </h1>
            <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              {articles.length} Published
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-400">
            Browse and read all publication-ready technical masterclasses generated by PostGraph.
          </p>
        </div>

        <Link
          to="/"
          className="self-start md:self-auto flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-all shadow-md shadow-indigo-600/25 active:scale-95"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Write New Article</span>
        </Link>
      </div>

      {/* Toolbar: Search & Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Tab Filters */}
        <div className="inline-flex p-1 bg-slate-900 border border-slate-800 rounded-xl self-start">
          <button
            onClick={() => setActiveTab('all')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
              activeTab === 'all'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>All Articles</span>
          </button>

          <button
            onClick={() => {
              if (!user) {
                openAuthModal();
                return;
              }
              setActiveTab('mine');
            }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
              activeTab === 'mine'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>My Articles</span>
            {!user && (
              <span className="text-[10px] uppercase font-bold text-indigo-300 ml-1 bg-indigo-500/20 px-1 py-0.2 rounded">
                Sign In
              </span>
            )}
          </button>
        </div>

        {/* Search Bar */}
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, topic..."
            className="w-full pl-10 pr-4 py-2 bg-slate-900/90 border border-slate-800 rounded-xl text-slate-200 text-xs placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
          />
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400">
          <div className="h-8 w-8 border-3 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
          <span className="text-xs font-medium">Loading articles from cloud storage...</span>
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && filteredArticles.length === 0 && (
        <div className="py-20 text-center space-y-4 border border-dashed border-slate-800 rounded-2xl bg-slate-900/40 p-8">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center mx-auto border border-indigo-500/20">
            <FileText className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white">
              {searchQuery
                ? 'No matching articles found'
                : activeTab === 'mine'
                ? 'You have not saved any articles yet'
                : 'No articles in library yet'}
            </h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              {searchQuery
                ? 'Try searching with different keywords or topic terms.'
                : activeTab === 'mine'
                ? 'Generate an article or click "Save to Library" on an existing one to link it to your account.'
                : 'Generate your first publication-ready technical masterclass with PostGraph.'}
            </p>
          </div>
          {!searchQuery && (
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create An Article</span>
            </Link>
          )}
        </div>
      )}

      {/* Articles Grid */}
      {!loading && !error && filteredArticles.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredArticles.map((art) => {
            const words = art.content ? art.content.trim().split(/\s+/).length : 0;
            const readTime = Math.max(1, Math.ceil(words / 220));
            const formattedDate = new Date(art.created_at).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });
            const isOwner = user && art.user_id && art.user_id === user.id;

            return (
              <div
                key={art.id || art.thread_id}
                onClick={() => handleSelectArticle(art)}
                className="group relative flex flex-col justify-between p-5 rounded-2xl bg-slate-900/70 hover:bg-slate-900 border border-slate-800 hover:border-slate-700 transition-all shadow-md hover:shadow-xl hover:shadow-indigo-500/5 cursor-pointer"
              >
                {/* Card Top: Badges & Date */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <div className="flex items-center gap-1.5">
                      <span className="capitalize px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700/80 text-slate-300 font-medium">
                        {art.style || 'intuitive'}
                      </span>
                      {isOwner && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 font-medium text-[10px]">
                          Your Article
                        </span>
                      )}
                    </div>
                    <span>{formattedDate}</span>
                  </div>

                  {/* Card Title */}
                  <h3 className="text-base font-bold text-white group-hover:text-indigo-300 transition-colors line-clamp-2 leading-snug">
                    {art.title || art.topic || 'Untitled Technical Article'}
                  </h3>

                  {/* Topic / Subtitle */}
                  <p className="text-xs text-slate-400 line-clamp-2">
                    {art.topic}
                  </p>
                </div>

                {/* Card Bottom: Stats & Download */}
                <div className="pt-5 mt-4 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1 text-[11px]">
                      <BookOpen className="w-3 h-3 text-indigo-400" />
                      {words.toLocaleString()} words
                    </span>
                    <span className="flex items-center gap-1 text-[11px]">
                      <Clock className="w-3 h-3 text-indigo-400" />
                      ~{readTime}m
                    </span>
                  </div>

                  <button
                    onClick={(e) => handleDownload(e, art)}
                    title="Download .md file"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
