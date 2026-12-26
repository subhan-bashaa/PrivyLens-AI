import { useState } from 'react';
import { Sparkles, ShieldCheck } from 'lucide-react';

const PERSONAS = [
  {
    id: 'student',
    label: 'Student',
    icon: '🎓',
    tagline: 'Focus on personal data collection, tracking, sharing, and student rights',
    color: 'emerald',
  },
  {
    id: 'parent',
    label: 'Parent',
    icon: '👨‍👩‍👧',
    tagline: 'Focus on children’s data, age provisions, and parental controls when disclosed',
    color: 'teal',
  },
  {
    id: 'employee',
    label: 'Employee',
    icon: '💼',
    tagline: 'Focus on workplace data processing and account visibility when disclosed',
    color: 'cyan',
  },
  {
    id: 'business',
    label: 'Business User',
    icon: '🏢',
    tagline: 'Focus on business data processing, vendor sharing, and security safeguards',
    color: 'blue',
  },
  {
    id: 'general',
    label: 'General Consumer',
    icon: '👤',
    tagline: 'Plain-language summary of disclosed collection, sharing, retention, and rights',
    color: 'indigo',
  },
];

const NOT_DISCLOSED = 'Not disclosed in the analyzed policy.';

function ensureSentence(text) {
  const s = String(text || '').trim();
  if (!s) return '';
  const capped = s.charAt(0).toUpperCase() + s.slice(1);
  return /[.!?]$/.test(capped) ? capped : `${capped}.`;
}

function pickDisclosedText(primary, listFallback) {
  if (typeof primary === 'string' && primary.trim() && !/unspecified|insufficient/i.test(primary)) {
    return primary.trim();
  }
  if (Array.isArray(listFallback) && listFallback.length > 0) {
    return listFallback.join(', ');
  }
  return NOT_DISCLOSED;
}

