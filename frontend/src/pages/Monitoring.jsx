import { useState, useCallback, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Loader2, CheckCircle2, AlertTriangle, Sparkles, X } from 'lucide-react';
import {
  getMonitoredPolicies,
  enableMonitoring,
  disableMonitoring,
  checkPolicyMonitoring,
  clearSimulatedMonitoring,
  getAlerts,
} from '../services/api';
import {
  MonitoringHeader,
  MonitoringStatsBar,
  ChangeDetectionAlert,
  MonitoredPoliciesGrid,
  MonitoringActivityTimeline,
} from '../components/monitoring';

const Monitoring = () => {
  const [policies, setPolicies] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedbackBanner, setFeedbackBanner] = useState(null);

  const fetchMonitored = useCallback(async () => {
    setLoading(true);
    try {
      const [monRes, alertRes] = await Promise.allSettled([
        getMonitoredPolicies(),
        getAlerts(),
      ]);

      const raw = monRes.status === 'fulfilled' ? monRes.value?.data?.monitoredPolicies || [] : [];
      const formatted = raw.map((m) => {
        const driftCount = parseInt(m.drift_count || 0, 10);
        return {
          policyId: m.policy_id,
          policyName: m.policy_title || m.title || 'Monitored Policy',
          name: m.policy_title || m.title || 'Monitored Policy',
          serviceName: m.policy_title || m.title || 'Web Service',
          url: m.policy_url || m.website_url || '#',
          status: m.enabled ? 'active' : 'paused',
          checkFrequency: m.frequency ? m.frequency.charAt(0).toUpperCase() + m.frequency.slice(1) : 'Weekly',
          lastChecked: m.last_checked ? new Date(m.last_checked).toLocaleString() : 'Pending check',
          trustScore: parseFloat(m.overall_score) ? parseFloat(m.overall_score).toFixed(1) : '7.0',
          riskLevel: m.risk_level || 'Moderate',
          changesDetected: driftCount,
          driftCount,
          changeSeverity: driftCount > 0 ? 'major' : 'none',
          category: 'Web Service',
          icon: '🛡️',
        };
      });
      setPolicies(formatted);

      if (alertRes.status === 'fulfilled') {
        const rawAlerts = alertRes.value?.data?.alerts || alertRes.value?.data || [];
        setAlerts(Array.isArray(rawAlerts) ? rawAlerts : []);
      }
    } catch (err) {
      setPolicies([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMonitored();
  }, [fetchMonitored]);

  const handleToggleStatus = useCallback(async (policyId) => {
    const target = policies.find((p) => p.policyId === policyId);
    if (!target) return;
    const newStatus = target.status === 'paused' ? 'active' : 'paused';

    setPolicies((prev) =>
      prev.map((p) => (p.policyId === policyId ? { ...p, status: newStatus } : p))
    );

    try {
      if (newStatus === 'active') {
        await enableMonitoring(policyId);
      } else {
        await disableMonitoring(policyId);
      }
    } catch (e) {
      // Revert on error
      setPolicies((prev) =>
        prev.map((p) => (p.policyId === policyId ? { ...p, status: target.status } : p))
      );
    }
  }, [policies]);

  const handleChangeFrequency = useCallback(async (policyId, frequency) => {
    setPolicies((prev) =>
      prev.map((p) =>
        p.policyId === policyId ? { ...p, checkFrequency: frequency } : p
      )
    );
    try {
      await enableMonitoring(policyId, { frequency });
    } catch (err) {
      console.error('Failed to update frequency', err);
    }
  }, []);

  // "Test Monitoring Now" Handler
  const handleTestMonitoring = useCallback(async (policyId, simulate = false) => {
    try {
      const res = await checkPolicyMonitoring(policyId, simulate);
      const data = res?.data;

      if (data?.changed) {
        const isSim = Boolean(data.isSimulated);
        setFeedbackBanner({
          type: isSim ? 'simulated' : 'drift',
          title: isSim
            ? '🧪 [TEST / SIMULATED] Policy Drift Simulation (Real Baseline Unchanged)'
            : `🚨 Privacy Policy Drift Detected! (Version v${data.newVersion}.0)`,
          message: data.aiSummary || data.message,
          score: `${data.newScore}/10 (${data.riskLevel} Risk)`,
          policyId,
          isSimulated: isSim,
        });
      } else {
        setFeedbackBanner({
          type: 'clean',
          title: '✅ Policy Verified Clean — No Changes Detected',
          message: data?.message || 'SHA-256 content signature matches previous audit. No data collection or sharing drift was found.',
          lastChecked: new Date().toLocaleTimeString(),
        });
      }

      // Refresh list to update timestamps and version count
      await fetchMonitored();
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        title: '⚠️ Monitoring Check Failed',
        message: err.response?.data?.message || err.message || 'Could not connect to policy endpoint.',
      });
    }
  }, [fetchMonitored]);

  const handleClearSimulations = useCallback(async () => {
    try {
      await clearSimulatedMonitoring();
      if (feedbackBanner?.isSimulated) {
        setFeedbackBanner(null);
      }
      await fetchMonitored();
    } catch (err) {
      console.error('Failed to clear simulation data', err);
    }
  }, [fetchMonitored, feedbackBanner]);

  const simulatedAlerts = alerts.filter((a) => a.type === 'simulated_drift');
  const realAlerts = alerts.filter((a) => a.type !== 'simulated_drift');

  const stats = {
    totalMonitored: policies.length,
    activeAlerts: realAlerts.filter((a) => !a.is_read).length || policies.reduce((acc, p) => acc + (p.driftCount || 0), 0),
    changesThisMonth: policies.reduce((acc, p) => acc + (p.driftCount || 0), 0),
    activeMonitoring: policies.filter((p) => p.status === 'active').length,
    avgCheckFrequency: 'Weekly',
  };

  // Convert alerts to timeline events
  const timelineEvents = alerts.slice(0, 5).map((a) => ({
    id: a.id,
    type: a.type === 'policy_drift' ? 'change_detected' : a.type === 'simulated_drift' ? 'alert' : 'check',
    title: a.type === 'simulated_drift' && !a.title?.includes('TEST') ? `[TEST / SIMULATED] ${a.title}` : a.title,
    description: a.message,
    timestamp: a.created_at,
    severity: a.type === 'simulated_drift' ? 'moderate' : 'major',
  }));

  const latestDriftAlert = realAlerts.find((a) => a.type === 'policy_drift');

  return (
    <div className="space-y-6 pb-12 animate-fade-in">
      {/* Breadcrumbs */}
      <nav className="flex items-center gap-2 text-xs font-semibold text-text-tertiary">
        <Link to="/dashboard" className="hover:text-primary transition-colors">
          Dashboard
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-text-primary font-bold">Monitoring</span>
      </nav>

      {/* 1. Page Header */}
      <MonitoringHeader />

      {/* 2. Interactive Feedback Banner from "Test Monitoring Now" */}
      {feedbackBanner && (
        <div
          className={`p-4 sm:p-5 rounded-2xl border relative flex items-start gap-3.5 animate-fade-in shadow-sm ${
            feedbackBanner.type === 'drift'
              ? 'bg-danger/10 border-danger/30 text-danger-dark'
              : feedbackBanner.type === 'simulated' || feedbackBanner.type === 'error'
              ? 'bg-warning/10 border-warning/30 text-warning-dark'
              : 'bg-primary/10 border-primary/30 text-text-primary'
          }`}
        >
          {feedbackBanner.type === 'drift' ? (
            <AlertTriangle className="w-6 h-6 shrink-0 text-danger mt-0.5" />
          ) : feedbackBanner.type === 'simulated' || feedbackBanner.type === 'error' ? (
            <AlertTriangle className="w-6 h-6 shrink-0 text-warning mt-0.5" />
          ) : (
            <CheckCircle2 className="w-6 h-6 shrink-0 text-primary mt-0.5" />
          )}

          <div className="flex-1 pr-6">
            <div className="flex items-center gap-2 flex-wrap">
              {feedbackBanner.isSimulated && (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-warning text-slate-900">
                  TEST / SIMULATED
                </span>
              )}
              <h4 className="text-sm font-bold">{feedbackBanner.title}</h4>
            </div>
            <p className="text-xs mt-1 leading-relaxed text-text-secondary">{feedbackBanner.message}</p>
            {feedbackBanner.score && (
              <p className="text-xs font-semibold text-text-primary mt-2">
                {feedbackBanner.isSimulated ? 'Simulated Test Score:' : 'New Trust Score:'}{' '}
                <span className={`${feedbackBanner.isSimulated ? 'text-warning' : 'text-danger'} font-bold`}>
                  {feedbackBanner.score}
                </span>
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="p-1 rounded-lg hover:bg-black/10 text-text-tertiary hover:text-text-primary transition-colors absolute top-3 right-3 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Simulation Test Data Reset Bar */}
      {simulatedAlerts.length > 0 && (
        <div className="bg-warning/10 border border-warning/30 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-text-primary">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-warning text-slate-900">
              TEST / SIMULATED
            </span>
            <span>
              {simulatedAlerts.length} simulated drift test record(s) stored. Real policy baselines and monitoring history are unchanged.
            </span>
          </div>
          <button
            type="button"
            onClick={handleClearSimulations}
            className="px-3 py-1.5 rounded-xl bg-card border border-warning/40 text-xs font-bold text-warning hover:bg-warning/10 transition-colors cursor-pointer shrink-0"
          >
            Clear Simulation Data
          </button>
        </div>
      )}

      {/* 3. Latest Change Detection Banner (if any drift occurred previously) */}
      {latestDriftAlert && !feedbackBanner && (
        <ChangeDetectionAlert
          change={{
            policyId: latestDriftAlert.policy_id,
            serviceIcon: '🛡️',
            changeTitle: latestDriftAlert.title,
            changeDescription: latestDriftAlert.message,
            detectedAt: latestDriftAlert.created_at,
            affectedSections: ['Data Collection', 'Third-Party Sharing', 'Tracking'],
            impactSummary: 'Statutory DPDP and telemetry updates require user review.',
          }}
        />
      )}

      {/* 4. Stats Bar */}
      <MonitoringStatsBar stats={stats} />

      {/* 5. Monitored Policies Grid */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 space-y-3">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
          <p className="text-sm font-semibold text-text-secondary">Loading monitored domains...</p>
        </div>
      ) : policies.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl p-12 text-center space-y-3 shadow-sm">
          <p className="text-sm font-bold text-text-primary">No policies currently monitored</p>
          <p className="text-xs text-text-secondary max-w-sm mx-auto">
            Enable monitoring when analyzing a policy to receive automated background drift sweeps.
          </p>
          <div className="pt-2">
            <Link
              to="/analyze"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark transition-all"
            >
              Analyze & Monitor New Policy
            </Link>
          </div>
        </div>
      ) : (
        <MonitoredPoliciesGrid
          policies={policies}
          onToggleStatus={handleToggleStatus}
          onChangeFrequency={handleChangeFrequency}
          onTestMonitoring={handleTestMonitoring}
        />
      )}

      {/* 6. Activity Timeline */}
      {timelineEvents.length > 0 && (
        <MonitoringActivityTimeline events={timelineEvents} />
      )}
    </div>
  );
};

export default Monitoring;
