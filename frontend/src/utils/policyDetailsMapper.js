// Deterministic mapper from backend policy_analysis records to PolicyDetails UI props

const DIMENSION_TO_CATEGORY_SCORE_KEY = {
  data_collection: 'dataCollection',
  data_sharing: 'dataSharing',
  tracking: 'tracking',
  retention: 'retention',
  user_rights: 'userRights',
  security: 'security',
  sensitive_data: 'sensitiveData',
  consent: 'consentTransparency',
  children: 'childrenPrivacy',
  automated_decision: 'profiling',
  international_transfers: 'internationalTransfer',
};

const DIMENSION_TO_FILTER_CATEGORY = {
  data_collection: 'collection',
  sensitive_data: 'collection',
  data_sharing: 'sharing',
  international_transfers: 'sharing',
  tracking: 'tracking',
  automated_decision: 'tracking',
  retention: 'retention',
  user_rights: 'rights',
  consent: 'rights',
  children: 'rights',
  security: 'security',
};

function humanizeFactor(factor) {
  if (!factor) return 'Policy Clause';
  if (factor.includes(' ')) return factor;
  return factor
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function classifyClauseSeverity(ev, categoryScores = {}) {
  const dim = String(ev?.dimension || '').toLowerCase();
  const state = String(ev?.state || '');

  if (dim === 'positive safeguard' || /mitigation verified/i.test(state)) {
    return 'low';
  }

  const explicitMatch = state.match(/Severity:\s*(Critical|High|Medium|Low)/i);
  if (explicitMatch) {
    return explicitMatch[1].toLowerCase();
  }

  const scoreKey = DIMENSION_TO_CATEGORY_SCORE_KEY[dim];
  const rawScore = scoreKey ? categoryScores?.[scoreKey] : undefined;
  if (typeof rawScore === 'number' && Number.isFinite(rawScore)) {
    const score100 = rawScore <= 10 ? rawScore * 10 : rawScore;
    if (score100 > 80) return 'critical';
    if (score100 > 60) return 'high';
    if (score100 > 30) return 'medium';
    return 'low';
  }

  return 'medium';
}

function buildClauseInterpretation(ev, matchedRefs, categoryScore100) {
  if (ev?.description && String(ev.description).trim()) {
    return String(ev.description).trim();
  }

  const factorLabel = humanizeFactor(ev?.factor);
  const sectionLabel = ev?.section ? `under "${ev.section}"` : 'in this policy';
  const stateText = ev?.state ? ` (${ev.state})` : '';
  const refNote =
    matchedRefs.length > 0
      ? ` Relevant baseline: ${matchedRefs.map((r) => `${r.document} ${r.section}`).join(', ')}.`
      : '';

  return `${factorLabel} was identified ${sectionLabel}${stateText}.${refNote}`;
}

function buildImpactDescription(ev, severity, categoryScore100) {
  const dim = String(ev?.dimension || '').toLowerCase();
  const scoreNote =
    typeof categoryScore100 === 'number'
      ? ` (category risk score: ${(categoryScore100 / 10).toFixed(1)}/10)`
      : '';

  if (dim === 'positive safeguard' || /mitigation verified/i.test(String(ev?.state || ''))) {
    return `Protective privacy safeguard verified${scoreNote} — helps reduce exposure or strengthen user control.`;
  }
  if (severity === 'critical') {
    return `Critical privacy exposure${scoreNote} — this practice involves broad, sensitive, or high-impact data handling.`;
  }
  if (severity === 'high') {
    return `Elevated privacy risk${scoreNote} — users should review opt-out or consent controls for this practice.`;
  }
  if (severity === 'medium') {
    return `Moderate privacy impact${scoreNote} — standard data processing practice with notable scope or conditions.`;
  }
  return `Lower privacy concern${scoreNote} — bounded practice or user-favorable control identified in the policy.`;
}

export function buildClausesFromPolicy(p) {
  const catScores = p?.category_scores || {};
  const evidence = Array.isArray(p?.evidence_records) ? p.evidence_records : [];
  const refMappings = Array.isArray(p?.reference_mappings) ? p.reference_mappings : [];

  const refsByFactor = new Map();
  refMappings.forEach((rm) => {
    if (rm?.factor && Array.isArray(rm.references)) {
      refsByFactor.set(rm.factor, rm.references);
    }
  });

  if (evidence.length > 0) {
    return evidence.map((ev, i) => {
      const dim = String(ev.dimension || '').toLowerCase();
      const scoreKey = DIMENSION_TO_CATEGORY_SCORE_KEY[dim];
      const rawScore = scoreKey ? catScores[scoreKey] : undefined;
      const score100 =
        typeof rawScore === 'number' && Number.isFinite(rawScore)
          ? rawScore <= 10
            ? rawScore * 10
            : rawScore
          : null;

      const severity = classifyClauseSeverity(ev, catScores);
      const matchedRefs = refsByFactor.get(ev.factor) || [];
      const originalText = String(
        ev.evidenceQuote || ev.quote || ev.text || ev.excerpt || ev.clause_quote || ''
      ).trim();

      return {
        clauseId: ev.id || `cl-${i + 1}`,
        title: humanizeFactor(ev.factor) || `Clause ${i + 1}`,
        section: ev.section || ev.source_section || `Section ${i + 1}`,
        severity,
        category: DIMENSION_TO_FILTER_CATEGORY[dim] || ev.category || 'collection',
        originalText,
        aiInterpretation: buildClauseInterpretation(ev, matchedRefs, score100),
        impactDescription: buildImpactDescription(ev, severity, score100),
        legalReferences: matchedRefs.map((r) => ({
          document: r.document,
          section: r.section,
          topic: r.topic,
          kind: r.document_type === 'framework_standard' ? 'Framework' : 'Legal',
        })),
      };
    });
  }

  // Fallback only if no evidence_records exist
  const fallbackClauses = [];
  (p?.red_flags || []).forEach((rf, i) => {
    const sev = String(rf?.severity || 'high').toLowerCase();
    fallbackClauses.push({
      clauseId: `rf-cl-${i + 1}`,
      title: rf?.title || `Risk Concern #${i + 1}`,
      section: `Risk Finding #${i + 1}`,
      severity: ['critical', 'high', 'medium', 'low'].includes(sev) ? sev : 'high',
      category: 'collection',
      originalText: String(rf?.evidence || rf?.clause_quote || '').trim(),
      aiInterpretation: rf?.description || (typeof rf === 'string' ? rf : 'Flagged privacy concern.'),
      impactDescription: 'Identified as a privacy risk factor in the policy analysis.',
      legalReferences: [],
    });
  });

  (p?.positive_findings || []).forEach((pf, i) => {
    fallbackClauses.push({
      clauseId: `pf-cl-${i + 1}`,
      title: pf?.title || `Safeguard #${i + 1}`,
      section: `Positive Finding #${i + 1}`,
      severity: 'low',
      category: 'security',
      originalText: String(pf?.evidence || '').trim(),
      aiInterpretation: pf?.description || (typeof pf === 'string' ? pf : 'Privacy safeguard noted.'),
      impactDescription: 'Supports user privacy or data protection.',
      legalReferences: [],
    });
  });

  return fallbackClauses;
}

function computeStandardAlignment({
  key,
  kind,
  categoryKeys,
  docPattern,
  catScores,
  refMappings,
}) {
  const validScores = categoryKeys
    .map((k) => catScores?.[k])
    .filter((v) => typeof v === 'number' && Number.isFinite(v))
    .map((v) => (v <= 10 ? v * 10 : v));

  const matchedRefs = [];
  refMappings.forEach((rm) => {
    (rm?.references || []).forEach((r) => {
      if (docPattern.test(`${r.document || ''} ${r.document_type || ''}`)) {
        matchedRefs.push(`${r.document} ${r.section}`);
      }
    });
  });

  if (validScores.length === 0) {
    return {
      score: null,
      status: 'Not assessed',
      kind,
      gaps: 'Insufficient category risk data in this audit to assess alignment.',
    };
  }

  // category_scores are risk scores (lower = better privacy), so alignment = 100 - avgRisk
  const avgRisk = validScores.reduce((sum, n) => sum + n, 0) / validScores.length;
  const alignmentPct = Math.max(0, Math.min(100, Math.round(100 - avgRisk)));

  let status = 'Needs Review';
  if (alignmentPct >= 70) status = 'Aligned';
  else if (alignmentPct >= 40) status = 'Partial';

  const uniqueRefs = [...new Set(matchedRefs)].slice(0, 2);
  const refNote =
    uniqueRefs.length > 0
      ? `Mapped references: ${uniqueRefs.join(', ')}.`
      : 'Derived from evaluated policy category risk scores (not a formal legal certification).';

  return {
    score: alignmentPct,
    status,
    kind,
    gaps: refNote,
  };
}

export function buildComplianceSummary(p) {
  const catScores = p?.category_scores || {};
  const refMappings = Array.isArray(p?.reference_mappings) ? p.reference_mappings : [];

  return {
    dpdp: computeStandardAlignment({
      key: 'dpdp',
      kind: 'Legal Requirement',
      categoryKeys: ['userRights', 'consentTransparency', 'security', 'childrenPrivacy', 'retention'],
      docPattern: /dpdp|digital personal data/i,
      catScores,
      refMappings,
    }),
    gdpr: computeStandardAlignment({
      key: 'gdpr',
      kind: 'Legal Requirement',
      categoryKeys: ['userRights', 'security', 'internationalTransfer', 'dataSharing', 'profiling'],
      docPattern: /gdpr|general data protection/i,
      catScores,
      refMappings,
    }),
    nist: computeStandardAlignment({
      key: 'nist',
      kind: 'Framework Alignment',
      categoryKeys: ['dataCollection', 'security', 'retention', 'tracking', 'consentTransparency'],
      docPattern: /nist/i,
      catScores,
      refMappings,
    }),
  };
}
