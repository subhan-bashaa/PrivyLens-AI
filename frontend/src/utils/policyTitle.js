const GENERIC_TITLES_RE = /^(privacy\s*(policy|notice|statement)?|audited\s*(web\s*)?privacy\s*policy|website\s*privacy\s*policy|custom\s*policy\s*text|terms\s*(and|&)\s*conditions)$/i;
const IGNORED_SUBDOMAINS = new Set([
  'www', 'legal', 'privacy', 'policies', 'policy', 'terms', 'tos',
  'support', 'help', 'docs', 'accounts', 'account', 'app', 'm', 'privacycenter',
]);

export function formatPolicyDisplayTitle(rawTitle, url = '', summary = '') {
  const cleanTitle = String(rawTitle || '').trim();
  if (cleanTitle && !GENERIC_TITLES_RE.test(cleanTitle)) {
    return cleanTitle;
  }

  if (url && /^https?:\/\//i.test(url)) {
    try {
      const host = new URL(url).hostname.toLowerCase();
      const parts = host.split('.').filter(Boolean);
      const tldPattern = /^(com|org|net|edu|gov|io|ai|me|co|uk|in|au|de|fr|ca|us|eu|app|dev|xyz)$/i;
      const meaningful = parts.filter((p, idx) => {
        if (IGNORED_SUBDOMAINS.has(p)) return false;
        if (idx === parts.length - 1) return false;
        if (idx === parts.length - 2 && tldPattern.test(p) && parts.length >= 3) return false;
        return true;
      });
      const brand = meaningful[meaningful.length - 1] || parts[0];
      if (brand) {
        const escaped = brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const summaryMatch = summary ? String(summary).match(new RegExp(`\\b(${escaped})\\b`, 'i')) : null;
        const formatted = summaryMatch?.[1] || brand
          .split(/[-_]+/)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
        return `${formatted} Privacy Policy`;
      }
    } catch {
      // fall through
    }
  }

  return 'Website Privacy Policy';
}
