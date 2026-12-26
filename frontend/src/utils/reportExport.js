import { generateReport } from '../services/api';

function csvEscape(value) {
  const str = String(value ?? '');
  return `"${str.replace(/"/g, '""')}"`;
}

function formatCategoryRows(audit) {
  const scores = audit?.categoryScores || {};
  const pillars = audit?.pillars || {};
  return [
    { name: 'Data Collection', score: scores.dataCollection, detail: pillars.dataCollection?.summary || '' },
    { name: 'Data Sharing', score: scores.dataSharing, detail: pillars.dataSharing?.summary || '' },
    { name: 'Tracking & Cookies', score: scores.tracking, detail: pillars.tracking?.summary || '' },
    { name: 'Data Retention', score: scores.retention, detail: pillars.retention?.summary || '' },
    { name: 'User Rights', score: scores.userRights, detail: pillars.userRights?.summary || '' },
    { name: 'Security', score: scores.security, detail: pillars.security?.summary || '' },
    { name: 'Sensitive Data', score: scores.sensitiveData, detail: '' },
    { name: 'Consent & Transparency', score: scores.consentTransparency, detail: '' },
    { name: 'Children Privacy', score: scores.childrenPrivacy, detail: '' },
    { name: 'Profiling', score: scores.profiling, detail: '' },
    { name: 'International Transfer', score: scores.internationalTransfer, detail: '' },
  ].filter((row) => row.score !== undefined && row.score !== null || row.detail);
}

