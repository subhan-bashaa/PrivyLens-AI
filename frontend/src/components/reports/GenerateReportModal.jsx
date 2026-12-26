import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  X,
  Sparkles,
  FileBarChart,
  Scale,
  GitCompare,
  FileCode,
  Loader2,
  AlertTriangle,
  Shield,
} from 'lucide-react';
import { getPolicies, generateReport } from '../../services/api';

const REPORT_TYPES = [
  { id: 'executive', name: 'Executive Privacy Brief', icon: FileBarChart, defaultFormat: 'PDF' },
  { id: 'compliance', name: 'Compliance Audit (GDPR/CCPA/DPDP)', icon: Scale, defaultFormat: 'PDF' },
  { id: 'benchmark', name: 'Category Risk Matrix', icon: GitCompare, defaultFormat: 'CSV' },
  { id: 'manifest', name: 'Complete Clause & Evidence Manifest', icon: FileCode, defaultFormat: 'JSON' },
];

const FORMATS = ['PDF', 'CSV', 'JSON'];

const MODULE_OPTIONS = [
  { id: 'trust_score', label: 'Overall Risk Score & Rating' },
  { id: 'category_pillars', label: 'Category-Wise Findings (Collection, Sharing, Tracking, Retention, Rights, Security)' },
  { id: 'red_flags', label: 'Critical Red Flags & Evidence Quotes' },
  { id: 'user_actions', label: 'Recommended User Defense & Actions' },
];

function extractListTexts(items = []) {
  return (Array.isArray(items) ? items : [])
    .map((item) => (typeof item === 'string' ? item : item?.text || item?.title || item?.description || ''))
    .filter(Boolean);
}

