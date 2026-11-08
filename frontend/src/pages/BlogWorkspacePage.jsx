import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useLocation, useNavigate, Link } from 'react-router-dom';
import PipelineStepper from '../components/workflow/PipelineStepper';
import ApprovalPanel from '../components/review/ApprovalPanel';
import MarkdownViewer from '../components/viewer/MarkdownViewer';
import { getBlogState, resumeBlogWorkflow, getArticleById } from '../api/blogApi';
import { AlertCircle, ArrowLeft, RefreshCw, PlusCircle } from 'lucide-react';

export default function BlogWorkspacePage() {
  const { threadId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const [workflowState, setWorkflowState] = useState(location.state?.initialData || null);
  const [loading, setLoading] = useState(!workflowState);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);

  // Synchronizes state and updates browser history so reloads don't revert to Gate 1
  const updateState = useCallback((newState) => {
    setWorkflowState(newState);
    if (!threadId || !newState) return;
    try {
      window.history.replaceState(
        { ...window.history.state, usr: { initialData: newState } },
        ''
      );
    } catch (_) {}
  }, [threadId]);

  // Fetch thread state on mount, refresh, or session reload directly from PostgreSQL
  const fetchState = useCallback(async (showSpinner = true) => {
    if (!threadId) return;
    if (showSpinner) setLoading(true);
    setError(null);

    try {
      // 1. Try to fetch active workflow snapshot from PostgreSQL LangGraph checkpointer
      const data = await getBlogState(threadId);
      updateState(data);
    } catch (err) {
      // 2. If workflow session completed and saved, fetch from PostgreSQL articles library
      try {
        const savedArticle = await getArticleById(threadId);
        if (savedArticle && savedArticle.content) {
          updateState({
            thread_id: savedArticle.thread_id,
            status: 'completed',
            stage: 'completed',
            final_blog: savedArticle.content,
            topic: savedArticle.topic,
            style: savedArticle.style,
          });
          return;
        }
      } catch (_) {}

      setError(err.message || 'Failed to load thread state. Ensure backend is running.');
    } finally {
      setLoading(false);
    }
  }, [threadId, updateState]);

  useEffect(() => {
    // Clean up any legacy localStorage thread keys to keep browser storage lightweight
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith('postgraph_thread_'))
        .forEach((k) => localStorage.removeItem(k));
    } catch (_) {}

    // Sync with PostgreSQL on mount or when threadId changes
    fetchState(false);
  }, [threadId, fetchState]);

  const handleResumeWorkflow = async (action, feedback = '') => {
    if (!threadId) return;
    setActionLoading(true);
    setError(null);
    try {
      const response = await resumeBlogWorkflow(threadId, action, feedback);
      updateState(response);
    } catch (err) {
      setError(err.message || 'Failed to resume workflow.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReset = () => {
    navigate('/');
  };

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400">
        <div className="h-8 w-8 border-3 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
        <span className="text-sm font-medium">Loading session state ({threadId.slice(0, 8)}...)...</span>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Top Breadcrumb & Thread Navigation */}
      <div className="flex items-center justify-between text-xs text-slate-400 pb-2 border-b border-slate-800/80">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Home</span>
        </Link>

        <div className="flex items-center gap-2">
          <span className="font-mono text-slate-500">Session: {threadId}</span>
          <button
            onClick={fetchState}
            title="Refresh State"
            className="p-1 hover:text-white text-slate-400 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="p-4 sm:p-5 rounded-xl bg-rose-950/40 border border-rose-500/40 text-rose-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-rose-400" />
            <div className="text-xs space-y-1">
              <span className="font-semibold block text-sm">Session Expired or Not Found</span>
              <p className="text-rose-300/80">
                {error.includes('expired') || error.includes('not found')
                  ? 'This in-memory workflow session reset when the backend restarted. Please start a fresh article to continue.'
                  : error}
              </p>
            </div>
          </div>
          <button
            onClick={() => navigate('/')}
            className="flex-shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md transition-all cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Start New Article</span>
          </button>
        </div>
      )}

      {/* Pipeline Stepper Tracker */}
      {workflowState && (
        <PipelineStepper
          currentStage={workflowState.stage}
          status={workflowState.status}
        />
      )}

      {/* Review Gate (Gate 1 or Gate 2) */}
      {workflowState && workflowState.status === 'awaiting_approval' && (
        <ApprovalPanel
          stage={workflowState.stage}
          content={workflowState.content_for_review}
          sources={workflowState.sources}
          revisionCount={workflowState.revision_count}
          maxRevisions={workflowState.max_revisions}
          onApprove={(feedback) => handleResumeWorkflow('approve', feedback)}
          onRevise={(feedback) => handleResumeWorkflow('revise', feedback)}
          loading={actionLoading}
        />
      )}

      {/* Final Completed Article */}
      {workflowState && workflowState.status === 'completed' && workflowState.final_blog && (
        <MarkdownViewer
          content={workflowState.final_blog}
          threadId={threadId}
          topic={workflowState.topic}
          style={workflowState.style}
          onReset={handleReset}
        />
      )}
    </div>
  );
}
