// Deterministic Document Classification Gate before Privacy Policy LLM Analysis
// Classifies actual extracted content into:
// - PRIVACY_POLICY
// - TERMS_AND_CONDITIONS
// - GENERAL_DOCUMENT
// - UNKNOWN

const PRIVACY_SIGNALS = [
  /\bprivacy\s*(policy|notice|statement)\b/i,
  /\bpersonal\s*(data|information)\b/i,
  /\binformation\s+we\s+collect\b|\b(collect|receive)\s+(some\s+)?information\b/i,
  /\bhow\s+we\s+use\s+(your\s+)?(the\s+)?(personal\s+)?(data|information)\b|\bdata\s+usage\b/i,
  /\b(share|disclose|sharing)\s+(your\s+)?(personal\s+)?(data|information)\b|\binformation\s+(you\s+and\s+)?we\s+share\b|\bdata\s+sharing\b/i,
  /\bthird[-\s]?part(y|ies)\b/i,
  /\bcookies?\s*(and\s+(similar\s+)?(technologies|tracking))?\b/i,
  /\bdata\s+retention\b|\bretain\s+(your\s+)?(personal\s+)?(data|information)\b|\bmanage\s+(and\s+delete\s+)?your\s+information\b/i,
  /\b(your\s+)?(privacy|user)\s+rights\b|\bright\s+to\s+(erasure|deletion|access|rectification|opt[-\s]?out)\b/i,
  /\b(gdpr|ccpa|cpra|dpdp\s*act|data\s+protection\s+officer|data\s+fiduciary|data\s+controller)\b/i,
  /\bchildren('s)?\s+privacy\b|\bunder\s+(13|16|18)\b/i,
  /\binternational\s+(data\s+)?transfers?\b|\bcross[-\s]?border\b/i,
  /\bwithdraw\s+consent\b|\bopt[-\s]?out\b/i,
];

const PRIVACY_PILLARS = [
  /\b(collect|collection|gather|receive)\b.*\b(personal\s+data|personal\s+information|information|email|address|device|phone)\b/i,
  /\b(share|sharing|disclose|third[-\s]?part)\b/i,
  /\b(cookie|tracking|telemetry|analytics|pixel)\b/i,
  /\b(retain|retention|delete|deletion|erasure|manage\s+and\s+delete)\b/i,
  /\b(rights|consent|opt[-\s]?out|gdpr|ccpa|dpdp)\b/i,
];

const TERMS_SIGNALS = [
  /\bterms\s*(of\s*(service|use)|and\s*conditions)\b/i,
  /\buser\s+agreement\b/i,
  /\bacceptable\s+use\b/i,
  /\bintellectual\s+property\b|\bcopyright\b|\btrademark\b/i,
  /\blimitation\s+of\s+liability\b/i,
  /\bindemnif(y|ication)\b/i,
  /\bgoverning\s+law\b|\bjurisdiction\b/i,
  /\barbitration\b|\bdispute\s+resolution\b/i,
  /\bdisclaimer\s+of\s+warranties\b|\bas\s+is\b/i,
  /\btermination\s+of\s+(your\s+)?account\b/i,
];

const GENERAL_DOC_SIGNALS = [
  /\binterview\s+(preparation|questions?|guide)\b/i,
  /\bobject[-\s]?oriented\s+programming\b|\bpolymorphism\b|\binheritance\b|\bencapsulation\b|\babstraction\b/i,
  /\b(constructor|destructor|virtual\s+function|method\s+overloading|method\s+overriding|interface\s+vs\s+abstract)\b/i,
  /\b(time\s+complexity|space\s+complexity|big[-\s]?o|binary\s+tree|linked\s+list|hash\s+map)\b/i,
  /\b(tutorial|lecture\s+notes|study\s+guide|syllabus|chapter\s+\d+|assignment|homework|exam\s+prep)\b/i,
  /\b(curriculum\s+vitae|resume|work\s+experience|technical\s+skills|certifications|bachelor\s+of|master\s+of)\b/i,
  /\b(abstract|literature\s+review|methodology|experimental\s+results|conclusion|bibliography)\b/i,
  /\b(public\s+static\s+void\s+main|console\.log|def\s+\w+\(|#include\s*<|import\s+java\.)\b/i,
];

export const documentClassificationService = {
  classify(rawText) {
    const text = String(rawText || '').replace(/\s+/g, ' ').trim();
    const words = text ? text.split(/\s+/).filter(Boolean) : [];
    const alphaChars = (text.match(/[a-zA-Z]/g) || []).length;

    // 1. Insufficient or unreadable content check
    if (text.length < 200 || words.length < 35 || alphaChars < 120) {
      return {
        documentType: 'UNKNOWN',
        label: 'Unknown / Insufficient Content',
        supported: false,
        privacyAnalysisApplicable: false,
        hasPrivacyProvisions: false,
        analysisScope: 'Not Applicable',
        message:
          'This document contains insufficient or unreadable text to verify whether it is a Privacy Policy. Please upload a readable Privacy Policy document.',
        signals: { privacyHits: 0, privacyPillars: 0, termsHits: 0, generalHits: 0 },
      };
    }

    const sample = text.slice(0, 30000);
    const privacyHits = PRIVACY_SIGNALS.filter((re) => re.test(sample)).length;
    const privacyPillars = PRIVACY_PILLARS.filter((re) => re.test(sample)).length;
    const termsHits = TERMS_SIGNALS.filter((re) => re.test(sample)).length;
    const generalHits = GENERAL_DOC_SIGNALS.filter((re) => re.test(sample)).length;

    const opening = text.slice(0, 300);
    const opensAsTerms = /\b(terms\s*(of\s*(service|use)|and\s*conditions)|user\s+agreement)\b/i.test(opening) &&
      !/\bprivacy\s*(policy|notice|statement)\b/i.test(opening);

    // 2. Terms & Conditions / Terms of Service check (when dominant or explicitly titled as Terms)
    if (termsHits >= 3 && termsHits > generalHits && (opensAsTerms || termsHits > privacyHits)) {
      const hasPrivacyProvisions = privacyHits >= 3 && privacyPillars >= 2;
      return {
        documentType: 'TERMS_AND_CONDITIONS',
        label: 'Terms & Conditions / Terms of Service',
        supported: hasPrivacyProvisions,
        privacyAnalysisApplicable: hasPrivacyProvisions,
        hasPrivacyProvisions,
        analysisScope: hasPrivacyProvisions
          ? 'Terms & Conditions (Scoped Privacy Assessment)'
          : 'Not Applicable (Terms & Conditions without substantive privacy provisions)',
        message: hasPrivacyProvisions
          ? 'Document identified as Terms & Conditions with embedded privacy provisions. Running scoped privacy assessment.'
          : 'This document is a Terms & Conditions / Terms of Service agreement without sufficient privacy policy provisions for privacy risk scoring. Please upload the service’s Privacy Policy.',
        signals: { privacyHits, privacyPillars, termsHits, generalHits },
      };
    }

    // 3. Genuine Privacy Policy check
    const isPrivacyPolicy =
      ((privacyHits >= 3 && privacyPillars >= 2) || (privacyHits >= 2 && privacyPillars >= 3)) &&
      (generalHits === 0 || privacyHits >= generalHits * 2);

    if (isPrivacyPolicy) {
      return {
        documentType: 'PRIVACY_POLICY',
        label: 'Privacy Policy',
        supported: true,
        privacyAnalysisApplicable: true,
        hasPrivacyProvisions: true,
        analysisScope: 'Full Privacy Policy Assessment',
        message: 'Verified Privacy Policy document.',
        signals: { privacyHits, privacyPillars, termsHits, generalHits },
      };
    }

    // 4. General / Educational / Technical / Resume document
    return {
      documentType: 'GENERAL_DOCUMENT',
      label: 'General / Educational Document',
      supported: false,
      privacyAnalysisApplicable: false,
      hasPrivacyProvisions: false,
      analysisScope: 'Not Applicable',
      message:
        'This document does not appear to be a Privacy Policy or Terms of Service document. Please upload a valid privacy policy to perform privacy risk analysis.',
      signals: { privacyHits, privacyPillars, termsHits, generalHits },
    };
  },
};

export default documentClassificationService;
