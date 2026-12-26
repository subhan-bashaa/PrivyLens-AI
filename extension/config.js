// Environment-based configuration for PrivyLens AI Chrome Extension.
// Unpacked local extensions default to 'development'; packed Chrome Web Store builds
// (which include manifest.update_url) default to 'production'.
// Runtime overrides can also be saved in chrome.storage.local under
// 'privylens_env', 'privylens_api_url', and 'privylens_webapp_url'.

const PRIVYLENS_ENVIRONMENTS = {
  development: {
    API_BASE_URL: 'http://localhost:5000/api',
    WEBAPP_BASE_URL: 'http://localhost:5173',
  },
  production: {
    API_BASE_URL: 'https://api.privylens.ai/api',
    WEBAPP_BASE_URL: 'https://app.privylens.ai',
  },
};

function getDefaultPrivyLensEnv() {
  try {
    const manifest = typeof chrome !== 'undefined' && chrome.runtime?.getManifest?.();
    if (manifest && manifest.update_url) {
      return 'production';
    }
  } catch {
    // Fallback to development if manifest cannot be inspected
  }
  return 'development';
}

function getPrivyLensConfig() {
  const defaultEnv = getDefaultPrivyLensEnv();
  const fallback = PRIVYLENS_ENVIRONMENTS[defaultEnv] || PRIVYLENS_ENVIRONMENTS.development;

  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return Promise.resolve({ ...fallback, env: defaultEnv });
  }

  return new Promise((resolve) => {
    chrome.storage.local.get(
      ['privylens_env', 'privylens_api_url', 'privylens_webapp_url'],
      (res) => {
        const activeEnv =
          res?.privylens_env && PRIVYLENS_ENVIRONMENTS[res.privylens_env]
            ? res.privylens_env
            : defaultEnv;
        const base = PRIVYLENS_ENVIRONMENTS[activeEnv] || fallback;
        const stripTrailingSlash = (u) => String(u || '').replace(/\/+$/, '');
        resolve({
          env: activeEnv,
          API_BASE_URL: stripTrailingSlash(res?.privylens_api_url || base.API_BASE_URL),
          WEBAPP_BASE_URL: stripTrailingSlash(res?.privylens_webapp_url || base.WEBAPP_BASE_URL),
        });
      }
    );
  });
}