export function formatBackendReportContent(report, format = 'PDF') {
  const policy = report?.policy || {};
  const audit = report?.audit || {};
  const upperFormat = String(format || 'PDF').toUpperCase();
  const categories = formatCategoryRows(audit);
  const redFlags = Array.isArray(audit.redFlags) ? audit.redFlags : [];
  const positiveFindings = Array.isArray(audit.positiveFindings) ? audit.positiveFindings : [];
  const recommendations = Array.isArray(audit.recommendations) ? audit.recommendations : [];
  const evidence = Array.isArray(audit.evidence) ? audit.evidence : [];

  if (upperFormat === 'JSON') {
    return {
      extension: 'json',
      mimeType: 'application/json',
      content: JSON.stringify(
        {
          reportId: report.reportId,
          generatedAt: report.generatedAt,
          policy,
          riskScore: audit.score,
          riskLevel: audit.riskLevel,
          summary: audit.summary,
          categoryScores: audit.categoryScores || {},
          pillars: audit.pillars || {},
          redFlags,
          positiveFindings,
          recommendations,
          evidence,
        },
        null,
        2
      ),
    };
  }

  if (upperFormat === 'CSV') {
    const lines = ['Section,Item,Score_or_Severity,Details'];
    lines.push(
      ['Overview', policy.title || 'Privacy Policy', `${audit.score ?? 'N/A'}/10 (${audit.riskLevel || 'N/A'})`, audit.summary || '']
        .map(csvEscape)
        .join(',')
    );
    categories.forEach((c) => {
      const displayScore = c.score !== undefined && c.score !== null
        ? `${(c.score > 10 ? c.score / 10 : c.score).toFixed(1)}/10`
        : 'N/A';
      lines.push(['Category Finding', c.name, displayScore, c.detail].map(csvEscape).join(','));
    });
    redFlags.forEach((rf) => {
      lines.push(
        ['Red Flag', rf.title || rf.category || 'Concern', rf.severity || 'High', rf.description || rf.detail || '']
          .map(csvEscape)
          .join(',')
      );
    });
    evidence.forEach((ev, idx) => {
      const quote = typeof ev === 'string' ? ev : ev.quote || ev.clause || ev.text || JSON.stringify(ev);
      const sec = typeof ev === 'object' ? (ev.section || ev.category || `Evidence #${idx + 1}`) : `Evidence #${idx + 1}`;
      lines.push(['Evidence', sec, 'Verified Quote', quote].map(csvEscape).join(','));
    });
    recommendations.forEach((rec, idx) => {
      const text = typeof rec === 'string' ? rec : rec.recommendation || rec.text || JSON.stringify(rec);
      lines.push(['Recommendation', `Action #${idx + 1}`, 'Actionable', text].map(csvEscape).join(','));
    });
    return {
      extension: 'csv',
      mimeType: 'text/csv',
      content: lines.join('\n'),
    };
  }

  // Default PDF / Structured Executive Report (.txt)
  const categoryBlock = categories.length
    ? categories
        .map((c) => {
          const s = c.score !== undefined && c.score !== null
            ? `${(c.score > 10 ? c.score / 10 : c.score).toFixed(1)}/10`
            : 'N/A';
          return `- ${c.name}: ${s}${c.detail ? `\n  ${c.detail}` : ''}`;
        })
        .join('\n')
    : 'No category findings available.';

  const redFlagsBlock = redFlags.length
    ? redFlags
        .map((rf, i) => `${i + 1}. [${rf.severity || 'Risk'}] ${rf.title || 'Concern'}: ${rf.description || rf.detail || ''}`)
        .join('\n')
    : 'No critical red flags recorded.';

  const positiveBlock = positiveFindings.length
    ? positiveFindings
        .map((pf, i) => `${i + 1}. ${pf.title || 'Safeguard'}: ${pf.description || pf.detail || ''}`)
        .join('\n')
    : 'None recorded.';

  const evidenceBlock = evidence.length
    ? evidence
        .map((ev, i) => {
          const quote = typeof ev === 'string' ? ev : ev.quote || ev.clause || ev.text || JSON.stringify(ev);
          const sec = typeof ev === 'object' && ev.section ? `[${ev.section}] ` : '';
          return `${i + 1}. ${sec}"${quote}"`;
        })
        .join('\n')
    : 'No verbatim evidence records attached.';

  const recBlock = recommendations.length
    ? recommendations
        .map((rec, i) => `${i + 1}. ${typeof rec === 'string' ? rec : rec.recommendation || rec.text || JSON.stringify(rec)}`)
        .join('\n')
    : 'No recommendations available.';

  return {
    extension: 'txt',
    mimeType: 'text/plain',
    content: `================================================================================
                    PRIVYLENS AI — PRIVACY COMPLIANCE REPORT
================================================================================
Report ID      : ${report.reportId || 'N/A'}
Policy Name    : ${policy.title || 'Privacy Policy'}
Version        : v${policy.version || 1}.0
Policy URL     : ${policy.policyUrl || policy.websiteUrl || 'N/A'}
Risk Score     : ${audit.score ?? 'N/A'} / 10 (lower = fewer privacy concerns)
Risk Level     : ${String(audit.riskLevel || 'Moderate').toUpperCase()}
Generated At   : ${new Date(report.generatedAt || Date.now()).toUTCString()}

--------------------------------------------------------------------------------
1. EXECUTIVE SUMMARY
--------------------------------------------------------------------------------
${audit.summary || 'No summary available.'}

--------------------------------------------------------------------------------
2. CATEGORY FINDINGS & SCORES
--------------------------------------------------------------------------------
${categoryBlock}

--------------------------------------------------------------------------------
3. RED FLAGS
--------------------------------------------------------------------------------
${redFlagsBlock}

--------------------------------------------------------------------------------
4. POSITIVE FINDINGS
--------------------------------------------------------------------------------
${positiveBlock}

--------------------------------------------------------------------------------
5. EVIDENCE QUOTES
--------------------------------------------------------------------------------
${evidenceBlock}

--------------------------------------------------------------------------------
6. RECOMMENDATIONS
--------------------------------------------------------------------------------
${recBlock}
================================================================================`,
  };
}

export async function exportPolicyReportFromApi(policyId, format = 'PDF') {
  if (!policyId) {
    throw new Error('Policy ID is required to generate a report.');
  }
  const res = await generateReport(policyId);
  const report = res?.data?.report;
  if (!report || !report.audit) {
    throw new Error('Invalid report payload received from server.');
  }

  const { content, extension, mimeType } = formatBackendReportContent(report, format);
  const slug = (report.policy?.title || 'privacy-policy')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const filename = `${slug}-report.${extension}`;

  if (typeof document !== 'undefined') {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return { report, filename, format };
}
