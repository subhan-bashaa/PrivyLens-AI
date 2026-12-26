import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  Search,
  Trash2,
  ExternalLink,
  ArrowRight,
  Download,
  Tag,
  PlusCircle,
  Loader2,
  AlertTriangle,
  X,
} from 'lucide-react';
import { getBookmarks, createBookmark, deleteBookmark, getPolicies } from '../services/api';

const Bookmarks = () => {
  const [bookmarks, setBookmarks] = useState([]);
  const [availablePolicies, setAvailablePolicies] = useState([]);
  const [selectedPolicyId, setSelectedPolicyId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRisk, setSelectedRisk] = useState('All');
  const [toastMessage, setToastMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const [bmRes, polRes] = await Promise.all([getBookmarks(), getPolicies()]);
      const rawBookmarks = bmRes?.data?.bookmarks || [];
      const formatted = rawBookmarks.map((b) => {
        const risk = (b.risk_level || 'moderate').toLowerCase();
        return {
          id: b.id,
          policyId: b.policy_id,
          title: b.title || 'Audited Privacy Policy',
          url: b.url || '#',
          riskLevel: risk.includes('high') ? 'high' : risk.includes('low') ? 'low' : 'medium',
          overallScore: b.overall_score !== null && b.overall_score !== undefined ? parseFloat(b.overall_score).toFixed(1) : null,
          summary: b.summary || 'Saved privacy policy record.',
          monitoringEnabled: Boolean(b.monitoring_enabled),
          versionNumber: b.version_number || 1,
          savedAt: b.created_at ? new Date(b.created_at).toLocaleDateString() : 'Recently',
        };
      });
      setBookmarks(formatted);

      const policies = polRes?.data?.policies || [];
      setAvailablePolicies(policies);
      const bookmarkedIds = new Set(formatted.map((b) => b.policyId));
      const firstUnbookmarked = policies.find((p) => !bookmarkedIds.has(p.id));
      setSelectedPolicyId(firstUnbookmarked?.id || '');
    } catch (err) {
      setErrorMessage(err?.response?.data?.message || 'Failed to load bookmarks from database.');
      setBookmarks([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddBookmark = async () => {
    if (!selectedPolicyId) return;
    const policy = availablePolicies.find((p) => p.id === selectedPolicyId);
    if (!policy) return;

    setSaving(true);
    setErrorMessage('');
    try {
      await createBookmark({
        policyId: policy.id,
        title: policy.title,
        url: policy.policy_url || policy.website_url || '#',
      });
      setToastMessage('Policy bookmarked');
      setTimeout(() => setToastMessage(''), 2500);
      await loadData();
    } catch (err) {
      setErrorMessage(err?.response?.data?.message || 'Failed to add bookmark.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    const prev = bookmarks;
    setBookmarks((list) => list.filter((b) => b.id !== id));
    setErrorMessage('');
    try {
      await deleteBookmark(id);
      setToastMessage('Bookmark removed');
      setTimeout(() => setToastMessage(''), 2500);
      await loadData();
    } catch (err) {
      setBookmarks(prev);
      setErrorMessage(err?.response?.data?.message || 'Failed to remove bookmark.');
    }
  };

  const handleExport = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(bookmarks, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', 'privylens_saved_bookmarks.json');
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    setToastMessage('Bookmarks exported to JSON');
    setTimeout(() => setToastMessage(''), 2500);
  };

  const filtered = bookmarks.filter((b) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      b.title.toLowerCase().includes(q) ||
      b.url.toLowerCase().includes(q) ||
      b.summary.toLowerCase().includes(q);

    const matchesRisk = selectedRisk === 'All' || b.riskLevel.toLowerCase() === selectedRisk.toLowerCase();
    return matchesSearch && matchesRisk;
  });

  const highRiskCount = bookmarks.filter((b) => b.riskLevel === 'high').length;
  const mediumRiskCount = bookmarks.filter((b) => b.riskLevel === 'medium').length;
  const monitoredCount = bookmarks.filter((b) => b.monitoringEnabled).length;
  const bookmarkedIds = new Set(bookmarks.map((b) => b.policyId));
  const unbookmarkedPolicies = availablePolicies.filter((p) => !bookmarkedIds.has(p.id));

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary flex items-center gap-2.5">
            <Bookmark className="w-6 h-6 text-primary" />
            Saved Policies & Bookmarks
          </h1>
          <p className="text-xs text-text-secondary mt-1">
            Quickly access and track your bookmarked privacy policies stored in PostgreSQL.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          {toastMessage && (
            <span className="text-xs font-bold text-emerald-500 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-xl animate-fade-in">
              ✓ {toastMessage}
            </span>
          )}

          <button
            type="button"
            onClick={handleExport}
            disabled={bookmarks.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-background hover:bg-background-hover border border-border text-text-primary text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-text-tertiary" />
            Export JSON
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="bg-danger/10 border border-danger/30 text-danger rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs font-semibold">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button type="button" onClick={() => setErrorMessage('')} className="p-1 rounded-lg hover:bg-danger/10 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-card border border-border rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-bold text-text-tertiary uppercase tracking-wider">Total Bookmarks</div>
          <div className="text-2xl font-black text-text-primary mt-1">{bookmarks.length}</div>
          <div className="text-[11px] text-text-secondary mt-0.5">Saved privacy policies</div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-bold text-text-tertiary uppercase tracking-wider">High Risk</div>
          <div className="text-2xl font-black text-danger mt-1">{highRiskCount}</div>
          <div className="text-[11px] text-text-secondary mt-0.5">High severity profiles</div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-bold text-text-tertiary uppercase tracking-wider">Moderate Risk</div>
          <div className="text-2xl font-black text-warning mt-1">{mediumRiskCount}</div>
          <div className="text-[11px] text-text-secondary mt-0.5">Discretionary terms</div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-bold text-text-tertiary uppercase tracking-wider">Monitored Policies</div>
          <div className="text-2xl font-black text-primary mt-1">{monitoredCount}</div>
          <div className="text-[11px] text-text-secondary mt-0.5">Active watches bookmarked</div>
        </div>
      </div>

      {/* Add Bookmark Bar */}
      {unbookmarkedPolicies.length > 0 && (
        <div className="bg-card border border-border rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3">
          <span className="text-xs font-bold text-text-primary shrink-0">Bookmark a Policy:</span>
          <select
            value={selectedPolicyId}
            onChange={(e) => setSelectedPolicyId(e.target.value)}
            className="flex-1 px-3 py-2 text-xs rounded-xl bg-background border border-border text-text-primary focus:outline-hidden focus:border-primary/50 cursor-pointer"
          >
            {unbookmarkedPolicies.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.policy_url})
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={saving || !selectedPolicyId}
            onClick={handleAddBookmark}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold transition-all cursor-pointer disabled:opacity-50 shrink-0"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlusCircle className="w-3.5 h-3.5" />}
            {saving ? 'Saving...' : 'Add Bookmark'}
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="bg-card border border-border rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary" />
          <input
            type="text"
            placeholder="Search by policy title, URL, or summary..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl bg-background border border-border text-text-primary placeholder:text-text-tertiary focus:outline-hidden focus:border-primary/50"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-text-secondary font-medium">Risk:</span>
          <select
            value={selectedRisk}
            onChange={(e) => setSelectedRisk(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl bg-background border border-border text-text-primary focus:outline-hidden focus:border-primary/50 cursor-pointer"
          >
            <option value="All">All Risk Levels</option>
            <option value="high">High Risk</option>
            <option value="medium">Moderate Risk</option>
            <option value="low">Low Risk</option>
          </select>
        </div>
      </div>

      {/* Bookmarks List */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 space-y-3">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
          <p className="text-xs font-semibold text-text-secondary">Loading bookmarks...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl p-12 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <Bookmark className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-text-primary">
            {bookmarks.length === 0 ? 'No saved bookmarks yet' : 'No bookmarks match your search'}
          </h3>
          <p className="text-xs text-text-secondary max-w-sm mx-auto">
            {bookmarks.length === 0
              ? 'Select an analyzed policy above or click Bookmark on any policy summary page to save it here.'
              : 'Try clearing your search query or switching risk filters.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const isHigh = item.riskLevel === 'high';
            const isMedium = item.riskLevel === 'medium';

            return (
              <div
                key={item.id}
                className="bg-card border border-border rounded-2xl p-5 shadow-sm hover:border-primary/40 transition-all space-y-3.5"
              >
                {/* Header row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-3">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary font-bold text-xs">
                      {item.title}
                    </span>
                    <span className="text-xs text-text-tertiary flex items-center gap-1">
                      <Tag className="w-3 h-3" />
                      v{item.versionNumber}.0
                    </span>
                    <span className="text-[11px] text-text-tertiary">• Saved {item.savedAt}</span>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    {item.overallScore && (
                      <span className="text-xs font-mono font-bold text-text-primary">
                        {item.overallScore}/10
                      </span>
                    )}
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                        isHigh
                          ? 'bg-danger/10 text-danger border-danger/20'
                          : isMedium
                          ? 'bg-warning/10 text-warning border-warning/20'
                          : 'bg-primary/10 text-primary border-primary/20'
                      }`}
                    >
                      {item.riskLevel.toUpperCase()} RISK
                    </span>

                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      title="Remove bookmark"
                      className="p-1.5 rounded-lg text-text-tertiary hover:text-danger hover:bg-danger/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Policy URL */}
                <div className="flex items-center gap-2 text-xs text-text-secondary">
                  <ExternalLink className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span className="truncate font-mono text-[11px]">{item.url}</span>
                </div>

                {/* Summary */}
                <p className="text-xs text-text-secondary leading-relaxed">
                  {item.summary}
                </p>

                {/* Action Links */}
                <div className="flex justify-end gap-4 pt-1">
                  <Link
                    to={`/policy/${item.policyId}/summary`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:text-primary-dark hover:underline cursor-pointer"
                  >
                    <span>View Summary</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    to={`/policy/${item.policyId}/details`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-text-secondary hover:text-primary hover:underline cursor-pointer"
                  >
                    <span>Inspect Clauses</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Bookmarks;
