// PrivyLens AI — Background Service Worker (Manifest V3)
importScripts('config.js');

// Set up default settings on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['settings'], (res) => {
    if (!res.settings) {
      chrome.storage.local.set({
        settings: {
          autoDetectPolicy: true,
          autoDetectCookies: true,
          notificationPosition: 'top-right',
          mutedDomains: [],
        },
      });
    }
  });

  console.log('PrivyLens AI Extension installed and active.');
});

// Message bus handling between content scripts, popup, and webapp
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'POLICY_DETECTED') {
    // Update extension badge on the active tab
    if (sender.tab?.id) {
      chrome.action.setBadgeText({ text: 'AI', tabId: sender.tab.id });
      chrome.action.setBadgeBackgroundColor({ color: '#10B981', tabId: sender.tab.id });
    }
    sendResponse({ status: 'acknowledged' });
  }

  if (message.type === 'COOKIE_BANNER_DETECTED') {
    if (sender.tab?.id) {
      chrome.action.setBadgeText({ text: '🍪', tabId: sender.tab.id });
      chrome.action.setBadgeBackgroundColor({ color: '#F59E0B', tabId: sender.tab.id });
    }
    sendResponse({ status: 'acknowledged' });
  }

  if (message.type === 'OPEN_WEBAPP') {
    const persona = message.persona || 'student';
    getPrivyLensConfig().then(({ WEBAPP_BASE_URL }) => {
      const targetUrl = message.policyId
        ? `${WEBAPP_BASE_URL}/policy/${message.policyId}/summary?persona=${encodeURIComponent(persona)}`
        : `${WEBAPP_BASE_URL}/analyze?url=${encodeURIComponent(message.url)}&persona=${encodeURIComponent(persona)}&autoAnalyze=true&open=true`;
      chrome.tabs.create({ url: targetUrl });
      sendResponse({ status: 'tab_opened', url: targetUrl });
    });
    return true;
  }

  if (message.type === 'CHECK_DOMAIN_STATUS') {
    const domain = (message.domain || '').replace(/^www\./i, '').toLowerCase();
    const url = message.url || '';

    const hostMatches = (candidateUrl, targetHost) => {
      if (!candidateUrl || !targetHost) return false;
      try {
        const h = new URL(candidateUrl).hostname.replace(/^www\./i, '').toLowerCase();
        return h === targetHost || h.endsWith(`.${targetHost}`) || targetHost.endsWith(`.${h}`);
      } catch {
        return false;
      }
    };

    const isMatchingPolicy = (p) => {
      if (!p || p.overall_score === undefined) return false;
      if (url && p.policy_url === url) return true;
      return hostMatches(p.policy_url, domain) || hostMatches(p.website_url, domain);
    };

    chrome.storage.local.get(['privylens_token'], async (res) => {
      try {
        const { API_BASE_URL } = await getPrivyLensConfig();
        const headers = { 'Content-Type': 'application/json' };
        if (res.privylens_token) {
          headers['Authorization'] = `Bearer ${res.privylens_token}`;
        }

        // 1. Direct lookup with full normalized domain and URL
        const lookupResp = await fetch(
          `${API_BASE_URL}/policies/lookup?domain=${encodeURIComponent(domain)}&url=${encodeURIComponent(url)}`,
          { headers }
        );
        if (lookupResp.ok) {
          const lBody = await lookupResp.json();
          if (isMatchingPolicy(lBody?.data?.policy)) {
            sendResponse({ audited: true, policy: lBody.data.policy });
            return;
          }
        }

        // 2. Policies list fallback (strictly match URL or hostname, never title substring)
        const resp = await fetch(`${API_BASE_URL}/policies`, { headers });
        if (resp.ok) {
          const body = await resp.json();
          const policies = body?.data?.policies || [];
          const matched = policies.find(isMatchingPolicy);
          if (matched) {
            sendResponse({ audited: true, policy: matched });
            return;
          }
        }
        sendResponse({ audited: false });
      } catch (err) {
        sendResponse({ audited: false, error: err.message });
      }
    });
    return true; // async sendResponse
  }

  if (message.type === 'ANALYZE_CONSENT_POLICY') {
    const policyUrl = message.policyUrl || '';
    const documentType = message.documentType === 'terms' ? 'terms' : 'privacy';
    const termsUrl = message.termsUrl || null;
    const persona = message.persona || 'student';

    if (!policyUrl || !/^https?:\/\//i.test(policyUrl)) {
      sendResponse({
        success: false,
        error: 'Privacy Policy not found. Open the policy link to analyze it.',
      });
      return false;
    }

    let policyDomain = '';
    try {
      policyDomain = new URL(policyUrl).hostname.replace(/^www\./i, '').toLowerCase();
    } catch {
      sendResponse({
        success: false,
        error: 'Privacy Policy not found. Open the policy link to analyze it.',
      });
      return false;
    }

    const hostMatches = (candidateUrl, targetHost) => {
      if (!candidateUrl || !targetHost) return false;
      try {
        const h = new URL(candidateUrl).hostname.replace(/^www\./i, '').toLowerCase();
        return h === targetHost || h.endsWith(`.${targetHost}`) || targetHost.endsWith(`.${h}`);
      } catch {
        return false;
      }
    };

    chrome.storage.local.get(['privylens_token'], async (res) => {
      try {
        const { API_BASE_URL } = await getPrivyLensConfig();
        const headers = { 'Content-Type': 'application/json' };
        if (res.privylens_token) {
          headers['Authorization'] = `Bearer ${res.privylens_token}`;
        }

        // 1. Check if this exact policy URL/domain is already analyzed to avoid redundant LLM calls
        const lookupResp = await fetch(
          `${API_BASE_URL}/policies/lookup?domain=${encodeURIComponent(policyDomain)}&url=${encodeURIComponent(policyUrl)}`,
          { headers }
        );
        if (lookupResp.ok) {
          const lBody = await lookupResp.json();
          const existing = lBody?.data?.policy;
          if (
            existing &&
            existing.overall_score !== undefined &&
            (existing.policy_url === policyUrl ||
              hostMatches(existing.policy_url, policyDomain) ||
              hostMatches(existing.website_url, policyDomain))
          ) {
            sendResponse({ success: true, policy: existing, alreadyAnalyzed: true });
            return;
          }
        }

        // 2. Run real backend analysis for the extracted privacy policy URL
        const analyzeResp = await fetch(`${API_BASE_URL}/policies/analyze`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ url: policyUrl, role: persona }),
        });

        const analyzeBody = await analyzeResp.json().catch(() => ({}));
        if (!analyzeResp.ok) {
          throw new Error(analyzeBody.message || `Analysis failed (${analyzeResp.status})`);
        }

        const raw = analyzeBody.data || analyzeBody;
        const defaultLabel = documentType === 'terms' ? `Terms & Conditions (${policyDomain})` : `Privacy Policy (${policyDomain})`;
        // Normalize /analyze response shape into the standard policy card shape
        const normalizedPolicy = raw.policy
          ? {
              ...raw,
              id: raw.policy.id,
              title: raw.policy.title || defaultLabel,
              document_type: documentType,
              terms_url: termsUrl,
              policy_url: raw.policy.policyUrl || policyUrl,
              website_url: raw.policy.websiteUrl || `https://${policyDomain}`,
              overall_score:
                raw.score?.display ??
                (raw.score?.value !== undefined ? (raw.score.value / 10).toFixed(1) : raw.overall_score),
              risk_level: raw.score?.riskLevel || raw.risk_level || 'Moderate',
              structured_summary: raw.structured_summary || raw.persona_explanations?.structured_summary,
            }
          : raw;

        sendResponse({ success: true, policy: normalizedPolicy, documentType, termsUrl, alreadyAnalyzed: false });
      } catch (err) {
        sendResponse({ success: false, error: err.message || 'Unable to analyze privacy policy.' });
      }
    });
    return true;
  }

  return true;
});
