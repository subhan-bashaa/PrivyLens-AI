import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, AlertTriangle, AlertOctagon, Check, Trash2, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { exportUserArchive, deleteUserAccount } from '../../services/api';

const DangerZoneSettingsTab = () => {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const [exporting, setExporting] = useState(false);
  const [clearedHistory, setClearedHistory] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleExportDataArchive = async () => {
    setExporting(true);
    setErrorMsg('');
    try {
      const res = await exportUserArchive();
      const archiveData = res?.data?.archive;
      if (!archiveData) throw new Error('Empty export payload returned.');

      const blob = new Blob([JSON.stringify(archiveData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `privylens-personal-data-archive-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err.message || 'Failed to export personal data archive.');
    } finally {
      setExporting(false);
    }
  };

  const handleClearHistory = () => {
    localStorage.removeItem('privylens_bookmarks');
    setClearedHistory(true);
    setTimeout(() => setClearedHistory(false), 2500);
  };

  const handleDeleteAccount = async () => {
    if (confirmText !== 'DELETE') {
      setErrorMsg('Please type DELETE exactly to confirm account deletion.');
      return;
    }

    setDeleting(true);
    setErrorMsg('');
    try {
      await deleteUserAccount(confirmText);
      setShowDeleteModal(false);
      logout();
      navigate('/login');
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Failed to delete account.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 1. Data Sovereignty & Export */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <Download className="w-4 h-4 text-primary" />
              <span>Export Personal Data Archive (GDPR Article 20)</span>
            </h3>
            <p className="text-xs text-text-secondary leading-relaxed">
              Download a JSON archive of your real profile, settings, analyzed policies, alerts, and reports from PostgreSQL.
            </p>
          </div>

          <button
            type="button"
            disabled={exporting}
            onClick={handleExportDataArchive}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-background hover:bg-background-hover text-text-primary border border-border hover:border-primary/40 text-xs font-bold transition-all cursor-pointer shrink-0 shadow-2xs disabled:opacity-50"
          >
            {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" /> : <Download className="w-3.5 h-3.5 text-primary" />}
            {exporting ? 'Exporting...' : 'Download Archive (.json)'}
          </button>
        </div>
      </div>

      {/* 2. Clear Local Cache */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-text-primary">
              Clear Local Browser Cache
            </h3>
            <p className="text-xs text-text-secondary leading-relaxed">
              Purges local browser bookmarks cache while keeping your PostgreSQL policies, monitoring, and reports intact.
            </p>
          </div>

          <button
            type="button"
            onClick={handleClearHistory}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-background hover:bg-amber-500/10 text-text-secondary hover:text-amber-500 border border-border hover:border-amber-500/30 text-xs font-semibold transition-all cursor-pointer shrink-0"
          >
            {clearedHistory ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span className="text-emerald-500 font-bold">Cache Cleared!</span>
              </>
            ) : (
              <span>Clear Local Cache</span>
            )}
          </button>
        </div>
      </div>

      {/* 3. Red Alert / Danger Zone Card */}
      <div className="bg-danger/5 border border-danger/25 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-danger/10 text-danger flex items-center justify-center shrink-0 mt-0.5">
            <AlertOctagon className="w-5 h-5" />
          </div>

          <div className="space-y-1 flex-1">
            <h3 className="text-sm font-bold text-danger">
              Irreversible Account Deletion
            </h3>
            <p className="text-xs text-text-secondary leading-relaxed">
              Permanently purge your user profile, active policy watchlists, API keys, and audit reports from PostgreSQL. This action cannot be undone.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setConfirmText('');
              setErrorMsg('');
              setShowDeleteModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-danger text-white hover:bg-danger-dark text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-sm"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete Account
          </button>
        </div>
      </div>

      {/* Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md shadow-2xl p-6 space-y-4 animate-scale-in">
            <div className="w-12 h-12 rounded-2xl bg-danger/10 text-danger flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-base font-bold text-text-primary">
                Confirm Account Deletion
              </h3>
              <p className="text-xs text-text-secondary leading-relaxed">
                Type <span className="font-mono font-bold text-danger">DELETE</span> below to permanently delete your PrivyLens AI account and all associated database records.
              </p>
            </div>

            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="Type DELETE to confirm"
              className="w-full px-3.5 py-2 text-xs bg-background border border-border rounded-xl text-text-primary font-mono focus:outline-hidden focus:border-danger/50"
            />

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 py-2 rounded-xl bg-background hover:bg-background-hover text-text-secondary text-xs font-semibold border border-border transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={deleting || confirmText !== 'DELETE'}
                onClick={handleDeleteAccount}
                className="flex-1 py-2 rounded-xl bg-danger hover:bg-danger-dark text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Yes, Delete Everything'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DangerZoneSettingsTab;
