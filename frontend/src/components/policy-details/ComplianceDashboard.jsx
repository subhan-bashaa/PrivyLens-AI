import { Shield, CheckCircle2, AlertCircle, XCircle } from 'lucide-react';

const STATUS_CONFIG = {
  Aligned: {
    icon: CheckCircle2,
    color: 'text-primary',
    bg: 'bg-primary/10',
    border: 'border-primary/20',
    ring: 'stroke-primary',
    trackRing: 'stroke-primary/15',
  },
  Compliant: {
    icon: CheckCircle2,
    color: 'text-primary',
    bg: 'bg-primary/10',
    border: 'border-primary/20',
    ring: 'stroke-primary',
    trackRing: 'stroke-primary/15',
  },
  Partial: {
    icon: AlertCircle,
    color: 'text-warning',
    bg: 'bg-warning/10',
    border: 'border-warning/20',
    ring: 'stroke-warning',
    trackRing: 'stroke-warning/15',
  },
  'Needs Review': {
    icon: XCircle,
    color: 'text-danger',
    bg: 'bg-danger/10',
    border: 'border-danger/20',
    ring: 'stroke-danger',
    trackRing: 'stroke-danger/15',
  },
  'Non-Compliant': {
    icon: XCircle,
    color: 'text-danger',
    bg: 'bg-danger/10',
    border: 'border-danger/20',
    ring: 'stroke-danger',
    trackRing: 'stroke-danger/15',
  },
  'Not assessed': {
    icon: AlertCircle,
    color: 'text-text-tertiary',
    bg: 'bg-page-bg',
    border: 'border-border',
    ring: 'stroke-border',
    trackRing: 'stroke-border/30',
  },
};

const STANDARD_LABELS = {
  dpdp: { name: 'DPDP', full: 'Digital Personal Data Protection Act 2023 (India)', kind: 'Legal Requirement' },
  gdpr: { name: 'GDPR', full: 'General Data Protection Regulation (EU)', kind: 'Legal Requirement' },
  nist: { name: 'NIST', full: 'NIST Privacy Framework v1.0', kind: 'Framework Alignment' },
  ccpa: { name: 'CCPA', full: 'California Consumer Privacy Act (US)', kind: 'Legal Requirement' },
  coppa: { name: 'COPPA', full: "Children's Online Privacy Protection Act (US)", kind: 'Legal Requirement' },
};

// Mini circular progress component
const CircularProgress = ({ percentage, config, size = 60, strokeWidth = 5 }) => {
  const safePct = typeof percentage === 'number' && Number.isFinite(percentage) ? percentage : 0;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (safePct / 100) * circumference;

  return (
    <svg width={size} height={size} className="transform -rotate-90">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        strokeWidth={strokeWidth}
        className={config.trackRing}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        className={config.ring}
        style={{ transition: 'stroke-dashoffset 0.8s ease-out' }}
      />
    </svg>
  );
};

const ComplianceDashboard = ({ complianceSummary }) => {
  if (!complianceSummary) return null;

  const standards = Object.entries(complianceSummary);

  return (
    <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-secondary/10 flex items-center justify-center">
            <Shield className="w-4 h-4 text-secondary" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-text-primary tracking-tight">
              Regulatory Compliance
            </h3>
            <p className="text-xs text-text-secondary">
              Alignment with major privacy regulations
            </p>
          </div>
        </div>
      </div>

      {/* Compliance Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {standards.map(([key, rawData]) => {
          const data = typeof rawData === 'object' && rawData !== null ? rawData : { score: null, status: rawData || 'Not assessed', gaps: '' };
          const standardInfo = STANDARD_LABELS[key] || { name: key.toUpperCase(), full: key, kind: 'Alignment' };
          const hasValidScore = typeof data.score === 'number' && Number.isFinite(data.score);
          const statusLabel = hasValidScore ? (data.status || 'Partial') : 'Not assessed';
          const config = STATUS_CONFIG[statusLabel] || STATUS_CONFIG['Not assessed'];
          const StatusIcon = config.icon;

          return (
            <div
              key={key}
              className={`relative p-4 rounded-xl border ${config.border} ${config.bg} transition-all duration-200 hover:shadow-sm`}
            >
              {/* Top Row: Progress Ring + Score */}
              <div className="flex items-center gap-3 mb-3">
                <div className="relative shrink-0">
                  <CircularProgress percentage={hasValidScore ? data.score : 0} config={config} />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className={`text-xs font-extrabold ${config.color}`}>
                      {hasValidScore ? `${data.score}%` : 'N/A'}
                    </span>
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h4 className="text-sm font-extrabold text-text-primary">
                      {standardInfo.name}
                    </h4>
                    <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-card border border-border text-text-tertiary">
                      {data.kind || standardInfo.kind}
                    </span>
                  </div>
                  <p className="text-[10px] text-text-tertiary leading-tight truncate">
                    {standardInfo.full}
                  </p>
                </div>
              </div>

              {/* Status Badge */}
              <div className="flex items-center gap-1.5 mb-2">
                <StatusIcon className={`w-3.5 h-3.5 ${config.color}`} />
                <span className={`text-xs font-bold ${config.color}`}>
                  {statusLabel}
                </span>
              </div>

              {/* Gap Summary */}
              <p className="text-[11px] text-text-secondary leading-relaxed">
                {data.gaps || 'Evaluated from stored policy evidence.'}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ComplianceDashboard;