// Evidence-grounded persona insights: never invent campus, student loan, or ad practices absent from policy data
export function buildPersonaInsights(personaId, policy = {}) {
  const norm = (personaId || 'student').toLowerCase();
  const pe = policy.personaExplanations || policy.persona_explanations || {};
  const stored = pe[norm];

  const title = policy.name || policy.title || 'This service';
  const risk = (policy.riskLevel || 'Moderate').toLowerCase();
  const structured = policy.structuredSummary || {};

  const collected = pickDisclosedText(
    structured.data_collected || policy.dataCollection?.summary,
    policy.dataCollection?.collected_items
  );
  const purpose = pickDisclosedText(structured.purpose_of_data_use || policy.executiveSynthesis?.data_processing_purpose);
  const sharing = pickDisclosedText(
    structured.data_sharing || policy.dataSharing?.summary,
    policy.dataSharing?.sharing_recipients
  );
  const trackingMethods = policy.tracking?.methods || [];
  const tracking = pickDisclosedText(
    policy.tracking?.summary,
    trackingMethods
  );
  const retention = pickDisclosedText(
    structured.data_retention || policy.retention?.duration_statement || policy.retention?.summary,
    policy.retention?.policies
  );
  const rights = pickDisclosedText(
    structured.user_rights || policy.userRights?.summary,
    policy.userRights?.rights_list
  );

  const allCorpus = `${collected} ${sharing} ${tracking} ${retention} ${rights} ${purpose} ${policy.summary || ''} ${title}`;
  const UNSUPPORTED_STUDENT_RE = /\b(campus|study\s+habits?|student\s+loans?|data\s+brokers?|retained\s+indefinitely|indefinite\s+retention|college\s+communication|assignments)\b/i;

  function detectServiceContext(corpus) {
    const text = String(corpus || '').toLowerCase();
    if (/\b(music|audio|stream|playlist|podcast|listening)\b/.test(text)) {
      return { kind: 'streaming', label: 'a music and audio streaming service' };
    }
    if (/\b(messag|chat|voice\s+call|video\s+call|contacts)/i.test(text)) {
      return { kind: 'messaging', label: 'a messaging and communication service' };
    }
    if (/\b(email|mail|vpn|drive|calendar|encrypted)\b/.test(text)) {
      return { kind: 'productivity', label: 'a privacy-focused email and cloud service' };
    }
    if (/\b(database|cloud|developer|api|cluster|sdk)\b/.test(text)) {
      return { kind: 'cloud', label: 'a cloud and developer platform' };
    }
    if (/\b(photo|video|social|post|feed|reel|follower)\b/.test(text)) {
      return { kind: 'social', label: 'a social media and content-sharing platform' };
    }
    return { kind: 'general', label: 'this online service' };
  }

  const serviceCtx = detectServiceContext(allCorpus);
  const ROLE_PREFIX_RE = /^As (a|an) (student|parent|employee|business user|everyday user)\b/i;

  if (stored && stored.whatItMeansForYou && stored.personaQuestions) {
    const storedText = `${stored.whatItMeansForYou} ${JSON.stringify(stored.personaQuestions)}`;
    const hasUngroundedStudentClaims =
      norm === 'student' &&
      UNSUPPORTED_STUDENT_RE.test(storedText) &&
      !UNSUPPORTED_STUDENT_RE.test(allCorpus);
    const hasRoleOpening = ROLE_PREFIX_RE.test(stored.whatItMeansForYou.trim());

    if (!hasUngroundedStudentClaims && hasRoleOpening && stored.whatItMeansForYou.trim()) {
      const storedConcerns = Array.isArray(stored.personaQuestions.biggestConcerns)
        ? stored.personaQuestions.biggestConcerns.filter(
            (c) => c && !/no specific persona-related concern/i.test(String(c))
          )
        : [];
      return {
        summary: stored.whatItMeansForYou,
        whatItMeans: stored.whatItMeansForYou,
        notDisclosed: Array.isArray(stored.notDisclosed) ? stored.notDisclosed.join('; ') : '',
        verdict:
          stored.recommendationStatus ||
          (risk.includes('high')
            ? 'High Risk Action Required'
            : risk === 'low'
            ? 'Low Privacy Risk'
            : 'Proceed with Caution'),
        questions: {
          doesItTrackMe: stored.personaQuestions.doesItTrackMe || tracking,
          whatDoesItCollect: stored.personaQuestions.whatDoesItCollect || collected,
          whyDoesItCollect: stored.personaQuestions.whyDoesItCollect || purpose,
          whoReceivesIt: stored.personaQuestions.whoReceivesIt || sharing,
          howLongKept: stored.personaQuestions.howLongKept || retention,
          whatRightsDoIHave: stored.personaQuestions.whatRightsDoIHave || rights,
        },
        concerns: storedConcerns,
        hasEvidenceBackedConcerns: storedConcerns.length > 0,
        actionSteps:
          Array.isArray(stored.personaQuestions.whatShouldIDo) && stored.personaQuestions.whatShouldIDo.length > 0
            ? stored.personaQuestions.whatShouldIDo
            : policy.recommendations?.length > 0
            ? policy.recommendations
            : ['Review the disclosed privacy settings and user rights above before using this service.'],
      };
    }
  }

  // Grounded derivation from actual analyzed redFlags (with evidence/section when available)
  const redFlagConcerns = (policy.redFlags || [])
    .map((rf) => {
      if (typeof rf === 'string') return rf;
      const t = rf.title || rf.factor || 'Disclosed Concern';
      const d = rf.description || rf.text || '';
      const ev = rf.evidence || rf.clause_quote ? ` [Evidence: "${String(rf.evidence || rf.clause_quote).slice(0, 80)}..."]` : '';
      return `${d ? `${t}: ${d}` : t}${ev}`;
    })
    .filter(Boolean)
    .slice(0, 3);

  const hasChildSignals = /\b(child|children|minor|parent|parental|under\s*(13|16|18)|family)\b/i.test(allCorpus);
  const hasWorkplaceSignals = /\b(employer|workplace|organization|administrator|enterprise|corporate)\b/i.test(allCorpus);
  const hasBusinessSignals = /\b(business|vendor|processor|sub-?processor|enterprise|commercial|dpa|sla)\b/i.test(allCorpus);

  let personaConcerns = redFlagConcerns;
  if (norm === 'parent' && !hasChildSignals) {
    personaConcerns = redFlagConcerns.filter((c) => /\b(child|minor|parent|age|family)\b/i.test(c));
  } else if (norm === 'employee' && !hasWorkplaceSignals) {
    personaConcerns = redFlagConcerns.filter((c) => /\b(employer|workplace|organization|administrator|enterprise)\b/i.test(c));
  }

  const hasEvidenceBackedConcerns = personaConcerns.length > 0;

  const hasRealContent = (val) =>
    typeof val === 'string' &&
    val.trim().length > 0 &&
    val !== NOT_DISCLOSED &&
    !/^(not disclosed|unspecified|insufficient|none)/i.test(val.trim());

  const hasTrackingEvidence =
    (Array.isArray(policy.tracking?.methods) && policy.tracking.methods.length > 0) ||
    hasRealContent(policy.tracking?.summary);
  const hasRightsEvidence =
    (Array.isArray(policy.userRights?.rights_list) && policy.userRights.rights_list.length > 0) ||
    hasRealContent(structured.user_rights || policy.userRights?.summary);

  const disclosedItems = [];
  if (hasRealContent(collected)) disclosedItems.push('data collection');
  if (hasRealContent(sharing)) disclosedItems.push('data sharing');
  if (hasRealContent(retention)) disclosedItems.push('retention information');
  if (hasTrackingEvidence) disclosedItems.push('tracking practices');
  if (hasRightsEvidence) disclosedItems.push('user rights');

  const undisclosedItems = [];
  if (!hasTrackingEvidence) undisclosedItems.push('tracking / cookie specifics');
  if (!hasRealContent(retention) || /as needed|active account/i.test(retention)) {
    undisclosedItems.push('exact numeric retention timelines');
  }
  if (!hasRealContent(sharing)) {
    undisclosedItems.push('third-party sharing recipients');
  } else if (!/\b(advertis|broker|named|vendor|partner)\b/i.test(sharing)) {
    undisclosedItems.push('specific external third-party provider names');
  }
  if (!hasRightsEvidence) undisclosedItems.push('explicit user rights details');
  if (norm === 'parent' && !hasChildSignals) undisclosedItems.push("children's data, age thresholds, and parental controls");
  if (norm === 'employee' && !hasWorkplaceSignals) undisclosedItems.push('workplace monitoring and employer account access');
  if (norm === 'business' && !hasBusinessSignals) undisclosedItems.push('business-specific DPA, SLA, and enterprise contractual terms');

  const disclosedLine = disclosedItems.length > 0 ? disclosedItems.join(', ') : 'none clearly identified';
  const undisclosedLine = undisclosedItems.length > 0 ? undisclosedItems.join(', ') : 'none identified from the evaluated pillars';
  const notDisclosedSummary = `Explicitly disclosed: ${disclosedLine}. Not disclosed: ${undisclosedLine}.`;

  const hasNotableDisclosures =
    sharing !== NOT_DISCLOSED || tracking !== NOT_DISCLOSED || collected !== NOT_DISCLOSED;

  const baseVerdict = hasEvidenceBackedConcerns
    ? risk.includes('high')
      ? 'High Risk — Review Disclosed Concerns'
      : 'Proceed with Caution — Review Disclosed Concerns'
    : risk.includes('high')
    ? 'High Risk — Review Disclosed Practices'
    : hasNotableDisclosures
    ? 'Review Disclosed Data-Sharing & Collection Practices'
    : 'No Specific Persona-Related Concern Identified';

  const firstSentence = (text) => {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    // Avoid splitting on common abbreviations like "e.g.", "i.e.", "Inc.", "etc."
    const protectedText = clean
      .replace(/\be\.g\./gi, 'e_g_')
      .replace(/\bi\.e\./gi, 'i_e_')
      .replace(/\betc\./gi, 'etc_')
      .replace(/\bInc\./g, 'Inc_');
    const m = protectedText.match(/^[^.!?]+[.!?]/);
    const raw = m ? m[0].trim() : `${protectedText.replace(/[.!?]+$/, '')}.`;
    return raw
      .replace(/e_g_/g, 'e.g.')
      .replace(/i_e_/g, 'i.e.')
      .replace(/etc_/g, 'etc.')
      .replace(/Inc_/g, 'Inc.');
  };

  const collectedSentence = hasRealContent(collected)
    ? firstSentence(collected)
    : 'Account and service data collection details are not specified.';
  const sharingSentence = hasRealContent(sharing)
    ? firstSentence(sharing)
    : 'External third-party sharing recipients are not disclosed.';
  const retentionSentence = hasRealContent(retention)
    ? firstSentence(retention)
    : 'Specific data retention duration is not disclosed.';

  const isMessaging = serviceCtx.kind === 'messaging';
  const studentExample = isMessaging
    ? ' (for example, if you happen to use it for study-group chats)'
    : '';

  const conciseSummaries = {
    student: `As a student using ${title} (${serviceCtx.label}), your account is governed by standard consumer terms, while student- or education-specific protections are not disclosed in the analyzed policy. Disclosed facts: ${collectedSentence} ${sharingSentence} Potential implication: your personal account activity${studentExample} falls under these same collection and sharing terms. General privacy advice (outside the policy): review your profile visibility and account privacy settings.`,
    parent: hasChildSignals
      ? `As a parent evaluating ${title} (${serviceCtx.label}) for your family, note that the policy includes age or family-related references. Disclosed facts: ${collectedSentence} ${sharingSentence} Potential implication: any minor or shared family device using this service is subject to these disclosed account and sharing rules. General family advice (outside the policy): confirm minimum age eligibility, restrict contact-discovery settings, and review deletion controls.`
      : `As a parent evaluating ${title} (${serviceCtx.label}) for your family, the policy discloses: ${collectedSentence} ${sharingSentence} However, specific children's data rules, age thresholds, and parental consent controls are not disclosed in the analyzed policy. Potential implication: shared or minor-used devices fall under general account terms. General family advice (outside the policy): review visibility and account privacy settings before family use.`,
    employee: hasWorkplaceSignals
      ? `As an employee considering or using ${title} (${serviceCtx.label}), the policy references organizational or enterprise account provisions. Disclosed facts: ${retentionSentence} Potential implication: managed organizational accounts may follow administrator rules rather than personal consumer controls. General workplace advice (outside the policy): check your organization's approved-tools policy before mixing work and personal use.`
      : `As an employee considering or using ${title} (${serviceCtx.label}), employer-specific monitoring or workplace access is outside the scope of this consumer policy and is not disclosed in the analyzed policy. Disclosed facts: ${retentionSentence} ${sharingSentence} Potential implication: using a personal account for work-related tasks places activity under consumer retention and sharing terms. General workplace advice (outside the policy): keep personal and work accounts separate.`,
    business: hasBusinessSignals
      ? `As a business user evaluating ${title} (${serviceCtx.label}), the policy includes business or vendor-related references. Disclosed facts: ${sharingSentence} ${retentionSentence} Potential implication: if handling organizational or customer data, check whether the disclosed sharing scope and retention meet your needs. General contractual consideration (outside the policy): assess whether separate enterprise terms, a DPA, or SLA are relevant.`
      : `As a business user evaluating ${title} (${serviceCtx.label}), disclosed facts show: ${sharingSentence} ${retentionSentence} Enterprise-specific terms (such as DPAs or SLAs) are not disclosed in the analyzed policy. Potential implication: ordinary accounts operate under standard consumer terms; if handling regulated organizational or customer data, consider whether separate enterprise contractual safeguards are relevant.`,
    general: `As an everyday user of ${title} (${serviceCtx.label}), disclosed policy findings show: ${collectedSentence} ${sharingSentence} ${retentionSentence} Tracking and cookie specifics are not disclosed in the analyzed policy. Potential implication: your everyday account activity is governed by these sharing and retention rules. General security advice (outside the policy): review your privacy settings and enable two-step verification.`,
  };

  const conciseParagraph = conciseSummaries[norm] || conciseSummaries.general;

  return {
    summary: conciseParagraph,
    whatItMeans: conciseParagraph,
    verdict: baseVerdict,
    hasEvidenceBackedConcerns,
    concerns: personaConcerns,
  };
}

