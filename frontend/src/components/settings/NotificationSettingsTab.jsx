import { useState, useEffect } from 'react';
import { Bell, Check, AlertTriangle, Loader2 } from 'lucide-react';
import { getUserSettings, updateUserSettings } from '../../services/api';

const NotificationSettingsTab = () => {
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [monitoringNotifications, setMonitoringNotifications] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    const loadSettings = async () => {
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await getUserSettings();
        const s = res?.data?.settings;
        if (active && s) {
          setEmailNotifications(Boolean(s.email_notifications));
          setMonitoringNotifications(Boolean(s.monitoring_notifications));
        }
      } catch (err) {
        if (active) {
          setErrorMsg(err?.response?.data?.message || 'Failed to load notification settings.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadSettings();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setSavedToast(false);
    try {
      await updateUserSettings({
        emailNotifications,
        monitoringNotifications,
      });
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 3000);
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Failed to save notification settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-card border border-border rounded-2xl p-8 flex items-center justify-center gap-2 text-xs text-text-secondary">
        <Loader2 className="w-4 h-4 animate-spin text-primary" />
        <span>Loading notification preferences...</span>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 animate-fade-in">
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 1. Email & Monitoring Notifications (Persisted in PostgreSQL user_settings) */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
        <div>
          <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
            <Bell className="w-4 h-4 text-primary" />
            <span>Email & Monitoring Notifications</span>
          </h3>
          <p className="text-xs text-text-secondary mt-0.5">
            Preferences are stored in your PostgreSQL user settings and applied to your account
          </p>
        </div>

        <div className="space-y-3 bg-background p-4 rounded-xl border border-border">
          <label className="flex items-center justify-between gap-3 text-xs text-text-secondary cursor-pointer hover:text-text-primary">
            <div>
              <div className="font-bold text-text-primary">Email Notifications</div>
              <div className="text-[11px] text-text-tertiary">
                Receive email alerts when monitored privacy policies change or complete verification
              </div>
            </div>
            <input
              type="checkbox"
              checked={emailNotifications}
              onChange={() => setEmailNotifications(!emailNotifications)}
              className="rounded border-border text-primary focus:ring-primary/20"
            />
          </label>

          <label className="flex items-center justify-between gap-3 text-xs text-text-secondary cursor-pointer hover:text-text-primary pt-3 border-t border-border/60">
            <div>
              <div className="font-bold text-text-primary">Automated Monitoring Alerts</div>
              <div className="text-[11px] text-text-tertiary">
                Create in-app drift alerts and notifications during scheduled background policy sweeps
              </div>
            </div>
            <input
              type="checkbox"
              checked={monitoringNotifications}
              onChange={() => setMonitoringNotifications(!monitoringNotifications)}
              className="rounded border-border text-primary focus:ring-primary/20"
            />
          </label>
        </div>
      </div>

      {/* Save Button */}
      <div className="flex items-center justify-between">
        {savedToast ? (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-500 bg-emerald-500/10 px-3 py-1.5 rounded-xl border border-emerald-500/20 animate-fade-in">
            <Check className="w-3.5 h-3.5" />
            Notification Settings Saved to Database!
          </span>
        ) : (
          <div />
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark transition-all shadow-sm cursor-pointer disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          {saving ? 'Saving...' : 'Save Notification Settings'}
        </button>
      </div>
    </form>
  );
};

export default NotificationSettingsTab;