const GenerateReportModal = ({
  isOpen,
  onClose,
  onCreateReport,
  initialTemplate,
}) => {
  const [policies, setPolicies] = useState([]);
  const [loadingPolicies, setLoadingPolicies] = useState(false);
  const [selectedPolicyId, setSelectedPolicyId] = useState('');
  const [selectedType, setSelectedType] = useState(initialTemplate?.templateId || 'executive');
  const [selectedFormat, setSelectedFormat] = useState(initialTemplate?.format || 'PDF');
  const [includedModules, setIncludedModules] = useState([
    'trust_score',
    'category_pillars',
    'red_flags',
    'user_actions',
  ]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialTemplate) {
      if (initialTemplate.templateId) setSelectedType(initialTemplate.templateId);
      if (initialTemplate.format) setSelectedFormat(initialTemplate.format);
    }
  }, [initialTemplate]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const loadPolicies = async () => {
      setLoadingPolicies(true);
      setError('');
      try {
        const res = await getPolicies();
        const analyzed = (res?.data?.policies || []).filter((p) => p.overall_score !== null && p.overall_score !== undefined);
        if (active) {
          setPolicies(analyzed);
          setSelectedPolicyId(analyzed[0]?.id || '');
        }
      } catch (err) {
        if (active) {
          setPolicies([]);
          setError(err?.response?.data?.message || 'Failed to load analyzed policies.');
        }
      } finally {
        if (active) setLoadingPolicies(false);
      }
    };
    loadPolicies();
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleModule = (id) => {
    setIncludedModules((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  const handleGenerate = async () => {
    if (!selectedPolicyId) {
      setError('Please select an analyzed policy first.');
      return;
    }

    setIsGenerating(true);
    setError('');

    try {
      const res = await generateReport(selectedPolicyId);
      const apiReport = res?.data?.report;
      if (!apiReport) {
        throw new Error('Empty report response received from server.');
      }

      const typeObj = REPORT_TYPES.find((t) => t.id === selectedType) || REPORT_TYPES[0];
      const audit = apiReport.audit || {};
      const policy = apiReport.policy || {};
      const score = typeof audit.score === 'number' ? audit.score : parseFloat(audit.score) || 0;
      const redFlagTexts = extractListTexts(audit.redFlags);
      const positiveTexts = extractListTexts(audit.positiveFindings);
      const recTexts = extractListTexts(audit.recommendations);

      const newReport = {
        id: apiReport.reportId,
        reportId: apiReport.reportId,
        title: `${policy.title || 'Policy'} — ${typeObj.name}`,
        type: selectedType,
        reportType: selectedType,
        serviceId: policy.id,
        serviceName: policy.title || 'Audited Policy',
        serviceIcon: '📄',
        generatedAt: apiReport.generatedAt || new Date().toISOString(),
        generatedDate: apiReport.generatedAt ? new Date(apiReport.generatedAt).toLocaleDateString() : 'Just now',
        format: selectedFormat,
        fileSize: `${Math.max(12, Math.round(JSON.stringify(apiReport).length / 1024))} KB`,
        trustScore: score,
        riskLevel: audit.riskLevel || 'Moderate',
        complianceBadges: [
          `Version v${policy.version || 1}.0`,
          `Risk: ${audit.riskLevel || 'Moderate'}`,
          `${(audit.evidence || []).length} Evidence Quotes`,
        ],
        summary: audit.summary || 'No summary recorded for this policy analysis.',
        pillars: audit.pillars || {},
        evidence: audit.evidence || [],
        redFlags: redFlagTexts,
        positiveFindings: positiveTexts,
        recommendations: recTexts,
        keyFindings: redFlagTexts.length > 0 ? redFlagTexts : positiveTexts,
        sectionsCount: includedModules.length,
        author: 'PrivyLens AI PostgreSQL Audit Engine',
        downloadUrl: apiReport.reportUrl || '#',
      };

      onCreateReport(newReport);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to generate report.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-fade-in"
        onClick={!isGenerating ? onClose : undefined}
      />

      {/* Modal Dialog */}
      <div className="relative bg-card border border-border rounded-2xl w-full max-w-xl shadow-2xl z-10 overflow-hidden animate-scale-in">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
              <Sparkles className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-text-primary">
                Generate Privacy & Compliance Report
              </h2>
              <p className="text-xs text-text-secondary">
                Generate a report from your analyzed policies stored in PostgreSQL
              </p>
            </div>
          </div>

          {!isGenerating && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-text-tertiary hover:text-text-primary hover:bg-background transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Modal Body / Progress */}
        {isGenerating ? (
          <div className="p-8 text-center space-y-4">
            <Loader2 className="w-10 h-10 text-primary animate-spin mx-auto" />
            <h3 className="text-base font-bold text-text-primary">
              Compiling Audit Report from Database...
            </h3>
            <p className="text-xs text-text-secondary max-w-xs mx-auto">
              Fetching policy summary, risk scores, category findings, evidence, and recommendations.
            </p>
          </div>
        ) : (
          <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
            {error && (
              <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* 1. Target Analyzed Policy */}
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-text-tertiary">
                1. Select Analyzed Policy
              </label>
              {loadingPolicies ? (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-background border border-border text-xs text-text-secondary">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  <span>Loading your analyzed policies...</span>
                </div>
              ) : policies.length === 0 ? (
                <div className="p-4 rounded-xl bg-background border border-border text-center space-y-2">
                  <p className="text-xs font-semibold text-text-primary">No analyzed policies found</p>
                  <p className="text-[11px] text-text-secondary">
                    Analyze a privacy policy first before generating a compliance report.
                  </p>
                  <Link
                    to="/analyze"
                    onClick={onClose}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary-dark"
                  >
                    Analyze a Policy
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {policies.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPolicyId(p.id)}
                      className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        selectedPolicyId === p.id
                          ? 'border-primary bg-primary/5 text-primary ring-1 ring-primary/20'
                          : 'border-border bg-background hover:bg-background-hover text-text-secondary'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Shield className="w-4 h-4 shrink-0 text-primary" />
                        <span className="text-xs font-bold truncate text-text-primary">{p.title}</span>
                      </div>
                      <span className="text-[10px] font-mono font-bold shrink-0">
                        {parseFloat(p.overall_score).toFixed(1)}/10
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 2. Report Type */}
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-text-tertiary">
                2. Report Template Type
              </label>
              <div className="space-y-2">
                {REPORT_TYPES.map((type) => {
                  const Icon = type.icon;
                  return (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() => {
                        setSelectedType(type.id);
                        setSelectedFormat(type.defaultFormat);
                      }}
                      className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        selectedType === type.id
                          ? 'border-primary bg-primary/5 text-primary ring-1 ring-primary/20'
                          : 'border-border bg-background hover:bg-background-hover text-text-secondary'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4 text-primary" />
                        <span className="text-xs font-bold text-text-primary">
                          {type.name}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-background-subtle border border-border">
                        {type.defaultFormat}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Export Format */}
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-text-tertiary">
                3. File Format
              </label>
              <div className="flex items-center gap-2">
                {FORMATS.map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setSelectedFormat(fmt)}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold font-mono border transition-all cursor-pointer ${
                      selectedFormat === fmt
                        ? 'border-primary bg-primary text-white shadow-xs'
                        : 'border-border bg-background hover:bg-background-hover text-text-secondary'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Included Modules */}
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-text-tertiary">
                4. Included Modules & Sections
              </label>
              <div className="space-y-1.5">
                {MODULE_OPTIONS.map((opt) => (
                  <label
                    key={opt.id}
                    className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-background cursor-pointer text-xs text-text-secondary"
                  >
                    <input
                      type="checkbox"
                      checked={includedModules.includes(opt.id)}
                      onChange={() => toggleModule(opt.id)}
                      className="rounded border-border text-primary focus:ring-primary/20"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        {!isGenerating && (
          <div className="p-4 sm:p-5 bg-background-subtle border-t border-border flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-background transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={!selectedPolicyId || loadingPolicies}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark transition-all shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              Generate Report
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default GenerateReportModal;