const PersonaPerspectiveCard = ({ policy, currentPersona = 'student', onPersonaChange }) => {
  const [selectedPersona, setSelectedPersona] = useState(currentPersona);

  const activePersonaObj = PERSONAS.find((p) => p.id === selectedPersona) || PERSONAS[0];
  const insights = buildPersonaInsights(selectedPersona, policy);

  const handleSelect = (id) => {
    setSelectedPersona(id);
    if (onPersonaChange) onPersonaChange(id);
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
      {/* 1. Header with Persona Selector */}
      <div className="space-y-3 pb-4 border-b border-border/80">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center text-lg">
              <span>{activePersonaObj.icon}</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-extrabold text-text-primary tracking-tight">
                  User Perspective Audit
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary/15 text-primary border border-primary/25 uppercase">
                  Tailored View
                </span>
              </div>
              <p className="text-xs text-text-secondary">
                {activePersonaObj.tagline}
              </p>
            </div>
          </div>

          <div className="text-xs font-semibold text-text-tertiary">
            Switch Perspective:
          </div>
        </div>

        {/* Persona Switcher Chips */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {PERSONAS.map((p) => {
            const isActive = selectedPersona === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelect(p.id)}
                className={`
                  inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border
                  ${
                    isActive
                      ? 'bg-primary text-white border-primary shadow-sm shadow-primary/20 scale-[1.02]'
                      : 'bg-page-bg text-text-secondary border-border hover:border-primary/40 hover:text-text-primary'
                  }
                `}
              >
                <span>{p.icon}</span>
                <span>{p.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Compact Personalized Summary Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-primary/5 via-page-bg to-primary/10 border border-primary/20 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-primary uppercase tracking-wider">
            <Sparkles className="w-4 h-4" />
            <span>What This Means for You as a {activePersonaObj.label}</span>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-card border border-border text-text-primary shadow-xs shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-primary" />
            <span>Verdict:</span>
            <span className="text-primary">{insights.verdict}</span>
          </span>
        </div>

        <p className="text-sm text-text-primary leading-relaxed font-medium">
          {(insights.summary && insights.summary.trim()) ||
            (insights.whatItMeans && insights.whatItMeans.trim()) ||
            'Summary unavailable.'}
        </p>
      </div>
    </div>
  );
};

export default PersonaPerspectiveCard;
