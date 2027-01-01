// PrivyLens AI — Content Script (Automated Page & Cookie Detection)

(function () {
  // Avoid duplicate injection
  if (window.__privylens_injected) return;
  window.__privylens_injected = true;

  const currentUrl = window.location.href;
  const currentHost = window.location.hostname;

  // Skip PrivyLens web app and local dev/browser pages
  if (
    currentHost === 'localhost' ||
    currentHost === '127.0.0.1' ||
    currentUrl.startsWith('chrome://') ||
    currentUrl.startsWith('chrome-extension://') ||
    currentUrl.startsWith('about:')
  ) {
    return;
  }

  // 1. PRIVACY POLICY SIGNALS (Path/Subdomain + Content verification to avoid false positives)
  const PRIVACY_PATH_PATTERNS = [
    /\/(privacy[-_]?policy|privacy[-_]?notice|legal\/privacy|data[-_]?protection|cookie[-_]?policy|privacy)\/?$/i,
    /\/legal\/.*privacy/i,
    /\/policies\/privacy/i,
  ];

  const PRIVACY_TITLE_PATTERNS = [
    /^privacy\s+(policy|notice|statement)/i,
    /data\s+protection\s+policy/i,
    /^cookie\s+policy/i,
  ];

  const PRIVACY_BODY_KEYWORDS = ['personal data', 'personal information', 'privacy policy', 'cookies', 'third-party', 'third party', 'data collection'];

  // Listen for extraction requests from popup.js
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'EXTRACT_POLICY_CONTENT') {
      try {
        const container =
          document.querySelector('main, article, [role="main"], .privacy-policy, .legal-content, #privacy-policy') ||
          document.body;
        const clone = container.cloneNode(true);
        clone.querySelectorAll('script, style, noscript, nav, footer, header, aside, svg, iframe').forEach((el) => el.remove());
        const text = (clone.innerText || '').replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
        sendResponse({ success: true, text: text.slice(0, 50000), title: document.title, url: currentUrl });
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
      return true;
    }
  });

  // 2. COOKIE BANNER SELECTORS
  const COOKIE_BANNER_SELECTORS = [
    '#onetrust-banner-sdk',
    '#cookie-law-info-bar',
    '#CybotCookiebotDialog',
    'div[aria-label*="cookie" i]',
    'div[id*="cookie-consent" i]',
    'div[id*="cookie-banner" i]',
    'div[class*="cookie-banner" i]',
    'div[class*="cookie-notice" i]',
    'div[class*="consent-banner" i]',
  ];

  // Check if current domain is muted
  chrome.storage.local.get(['settings'], (res) => {
    const settings = res.settings || { autoDetectPolicy: true, autoDetectCookies: true, mutedDomains: [] };
    if (settings.mutedDomains && settings.mutedDomains.includes(currentHost)) {
      return;
    }

    // Initialize Signup / Registration Consent Checkbox Watcher
    initConsentCheckboxWatcher(settings);

    // Detect Privacy Policy page
    if (settings.autoDetectPolicy && isPrivacyPolicyPage()) {
      notifyBackground('POLICY_DETECTED');
      setTimeout(() => renderDetectionPopup('policy'), 1200);
      return;
    }

    // Detect Cookie Banner
    if (settings.autoDetectCookies) {
      setTimeout(() => {
        if (detectCookieBanner()) {
          notifyBackground('COOKIE_BANNER_DETECTED');
          renderDetectionPopup('cookie');
        }
      }, 2500);
    }
  });

  // =========================================================================
  // 1B. SIGNUP / REGISTRATION CONSENT CHECKBOX DETECTION
  // =========================================================================
  const UNRELATED_CHECKBOX_RE = /\b(remember\s*me|keep\s*me\s*signed\s*in|stay\s*logged\s*in|marketing|newsletter|promotional|special\s*offers|product\s*updates|email\s*updates|cookie\s*preferences|essential\s*cookies|analytics\s*cookies)\b/i;
  const CONSENT_KEYWORDS_RE = /\b(privacy\s*(policy|notice|statement)|terms\s*(and|&)\s*conditions|terms\s*of\s*(service|use)|user\s*agreement|personal\s*data|data\s*processing)\b/i;
  const CONSENT_ACTION_RE = /\b(agree|accept|consent|acknowledge|read|confirm|by\s+signing\s+up|by\s+creating|by\s+registering)\b/i;
  const SIGNUP_CONTEXT_RE = /\b(sign\s*up|register|create\s*(an?\s*)?account|join|onboarding|get\s*started)\b/i;

  const triggeredCheckboxes = new WeakSet();
  const triggeredForms = new WeakSet();
  let activeConsentAnalysisUrl = null;
  let formScanTimer = null;

  function getCheckboxLabelContainer(checkbox) {
    if (checkbox.id) {
      const explicitLabel = document.querySelector(`label[for="${CSS.escape(checkbox.id)}"]`);
      if (explicitLabel) return explicitLabel;
    }
    const parentLabel = checkbox.closest('label');
    if (parentLabel) return parentLabel;

    let node = checkbox.parentElement;
    for (let depth = 0; depth < 3 && node && node !== document.body; depth += 1) {
      const txt = (node.innerText || '').trim();
      if (txt.length > 0 && txt.length <= 400) {
        return node;
      }
      node = node.parentElement;
    }
    return checkbox.parentElement;
  }

  function isSignupOrRegistrationForm(checkbox) {
    const form = checkbox.closest('form');
    if (form) {
      if (form.querySelector('input[type="password"]')) return true;
      const formText = `${form.getAttribute('id') || ''} ${form.getAttribute('name') || ''} ${form.getAttribute('action') || ''} ${(form.innerText || '').slice(0, 500)}`;
      if (SIGNUP_CONTEXT_RE.test(formText)) return true;
    }
    if (/\/(signup|sign-up|register|registration|create-account|join|onboarding)/i.test(window.location.pathname)) {
      return true;
    }
    if (document.querySelector('input[type="password"]')) return true;
    return false;
  }

  function isConsentCheckbox(checkbox) {
    if (!checkbox || checkbox.type !== 'checkbox') return false;
    const container = getCheckboxLabelContainer(checkbox);
    const labelText = (
      (container?.innerText || '') +
      ' ' +
      (checkbox.getAttribute('aria-label') || '') +
      ' ' +
      (checkbox.name || '')
    )
      .replace(/\s+/g, ' ')
      .trim();

    if (!labelText) return false;
    const hasPrivacyOrTerms = CONSENT_KEYWORDS_RE.test(labelText);
    if (!hasPrivacyOrTerms) return false;

    // Exclude unrelated checkboxes (Remember Me, newsletter, marketing, cookies)
    if (UNRELATED_CHECKBOX_RE.test(labelText) && !/privacy\s*(policy|notice)/i.test(labelText)) {
      return false;
    }

    const hasAction = CONSENT_ACTION_RE.test(labelText);
    const inSignup = isSignupOrRegistrationForm(checkbox);
    return hasAction || inSignup;
  }

  function isUsableHttpLink(href) {
    if (!href) return false;
    const trimmed = href.trim();
    if (!trimmed || trimmed.startsWith('#') || /^javascript:/i.test(trimmed) || /^mailto:/i.test(trimmed)) {
      return false;
    }
    try {
      const resolved = new URL(trimmed, currentUrl);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return false;
      // Reject generic homepage links (path '/' with no hash/query)
      if (resolved.pathname === '/' && !resolved.search && !resolved.hash) return false;
      return true;
    } catch {
      return false;
    }
  }

  function extractFormPolicyLinks(scopeRoot, checkbox = null) {
    const searchScopes = checkbox
      ? [getCheckboxLabelContainer(checkbox), checkbox.closest('form'), document.body].filter(Boolean)
      : [scopeRoot, scopeRoot?.parentElement].filter(Boolean);

    let privacyUrl = null;
    let termsUrl = null;

    for (let scopeIdx = 0; scopeIdx < searchScopes.length; scopeIdx += 1) {
      const scope = searchScopes[scopeIdx];
      const links = Array.from(scope.querySelectorAll('a[href]'));

      for (const a of links) {
        const rawHref = a.getAttribute('href');
        if (!isUsableHttpLink(rawHref)) continue;
        const resolvedUrl = new URL(rawHref, currentUrl).href;
        const text = (a.innerText || a.getAttribute('aria-label') || '').toLowerCase();
        const hrefLower = resolvedUrl.toLowerCase();

        if (
          !privacyUrl &&
          (/privacy|data[-_]?protection/i.test(text) || /privacy[-_]?policy|privacy[-_]?notice|\/privacy\b/i.test(hrefLower))
        ) {
          privacyUrl = resolvedUrl;
        } else if (
          !termsUrl &&
          (/terms|tos|conditions|user\s*agreement/i.test(text) || /terms|tos|conditions|user[-_]?agreement/i.test(hrefLower))
        ) {
          termsUrl = resolvedUrl;
        }

        if (privacyUrl && termsUrl) break;
      }

      // Stop expanding scope once at least one eligible policy/terms link is found in the local scope
      if (privacyUrl || termsUrl) break;
    }

    const primaryUrl = privacyUrl || termsUrl || null;
    const documentType = privacyUrl ? 'privacy' : termsUrl ? 'terms' : null;
    return {
      eligible: Boolean(primaryUrl),
      found: Boolean(primaryUrl),
      policyUrl: primaryUrl,
      primaryUrl,
      documentType,
      privacyUrl,
      termsUrl,
    };
  }

  function triggerPolicyAnalysis({ policyUrl, documentType = 'privacy', termsUrl = null }) {
    if (!policyUrl) {
      renderConsentPopupState({
        status: 'not_found',
        documentType,
        message: 'Privacy Policy not found. Open the policy link to analyze it.',
      });
      return;
    }

    if (activeConsentAnalysisUrl === policyUrl && document.getElementById('privylens-detection-host')) {
      return;
    }
    activeConsentAnalysisUrl = policyUrl;

    renderConsentPopupState({
      status: 'loading',
      policyUrl,
      documentType,
      termsUrl,
    });

    chrome.storage.local.get(['selectedPersona'], (pRes) => {
      const persona = pRes?.selectedPersona || 'student';
      chrome.runtime.sendMessage(
        {
          type: 'ANALYZE_CONSENT_POLICY',
          policyUrl,
          documentType,
          termsUrl,
          persona,
        },
        (response) => {
          activeConsentAnalysisUrl = null;
          if (chrome.runtime.lastError || !response?.success || !response?.policy) {
            renderConsentPopupState({
              status: 'error',
              policyUrl,
              documentType,
              termsUrl,
              message:
                response?.error ||
                chrome.runtime.lastError?.message ||
                'Privacy Policy not found. Open the policy link to analyze it.',
            });
            return;
          }
          const existingHost = document.getElementById('privylens-detection-host');
          if (existingHost) existingHost.remove();
          buildPopupUI('consent', {
            audited: true,
            policy: response.policy,
            targetPolicyUrl: policyUrl,
            documentType: response.documentType || documentType,
            termsUrl: response.termsUrl || termsUrl,
          });
        }
      );
    });
  }

  function handleConsentCheckboxChange(event) {
    const target = event.target;
    if (!event.isTrusted) return;
    if (!(target instanceof HTMLInputElement) || target.type !== 'checkbox') return;
    // Only trigger when checked, never when unchecked
    if (!target.checked) return;
    if (triggeredCheckboxes.has(target)) return;
    if (!isConsentCheckbox(target)) return;

    triggeredCheckboxes.add(target);

    chrome.storage.local.get(['settings'], (res) => {
      const latestSettings = res.settings || { mutedDomains: [] };
      if (latestSettings.mutedDomains && latestSettings.mutedDomains.includes(currentHost)) {
        return;
      }

      const links = extractFormPolicyLinks(null, target);
      if (!links.eligible || !links.primaryUrl) {
        renderConsentPopupState({
          status: 'not_found',
          message: 'Privacy Policy not found. Open the policy link to analyze it.',
        });
        return;
      }

      const form = target.closest('form');
      if (form) triggeredForms.add(form);

      triggerPolicyAnalysis({
        policyUrl: links.primaryUrl,
        documentType: links.documentType,
        termsUrl: links.termsUrl,
      });
    });
  }

  function isGenuineSignupForm(form) {
    if (!form || isPrivacyPolicyPage()) return false;
    const inputs = form.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"])');
    if (inputs.length < 2) return false;
    const hasPassword = Boolean(form.querySelector('input[type="password"]'));
    const formSignals = `${form.getAttribute('id') || ''} ${form.getAttribute('name') || ''} ${form.getAttribute('action') || ''} ${(form.innerText || '').slice(0, 600)}`;
    const hasSignupText = SIGNUP_CONTEXT_RE.test(formSignals) || SIGNUP_CONTEXT_RE.test(window.location.pathname || '');
    return hasPassword && hasSignupText;
  }

  function scanSignupFormsWithoutConsentCheckbox() {
    if (isPrivacyPolicyPage()) return;
    const forms = Array.from(document.querySelectorAll('form'));
    for (const form of forms) {
      if (triggeredForms.has(form)) continue;
      if (!isGenuineSignupForm(form)) continue;

      const checkboxes = Array.from(form.querySelectorAll('input[type="checkbox"]'));
      const hasConsentBox = checkboxes.some((cb) => isConsentCheckbox(cb));
      // If a relevant consent checkbox exists, wait for the user to manually check it
      if (hasConsentBox) continue;

      const links = extractFormPolicyLinks(form, null);
      if (!links.eligible || !links.primaryUrl) continue;

      triggeredForms.add(form);
      chrome.storage.local.get(['settings'], (res) => {
        const latestSettings = res.settings || { mutedDomains: [] };
        if (latestSettings.mutedDomains && latestSettings.mutedDomains.includes(currentHost)) {
          return;
        }
        triggerPolicyAnalysis({
          policyUrl: links.primaryUrl,
          documentType: links.documentType,
          termsUrl: links.termsUrl,
        });
      });
      break;
    }
  }

  function initConsentCheckboxWatcher() {
    if (window.__privylens_consent_watcher) return;
    window.__privylens_consent_watcher = true;
    document.addEventListener('change', handleConsentCheckboxChange, true);

    setTimeout(scanSignupFormsWithoutConsentCheckbox, 1000);

    if (document.body && typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(() => {
        if (formScanTimer) clearTimeout(formScanTimer);
        formScanTimer = setTimeout(scanSignupFormsWithoutConsentCheckbox, 600);
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  function renderConsentPopupState({ status, policyUrl = null, documentType = 'privacy', termsUrl = null, message = '' }) {
    const existing = document.getElementById('privylens-detection-host');
    if (existing) existing.remove();

    if (status === 'loading') {
      buildPopupUI('consent_loading', { loading: true, targetPolicyUrl: policyUrl, documentType, termsUrl });
    } else {
      buildPopupUI('consent_error', {
        error: true,
        errorMessage: message || 'Privacy Policy not found. Open the policy link to analyze it.',
        targetPolicyUrl: policyUrl,
        documentType,
        termsUrl,
      });
    }
  }

  function isPrivacyPolicyPage() {
    const pathname = window.location.pathname || '';
    const matchesPath =
      PRIVACY_PATH_PATTERNS.some((pattern) => pattern.test(pathname)) ||
      /^privacy\./i.test(currentHost);

    const pageTitle = (document.title || '').trim();
    const matchesTitle = PRIVACY_TITLE_PATTERNS.some((pattern) => pattern.test(pageTitle));

    const h1 = document.querySelector('h1');
    const matchesH1 = Boolean(h1 && PRIVACY_TITLE_PATTERNS.some((pattern) => pattern.test((h1.innerText || '').trim())));

    if (!matchesPath && !matchesTitle && !matchesH1) {
      return false;
    }

    // Verify page has substantive privacy-related text so normal/short pages don't false-trigger
    const bodyText = (document.body?.innerText || '').toLowerCase();
    if (bodyText.length < 400) return false;
    const keywordHits = PRIVACY_BODY_KEYWORDS.filter((kw) => bodyText.includes(kw)).length;
    return keywordHits >= 2;
  }

  let detectedBannerSnippet = '';

  function detectCookieBanner() {
    for (const selector of COOKIE_BANNER_SELECTORS) {
      const el = document.querySelector(selector);
      if (el && el.offsetHeight > 20 && window.getComputedStyle(el).display !== 'none') {
        const text = (el.innerText || '').toLowerCase();
        detectedBannerSnippet = text;
        return true;
      }
    }
    return false;
  }

  function notifyBackground(type) {
    try {
      chrome.runtime.sendMessage({ type, url: currentUrl, title: document.title });
    } catch (e) {
      // Background context invalidated
    }
  }

  // 3. SHADOW DOM INJECTION
  function renderDetectionPopup(detectionType) {
    if (document.getElementById('privylens-detection-host')) return;

    // Check if domain is already audited in PrivyLens database
    chrome.runtime.sendMessage(
      { type: 'CHECK_DOMAIN_STATUS', domain: currentHost, url: currentUrl },
      (response) => {
        buildPopupUI(detectionType, response);
      }
    );
  }

  function buildPopupUI(detectionType, auditResponse) {
    if (document.getElementById('privylens-detection-host')) return;

    const host = document.createElement('div');
    host.id = 'privylens-detection-host';
    document.body.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });

    // Styles for Shadow DOM
    const style = document.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
      
      .privylens-card {
        width: 330px;
        background: rgba(15, 23, 42, 0.96);
        backdrop-filter: blur(16px);
        border: 1px solid rgba(16, 185, 129, 0.4);
        border-radius: 20px;
        padding: 20px;
        color: #F8FAFC;
        box-shadow: 0 20px 40px -10px rgba(0, 0, 0, 0.6), 0 0 20px rgba(16, 185, 129, 0.2);
        animation: slideIn 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      }

      @keyframes slideIn {
        from { opacity: 0; transform: translateX(40px) scale(0.96); }
        to { opacity: 1; transform: translateX(0) scale(1); }
      }

      @keyframes fadeOut {
        from { opacity: 1; transform: scale(1); }
        to { opacity: 0; transform: scale(0.92); }
      }

      .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 12px;
      }

      .brand {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 800;
        color: #10B981;
        letter-spacing: -0.2px;
      }

      .pulse-dot {
        width: 8px;
        height: 8px;
        background-color: #10B981;
        border-radius: 50%;
        box-shadow: 0 0 8px #10B981;
      }

      .close-btn {
        background: transparent;
        border: none;
        color: #94A3B8;
        font-size: 18px;
        cursor: pointer;
        padding: 4px;
        line-height: 1;
        border-radius: 6px;
      }
      .close-btn:hover { color: #FFFFFF; background: rgba(255,255,255,0.1); }

      .title {
        font-size: 15px;
        font-weight: 700;
        color: #FFFFFF;
        margin-bottom: 4px;
        line-height: 1.3;
      }

      .domain-tag {
        font-size: 11px;
        color: #10B981;
        font-weight: 600;
        margin-bottom: 8px;
      }

      .desc {
        font-size: 12px;
        color: #94A3B8;
        line-height: 1.5;
        margin-bottom: 12px;
      }

      .status-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        background: rgba(16, 185, 129, 0.15);
        color: #10B981;
        border: 1px solid rgba(16, 185, 129, 0.3);
        border-radius: 8px;
        padding: 4px 10px;
        font-size: 11px;
        font-weight: 700;
        margin-bottom: 12px;
      }

      .status-pill.audited {
        background: rgba(59, 130, 246, 0.15);
        color: #60A5FA;
        border-color: rgba(59, 130, 246, 0.3);
      }

      .bullet-list {
        list-style: none;
        font-size: 11px;
        color: #CBD5E1;
        margin-bottom: 14px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }

      .bullet-list li {
        display: flex;
        align-items: flex-start;
        gap: 6px;
        line-height: 1.4;
      }

      .bullet-dot {
        width: 5px;
        height: 5px;
        background-color: #10B981;
        border-radius: 50%;
        margin-top: 5px;
        shrink: 0;
      }

      .persona-row {
        margin: 10px 0 8px 0;
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .persona-label {
        font-size: 9px;
        font-weight: 800;
        letter-spacing: 0.5px;
        color: #94A3B8;
      }
      .persona-buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }
      .p-btn {
        background: rgba(30, 41, 59, 0.8);
        border: 1px solid rgba(255, 255, 255, 0.1);
        color: #CBD5E1;
        font-size: 10px;
        font-weight: 600;
        padding: 4px 8px;
        border-radius: 6px;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .p-btn:hover {
        background: #334155;
        color: #FFFFFF;
      }
      .p-btn.active {
        background: rgba(16, 185, 129, 0.2);
        border-color: #10B981;
        color: #10B981;
        font-weight: 700;
      }

      .actions {
        display: flex;
        gap: 8px;
        margin-top: 10px;
      }
      .btn-primary {
        flex: 1;
        background: #10B981;
        color: #0F172A;
        border: none;
        border-radius: 12px;
        padding: 9px 14px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        transition: background 0.2s, transform 0.1s;
        text-align: center;
        box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
      }
      .btn-primary:hover { background: #059669; color: #FFFFFF; }
      .btn-primary:active { transform: scale(0.98); }

      .btn-secondary {
        background: transparent;
        color: #94A3B8;
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 12px;
        padding: 8px 14px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        text-align: center;
      }
      .btn-secondary:hover { color: #FFFFFF; border-color: rgba(255,255,255,0.4); }

      .mute-option {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 10px;
        color: #64748B;
        cursor: pointer;
        margin-top: 10px;
      }
      .mute-option input { cursor: pointer; accent-color: #10B981; }
    `;

    const normHost = currentHost.replace(/^www\./i, '').toLowerCase();
    const targetPolicyUrl = auditResponse?.targetPolicyUrl || currentUrl;
    let targetHost = normHost;
    try {
      if (targetPolicyUrl) {
        targetHost = new URL(targetPolicyUrl).hostname.replace(/^www\./i, '').toLowerCase();
      }
    } catch {
      targetHost = normHost;
    }

    const policyHostMatches = (candidateUrl) => {
      if (!candidateUrl || !targetHost) return false;
      try {
        const h = new URL(candidateUrl).hostname.replace(/^www\./i, '').toLowerCase();
        return h === targetHost || h.endsWith(`.${targetHost}`) || targetHost.endsWith(`.${h}`);
      } catch {
        return false;
      }
    };
    const auditedPolicy = auditResponse?.policy;
    const isAudited = Boolean(
      auditResponse?.audited &&
      auditedPolicy &&
      (auditedPolicy.policy_url === targetPolicyUrl ||
        policyHostMatches(auditedPolicy.policy_url) ||
        policyHostMatches(auditedPolicy.website_url))
    );

    let titleText = 'Privacy Document Detected';
    let pillText = 'Shield Active';
    let pillClass = 'status-pill';
    let descText = `Official privacy disclosure page detected on ${currentHost}.`;
    let bullets = [];

    const documentType = auditResponse?.documentType || auditedPolicy?.document_type || 'privacy';
    const docLabel = documentType === 'terms' ? 'Terms & Conditions' : 'Privacy Policy';

    if (detectionType === 'consent_loading') {
      titleText = `Analyzing ${docLabel}...`;
      pillText = '⏳ Running PrivyLens AI Audit';
      pillClass = 'status-pill audited';
      descText = `Extracting and scoring ${docLabel.toLowerCase()} for ${targetHost}.`;
      bullets = [
        `Fetching live ${docLabel} document`,
        'Evaluating 11 privacy risk dimensions & DPDP compliance',
      ];
    } else if (detectionType === 'consent_error') {
      titleText = `${docLabel} Unavailable`;
      pillText = '⚠️ Action Needed';
      descText = auditResponse?.errorMessage || 'Privacy Policy not found. Open the policy link to analyze it.';
      bullets = [
        `No accessible ${docLabel} URL could be extracted from this form`,
      ];
    } else if (isAudited) {
      const score = parseFloat(auditedPolicy.overall_score || 0).toFixed(1);
      const risk = (auditedPolicy.risk_level || 'Moderate').toUpperCase();
      titleText =
        documentType === 'terms' && !/terms/i.test(auditedPolicy.title || '')
          ? `${targetHost} — Terms & Conditions`
          : auditedPolicy.title || `Audited ${docLabel}`;
      pillText = `★ Risk Score: ${score}/10 (${risk} Risk)`;
      pillClass = 'status-pill audited';
      const structured = auditedPolicy.structured_summary || auditedPolicy.persona_explanations?.structured_summary || {};
      descText = structured.purpose_of_data_use || auditedPolicy.summary || `${docLabel} audited in your PrivyLens repository.`;
      if (descText.length > 130) descText = descText.slice(0, 130) + '...';
      bullets = [];
      if (documentType === 'terms') {
        bullets.push('📄 Source: Terms & Conditions (no separate Privacy Policy link)');
      }
      if (auditResponse?.termsUrl && documentType === 'privacy') {
        bullets.push(`📑 Terms URL retained: ${auditResponse.termsUrl.slice(0, 60)}...`);
      }
      if (structured.data_collected) {
        bullets.push(`📦 Collected: ${structured.data_collected.slice(0, 75)}...`);
      }
      if (structured.data_sharing) {
        bullets.push(`🔄 Sharing: ${structured.data_sharing.slice(0, 75)}...`);
      }
      if (structured.data_retention) {
        bullets.push(`⏳ Retention: ${structured.data_retention.slice(0, 75)}...`);
      }
      if (bullets.length === 0) {
        bullets.push('Deterministic fact extraction & DPDP compliance verified');
        bullets.push('Continuous automated drift monitoring active');
      }
    } else if (detectionType === 'cookie') {
      titleText = 'Cookie Consent Gate Detected';
      pillText = '🛡️ Tracking Dialogue Active';
      descText = `This website is prompting for consent before storing cookies on ${currentHost}.`;

      // Extract real signals from detected banner snippet
      if (detectedBannerSnippet.includes('advertis') || detectedBannerSnippet.includes('ad ') || detectedBannerSnippet.includes('partner')) {
        bullets.push('Targeted advertising & partner disclosures found in notice');
      }
      if (detectedBannerSnippet.includes('analytic') || detectedBannerSnippet.includes('measure') || detectedBannerSnippet.includes('telemetry')) {
        bullets.push('Visitor behavior & analytics telemetry specified');
      }
      if (detectedBannerSnippet.includes('device') || detectedBannerSnippet.includes('store') || detectedBannerSnippet.includes('access information')) {
        bullets.push('Device storage access & identifier parameters requested');
      }
      if (bullets.length === 0) {
        bullets.push('Pre-consent checkpoint: inspect privacy obligations before accepting');
        bullets.push('DPDP Act 2023 Sec 6 requires clear, withdrawal-capable consent');
      }
    } else {
      titleText = 'Privacy Policy Page Detected';
      pillText = '📄 Legal Document';
      descText = `Privacy and personal data processing terms identified on ${currentHost}.`;
      bullets.push(`Page: "${document.title ? document.title.slice(0, 45) : 'Privacy Policy'}"`);
      bullets.push('11-category weighted risk scoring & DPDP Act compliance audit');
      bullets.push('Evidence quotes & citations extracted directly from text');
    }

    const escapeHtml = (str) =>
      String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const bulletsHtml = bullets
      .map((b) => `<li><span class="bullet-dot"></span><span>${escapeHtml(b)}</span></li>`)
      .join('');

    const container = document.createElement('div');
    container.className = 'privylens-card';
    container.innerHTML = `
      <div class="header">
        <div class="brand">
          <span class="pulse-dot"></span>
          <span>🛡️ PrivyLens AI</span>
        </div>
        <button class="close-btn" id="pl-close-btn">&times;</button>
      </div>

      <div class="domain-tag">🌐 ${escapeHtml(currentHost)}</div>
      <div class="title">${escapeHtml(titleText)}</div>
      <div class="desc" id="pl-desc-text">${escapeHtml(descText)}</div>

      <div class="${pillClass}">${escapeHtml(pillText)}</div>

      <ul class="bullet-list">
        ${bulletsHtml}
      </ul>

      <div class="persona-row">
        <div class="persona-label">SELECT YOUR PERSONA:</div>
        <div class="persona-buttons" id="pl-persona-buttons">
          <button type="button" class="p-btn active" data-p="student">🎓 Student</button>
          <button type="button" class="p-btn" data-p="parent">👨‍👩‍👧 Parent</button>
          <button type="button" class="p-btn" data-p="employee">💼 Employee</button>
          <button type="button" class="p-btn" data-p="business">🏢 Business</button>
          <button type="button" class="p-btn" data-p="general">👤 General</button>
        </div>
      </div>

      <div class="actions">
        <button class="btn-primary" id="pl-view-summary">
          ${isAudited ? 'View Full Analysis in Web ↗' : 'Analyze on Web App ↗'}
        </button>
        <button class="btn-secondary" id="pl-later-btn">Dismiss</button>
      </div>

      <label class="mute-option">
        <input type="checkbox" id="pl-mute-checkbox" />
        <span>Don't show again on this website</span>
      </label>
    `;

    shadow.appendChild(style);
    shadow.appendChild(container);

    let activePersona = 'student';

    // Event listeners
    const closeBtn = shadow.getElementById('pl-close-btn');
    const laterBtn = shadow.getElementById('pl-later-btn');
    const summaryBtn = shadow.getElementById('pl-view-summary');
    const muteCheckbox = shadow.getElementById('pl-mute-checkbox');
    const personaBtns = shadow.querySelectorAll('.p-btn');

    const descEl = shadow.getElementById('pl-desc-text');

    personaBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        personaBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        activePersona = btn.dataset.p;
        const cap = activePersona.charAt(0).toUpperCase() + activePersona.slice(1);
        if (isAudited) {
          summaryBtn.textContent = `View Audit (${cap})`;
          const personaObj = auditedPolicy?.persona_explanations?.[activePersona];
          const nextDesc =
            personaObj?.summary ||
            personaObj?.whatItMeansForYou ||
            auditedPolicy?.structured_summary?.purpose_of_data_use ||
            auditedPolicy?.summary;
          if (descEl && nextDesc) {
            descEl.textContent = nextDesc.length > 130 ? nextDesc.slice(0, 130) + '...' : nextDesc;
          }
        } else {
          summaryBtn.textContent = `Analyze as ${cap}`;
        }
      });
    });

    const dismiss = () => {
      if (muteCheckbox && muteCheckbox.checked) {
        chrome.storage.local.get(['settings'], (res) => {
          const s = res.settings || { mutedDomains: [] };
          s.mutedDomains = s.mutedDomains || [];
          if (!s.mutedDomains.includes(currentHost)) {
            s.mutedDomains.push(currentHost);
            chrome.storage.local.set({ settings: s });
          }
        });
      }

      container.style.animation = 'fadeOut 0.25s forwards';
      setTimeout(() => host.remove(), 250);
    };

    closeBtn.addEventListener('click', dismiss);
    laterBtn.addEventListener('click', dismiss);

    summaryBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({
        type: 'OPEN_WEBAPP',
        url: targetPolicyUrl || currentUrl,
        policyId: auditedPolicy?.id || null,
        persona: activePersona,
      });
      dismiss();
    });
  }
})();
