# Translation Provider Registry Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Modernize the Chrome extension around a central provider/model registry with Gemini, OpenAI, OpenRouter, custom model IDs, optional API-provider auto-translation, and a real translation-based API test.

**Architecture:** Add a shared registry/settings layer that can run in both Chrome extension pages and Node tests. Refactor the background worker to use provider adapters for request building, response parsing, and normalized errors, then update the popup and content script to consume canonical settings instead of legacy `translationService` branches.

**Tech Stack:** Chrome Extension Manifest V3, plain JavaScript, HTML/CSS, `chrome.storage.sync`, `fetch`, Node built-in `node:test`.

---

## File Structure

- Create: `Telegram Translator/scripts/provider-registry.js`
  Shared provider metadata, model shortlist, setting defaults, migration helpers, effective-model resolution, request builders, response parsers, and error normalization helpers.
- Create: `tests/provider-registry.test.mjs`
  Node tests for migration, model resolution, key checks, request builders, response parsers, and normalized errors.
- Modify: `Telegram Translator/scripts/background.js`
  Replace hard-coded provider branches with registry-driven translation and test-translation handlers.
- Modify: `Telegram Translator/scripts/popup.js`
  Render provider/model/custom-model/API-key state from registry data and send test requests through the background worker.
- Modify: `Telegram Translator/index.html`
  Add model selection, custom model, OpenAI key guidance, and API auto-translate controls.
- Modify: `Telegram Translator/scripts/content.js`
  Use canonical settings for auto-versus-button behavior and provider/model button labels.
- Modify: `Telegram Translator/manifest.json`
  Add OpenAI host permission, include registry script where needed, and fix the 32px action icon path.
- Modify: `README.md`
  Update provider/model list and mention optional API-provider auto-translation.

## Task 1: Registry And Core Tests

**Files:**
- Create: `Telegram Translator/scripts/provider-registry.js`
- Create: `tests/provider-registry.test.mjs`

- [ ] **Step 1: Write the failing registry tests**

Create `tests/provider-registry.test.mjs` with:

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import registry from '../Telegram Translator/scripts/provider-registry.js';

test('migrates legacy Gemini Flash settings to Gemini Flash Lite', () => {
  const settings = registry.normalizeSettings({
    translationService: 'gemini_flash',
    targetLanguage: 'de',
    geminiApiKey: 'AIza-example'
  });

  assert.equal(settings.provider, 'gemini');
  assert.equal(settings.model, 'gemini-2.5-flash-lite');
  assert.equal(settings.targetLanguage, 'de');
  assert.equal(settings.geminiApiKey, 'AIza-example');
  assert.equal(settings.autoTranslateApiProviders, false);
});

test('migrates legacy Mistral settings to OpenRouter free model', () => {
  const settings = registry.normalizeSettings({
    translationService: 'mistral',
    openrouterApiKey: 'sk-or-example'
  });

  assert.equal(settings.provider, 'openrouter');
  assert.equal(settings.model, 'google/gemma-3-27b-it:free');
  assert.equal(settings.openrouterApiKey, 'sk-or-example');
});

test('uses custom model when enabled and non-empty', () => {
  const settings = registry.normalizeSettings({
    provider: 'openai',
    model: 'gpt-4o-mini',
    useCustomModel: true,
    customModel: 'gpt-custom-translation'
  });

  assert.equal(registry.getEffectiveModel(settings), 'gpt-custom-translation');
});

test('falls back to provider default model for unknown curated model', () => {
  const settings = registry.normalizeSettings({
    provider: 'gemini',
    model: 'old-gemini-model'
  });

  assert.equal(registry.getEffectiveModel(settings), 'gemini-2.5-flash-lite');
});

test('requires API keys for Gemini, OpenAI, and OpenRouter only', () => {
  assert.equal(registry.validateApiKey(registry.normalizeSettings({ provider: 'google_translate' })), null);
  assert.match(registry.validateApiKey(registry.normalizeSettings({ provider: 'gemini' })).message, /Gemini API key/);
  assert.match(registry.validateApiKey(registry.normalizeSettings({ provider: 'openai' })).message, /OpenAI API key/);
  assert.match(registry.validateApiKey(registry.normalizeSettings({ provider: 'openrouter' })).message, /OpenRouter API key/);
});

test('builds OpenAI chat completion request with selected model', () => {
  const settings = registry.normalizeSettings({
    provider: 'openai',
    model: 'gpt-4o-mini',
    openaiApiKey: 'sk-openai'
  });

  const request = registry.buildTranslationRequest(settings, 'Hello', 'de');

  assert.equal(request.url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers.Authorization, 'Bearer sk-openai');
  assert.equal(JSON.parse(request.options.body).model, 'gpt-4o-mini');
});

test('parses provider responses into translated text', () => {
  assert.equal(
    registry.parseProviderResponse('gemini', {
      candidates: [{ content: { parts: [{ text: 'Hallo' }] } }]
    }),
    'Hallo'
  );
  assert.equal(
    registry.parseProviderResponse('openai', {
      choices: [{ message: { content: 'Hallo' } }]
    }),
    'Hallo'
  );
  assert.equal(
    registry.parseProviderResponse('openrouter', {
      choices: [{ message: { content: 'Hallo' } }]
    }),
    'Hallo'
  );
  assert.equal(
    registry.parseProviderResponse('google_translate', [[['Hallo', 'Hello']]],
    ),
    'Hallo'
  );
});

test('normalizes common HTTP provider errors', () => {
  assert.equal(registry.normalizeProviderError({ status: 401 }, 'openai').message, 'Invalid or unauthorized OpenAI API key.');
  assert.equal(registry.normalizeProviderError({ status: 429 }, 'gemini').message, 'Gemini quota or rate limit exceeded. Please try again later.');
  assert.equal(registry.normalizeProviderError({ status: 404 }, 'openrouter').message, 'OpenRouter model was not found or is unavailable.');
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run:

```bash
node --test tests/provider-registry.test.mjs
```

Expected: FAIL because `Telegram Translator/scripts/provider-registry.js` does not exist yet.

- [ ] **Step 3: Implement the registry module**

Create `Telegram Translator/scripts/provider-registry.js` with a UMD-style export so the same file works in Chrome pages and Node tests:

```js
(function attachProviderRegistry(root, factory) {
  const registry = factory();

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = registry;
  }

  root.TranslatorProviderRegistry = registry;
})(typeof globalThis !== 'undefined' ? globalThis : self, function createProviderRegistry() {
  const PROVIDERS = {
    google_translate: {
      id: 'google_translate',
      label: 'Google Translate',
      description: 'Free automatic translation',
      requiresApiKey: false,
      apiKeyStorageKey: '',
      defaultModel: '',
      supportsCustomModel: false,
      models: []
    },
    gemini: {
      id: 'gemini',
      label: 'Gemini',
      description: 'Google AI models',
      requiresApiKey: true,
      apiKeyStorageKey: 'geminiApiKey',
      defaultModel: 'gemini-2.5-flash-lite',
      supportsCustomModel: true,
      models: [
        { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash Lite', badge: 'Best value' },
        { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', badge: 'Balanced' },
        { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', badge: 'Premium' }
      ]
    },
    openai: {
      id: 'openai',
      label: 'OpenAI',
      description: 'OpenAI chat models',
      requiresApiKey: true,
      apiKeyStorageKey: 'openaiApiKey',
      defaultModel: 'gpt-4o-mini',
      supportsCustomModel: true,
      models: [
        { id: 'gpt-4o-mini', label: 'GPT-4o mini', badge: 'Best value' },
        { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini', badge: 'Precise' },
        { id: 'gpt-5-mini', label: 'GPT-5 mini', badge: 'Premium small' }
      ]
    },
    openrouter: {
      id: 'openrouter',
      label: 'OpenRouter',
      description: 'Many model providers through one API',
      requiresApiKey: true,
      apiKeyStorageKey: 'openrouterApiKey',
      defaultModel: 'google/gemma-3-27b-it:free',
      supportsCustomModel: true,
      models: [
        { id: 'google/gemma-3-27b-it:free', label: 'Gemma 3 27B IT Free', badge: 'Free' },
        { id: 'qwen/qwen3-32b', label: 'Qwen3 32B', badge: 'Low cost' },
        { id: 'google/gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash Lite', badge: 'Best value' },
        { id: 'openai/gpt-4o-mini', label: 'GPT-4o mini', badge: 'OpenAI value' }
      ]
    }
  };

  const DEFAULT_SETTINGS = {
    provider: 'google_translate',
    model: '',
    useCustomModel: false,
    customModel: '',
    autoTranslateApiProviders: false,
    targetLanguage: 'en',
    geminiApiKey: '',
    openaiApiKey: '',
    openrouterApiKey: ''
  };

  const LEGACY_SERVICE_MAP = {
    google_translate: { provider: 'google_translate', model: '' },
    gemini_flash: { provider: 'gemini', model: 'gemini-2.5-flash-lite' },
    gemini_pro: { provider: 'gemini', model: 'gemini-2.5-pro' },
    mistral: { provider: 'openrouter', model: 'google/gemma-3-27b-it:free' }
  };

  function getProvider(providerId) {
    return PROVIDERS[providerId] || PROVIDERS.google_translate;
  }

  function normalizeSettings(rawSettings) {
    const raw = rawSettings || {};
    const legacy = raw.translationService ? LEGACY_SERVICE_MAP[raw.translationService] : null;
    const provider = PROVIDERS[raw.provider] ? raw.provider : (legacy?.provider || DEFAULT_SETTINGS.provider);
    const providerConfig = getProvider(provider);
    const requestedModel = typeof raw.model === 'string' ? raw.model : (legacy?.model || providerConfig.defaultModel);
    const curatedModelIds = providerConfig.models.map((model) => model.id);
    const model = providerConfig.models.length === 0
      ? ''
      : curatedModelIds.includes(requestedModel)
        ? requestedModel
        : providerConfig.defaultModel;

    return {
      ...DEFAULT_SETTINGS,
      ...raw,
      provider,
      model,
      useCustomModel: Boolean(raw.useCustomModel),
      customModel: typeof raw.customModel === 'string' ? raw.customModel.trim() : '',
      autoTranslateApiProviders: Boolean(raw.autoTranslateApiProviders),
      targetLanguage: raw.targetLanguage || DEFAULT_SETTINGS.targetLanguage,
      geminiApiKey: raw.geminiApiKey || '',
      openaiApiKey: raw.openaiApiKey || '',
      openrouterApiKey: raw.openrouterApiKey || ''
    };
  }

  function getEffectiveModel(settings) {
    const normalized = normalizeSettings(settings);
    const provider = getProvider(normalized.provider);

    if (!provider.supportsCustomModel) return '';
    if (normalized.useCustomModel && normalized.customModel) return normalized.customModel;
    return normalized.model || provider.defaultModel;
  }

  function getApiKey(settings) {
    const normalized = normalizeSettings(settings);
    const provider = getProvider(normalized.provider);
    return provider.apiKeyStorageKey ? normalized[provider.apiKeyStorageKey] || '' : '';
  }

  function validateApiKey(settings) {
    const normalized = normalizeSettings(settings);
    const provider = getProvider(normalized.provider);

    if (!provider.requiresApiKey || getApiKey(normalized)) return null;
    return new Error(`${provider.label} API key is required.`);
  }

  function getLanguageName(code) {
    const languages = {
      ar: 'Arabic', de: 'German', en: 'English', es: 'Spanish', fr: 'French',
      hi: 'Hindi', it: 'Italian', ja: 'Japanese', ko: 'Korean', nl: 'Dutch',
      pl: 'Polish', pt: 'Portuguese', ru: 'Russian', tr: 'Turkish',
      'zh-CN': 'Chinese (Simplified)', 'zh-TW': 'Chinese (Traditional)'
    };
    return languages[code] || code;
  }

  function buildPrompt(text, targetLanguage) {
    return `Translate this text to ${getLanguageName(targetLanguage)}. Preserve tone, meaning, formatting, and context. Return only the translation without explanations:\n\n${text}`;
  }

  function buildTranslationRequest(settings, text, targetLanguage) {
    const normalized = normalizeSettings(settings);
    const provider = getProvider(normalized.provider);
    const model = getEffectiveModel(normalized);
    const prompt = buildPrompt(text, targetLanguage);

    if (normalized.provider === 'google_translate') {
      return {
        url: `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLanguage)}&dt=t&q=${encodeURIComponent(text)}`,
        options: { method: 'GET' }
      };
    }

    if (normalized.provider === 'gemini') {
      return {
        url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(getApiKey(normalized))}`,
        options: {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.1, maxOutputTokens: 2000, topP: 0.8 }
          })
        }
      };
    }

    const body = {
      model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 2000
    };

    if (normalized.provider === 'openai') {
      return {
        url: 'https://api.openai.com/v1/chat/completions',
        options: {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${getApiKey(normalized)}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(body)
        }
      };
    }

    return {
      url: 'https://openrouter.ai/api/v1/chat/completions',
      options: {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${getApiKey(normalized)}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://telegram-translator.extension',
          'X-Title': 'Telegram Translator'
        },
        body: JSON.stringify(body)
      }
    };
  }

  function parseProviderResponse(providerId, data) {
    if (providerId === 'google_translate') {
      if (Array.isArray(data?.[0])) return data[0].map((sentence) => sentence[0]).join('').trim();
    }

    if (providerId === 'gemini') {
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text === 'string' && text.trim()) return text.trim();
    }

    if (providerId === 'openai' || providerId === 'openrouter') {
      const text = data?.choices?.[0]?.message?.content;
      if (typeof text === 'string' && text.trim()) return text.trim();
    }

    throw new Error('Empty or malformed provider response.');
  }

  function normalizeProviderError(responseOrError, providerId) {
    const provider = getProvider(providerId);
    const status = responseOrError?.status;

    if (status === 400) return new Error(`${provider.label} rejected the request. Check the selected model and message text.`);
    if (status === 401 || status === 403) return new Error(`Invalid or unauthorized ${provider.label} API key.`);
    if (status === 404) return new Error(`${provider.label} model was not found or is unavailable.`);
    if (status === 429) return new Error(`${provider.label} quota or rate limit exceeded. Please try again later.`);
    if (status >= 500) return new Error(`${provider.label} service is temporarily unavailable.`);
    if (responseOrError?.message) return new Error(responseOrError.message);
    return new Error(`${provider.label} translation failed.`);
  }

  return {
    PROVIDERS,
    DEFAULT_SETTINGS,
    LEGACY_SERVICE_MAP,
    getProvider,
    normalizeSettings,
    getEffectiveModel,
    getApiKey,
    validateApiKey,
    getLanguageName,
    buildTranslationRequest,
    parseProviderResponse,
    normalizeProviderError
  };
});
```

- [ ] **Step 4: Run registry tests**

Run:

```bash
node --test tests/provider-registry.test.mjs
```

Expected: PASS for all registry tests.

- [ ] **Step 5: Commit registry core**

Run:

```bash
git add "Telegram Translator/scripts/provider-registry.js" tests/provider-registry.test.mjs
git commit -m "Add translation provider registry"
```

## Task 2: Background Translation And Test API Flow

**Files:**
- Modify: `Telegram Translator/manifest.json`
- Modify: `Telegram Translator/scripts/background.js`
- Test: `tests/provider-registry.test.mjs`

- [ ] **Step 1: Add test coverage for test request model resolution**

Append this test to `tests/provider-registry.test.mjs`:

```js
test('test translation request uses the selected custom model', () => {
  const settings = registry.normalizeSettings({
    provider: 'openrouter',
    model: 'qwen/qwen3-32b',
    useCustomModel: true,
    customModel: 'anthropic/claude-3.5-haiku',
    openrouterApiKey: 'sk-or-example'
  });

  const request = registry.buildTranslationRequest(settings, 'Hello, how are you?', 'de');
  const body = JSON.parse(request.options.body);

  assert.equal(body.model, 'anthropic/claude-3.5-haiku');
  assert.match(body.messages[0].content, /Translate this text to German/);
});
```

- [ ] **Step 2: Run tests to verify coverage**

Run:

```bash
node --test tests/provider-registry.test.mjs
```

Expected: PASS if Task 1 is complete.

- [ ] **Step 3: Update manifest for registry script and OpenAI**

Modify `Telegram Translator/manifest.json` so:

```json
"host_permissions": [
  "https://web.telegram.org/*",
  "https://translate.googleapis.com/*",
  "https://generativelanguage.googleapis.com/*",
  "https://api.openai.com/*",
  "https://openrouter.ai/*"
],
"background": {
  "service_worker": "scripts/background.js"
},
"action": {
  "default_popup": "index.html",
  "default_title": "AI Telegram Translator Settings",
  "default_icon": {
    "16": "assets/icon16.png",
    "32": "assets/icon32.png",
    "48": "assets/icon48.png"
  }
}
```

- [ ] **Step 4: Refactor background worker to registry-driven flow**

Replace `Telegram Translator/scripts/background.js` with:

```js
importScripts('provider-registry.js');

const registry = self.TranslatorProviderRegistry;

console.log('Background service worker started.');

async function getSettings() {
  const keys = {
    ...registry.DEFAULT_SETTINGS,
    translationService: ''
  };

  const rawSettings = await chrome.storage.sync.get(keys);
  const settings = registry.normalizeSettings(rawSettings);

  await chrome.storage.sync.set({
    provider: settings.provider,
    model: settings.model,
    useCustomModel: settings.useCustomModel,
    customModel: settings.customModel,
    autoTranslateApiProviders: settings.autoTranslateApiProviders,
    targetLanguage: settings.targetLanguage,
    geminiApiKey: settings.geminiApiKey,
    openaiApiKey: settings.openaiApiKey,
    openrouterApiKey: settings.openrouterApiKey
  });

  return settings;
}

async function incrementTranslationCount() {
  try {
    const { translationCount = 0 } = await chrome.storage.sync.get('translationCount');
    await chrome.storage.sync.set({ translationCount: translationCount + 1 });
  } catch (error) {
    console.error('Error updating translation count', error);
  }
}

async function translateText(text, targetLanguage, settings) {
  const keyError = registry.validateApiKey(settings);
  if (keyError) throw keyError;

  const request = registry.buildTranslationRequest(settings, text, targetLanguage);
  const response = await fetch(request.url, request.options);

  if (!response.ok) {
    throw registry.normalizeProviderError(response, settings.provider);
  }

  const data = await response.json();
  return registry.parseProviderResponse(settings.provider, data);
}

async function handleTranslateRequest(request) {
  await incrementTranslationCount();

  const settings = await getSettings();
  const translatedText = await translateText(request.text, settings.targetLanguage, settings);

  return {
    type: 'TRANSLATE_RESPONSE',
    messageId: request.messageId,
    translatedText,
    success: true
  };
}

async function handleTestRequest(request) {
  const rawSettings = request.settings || await getSettings();
  const settings = registry.normalizeSettings(rawSettings);
  const targetLanguage = request.targetLanguage || settings.targetLanguage || 'de';
  const translatedText = await translateText('Hello, how are you?', targetLanguage, settings);

  return {
    type: 'TEST_TRANSLATION_RESPONSE',
    provider: settings.provider,
    model: registry.getEffectiveModel(settings),
    translatedText,
    success: true
  };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type !== 'TRANSLATE_REQUEST' && request.type !== 'TEST_TRANSLATION_REQUEST') {
    return false;
  }

  (async () => {
    try {
      const response = request.type === 'TEST_TRANSLATION_REQUEST'
        ? await handleTestRequest(request)
        : await handleTranslateRequest(request);

      sendResponse(response);
    } catch (error) {
      console.error('Translation failed:', error);
      const errorResponse = request.type === 'TEST_TRANSLATION_REQUEST'
        ? {
            type: 'TEST_TRANSLATION_ERROR',
            error: error.message,
            success: false
          }
        : {
            type: 'TRANSLATE_ERROR',
            messageId: request.messageId,
            error: error.message,
            success: false
          };

      sendResponse(errorResponse);
    }
  })();

  return true;
});

console.log('Background service worker listener attached.');
```

- [ ] **Step 5: Run tests and inspect manifest**

Run:

```bash
node --test tests/provider-registry.test.mjs
```

Expected: PASS.

Run:

```bash
rg -n "api.openai.com|provider-registry|icon32" "Telegram Translator/manifest.json" "Telegram Translator/scripts/background.js"
```

Expected: output includes `https://api.openai.com/*`, `assets/icon32.png`, and `provider-registry.js`.

- [ ] **Step 6: Commit background flow**

Run:

```bash
git add "Telegram Translator/manifest.json" "Telegram Translator/scripts/background.js" tests/provider-registry.test.mjs
git commit -m "Use registry for background translations"
```

## Task 3: Popup Settings And Real API Test UI

**Files:**
- Modify: `Telegram Translator/index.html`
- Modify: `Telegram Translator/scripts/popup.js`

- [ ] **Step 1: Add registry script to popup HTML**

In `Telegram Translator/index.html`, replace the final script include with:

```html
    <script src="scripts/provider-registry.js"></script>
    <script src="scripts/popup.js"></script>
```

- [ ] **Step 2: Add model, custom model, and auto-translate controls**

In `Telegram Translator/index.html`, add this block after the provider select card and before the target language card:

```html
        <div class="card model-card" id="model-card">
            <div class="form-group">
                <label class="form-label" for="model-select">Model</label>
                <div class="select-wrapper">
                    <select class="form-select" id="model-select"></select>
                    <div class="select-arrow">▼</div>
                </div>
            </div>

            <label class="toggle-row" for="custom-model-toggle">
                <input type="checkbox" id="custom-model-toggle">
                <span>Use custom model ID</span>
            </label>

            <div class="custom-model-wrapper hidden" id="custom-model-wrapper">
                <input type="text" class="api-input" id="custom-model-input" placeholder="provider/model-id">
            </div>

            <label class="toggle-row" for="auto-api-toggle">
                <input type="checkbox" id="auto-api-toggle">
                <span>Auto-translate with API providers</span>
            </label>
        </div>
```

Add this CSS inside the existing `<style>` block:

```css
        .model-card.hidden,
        .custom-model-wrapper.hidden {
            display: none;
        }

        .toggle-row {
            display: flex;
            align-items: center;
            gap: 10px;
            margin-top: 14px;
            color: #374151;
            font-size: 13px;
            font-weight: 600;
        }

        .toggle-row input {
            width: 18px;
            height: 18px;
            accent-color: #667eea;
        }

        .custom-model-wrapper {
            margin-top: 12px;
        }
```

- [ ] **Step 3: Replace popup settings logic with registry-driven helpers**

In `Telegram Translator/scripts/popup.js`, inside the existing `DOMContentLoaded` callback, add these element references near the current UI element lookups:

```js
    const registry = window.TranslatorProviderRegistry;
    const modelCard = document.getElementById('model-card');
    const modelSelect = document.getElementById('model-select');
    const customModelToggle = document.getElementById('custom-model-toggle');
    const customModelWrapper = document.getElementById('custom-model-wrapper');
    const customModelInput = document.getElementById('custom-model-input');
    const autoApiToggle = document.getElementById('auto-api-toggle');
```

Replace the current `toggleApiKeySection`, `loadSettings`, and `saveSettings` functions with:

```js
    const getCurrentSettings = () => registry.normalizeSettings({
        provider: serviceSelect.value,
        model: modelSelect.value,
        useCustomModel: customModelToggle.checked,
        customModel: customModelInput.value.trim(),
        autoTranslateApiProviders: autoApiToggle.checked,
        targetLanguage: selectedLanguage,
        geminiApiKey: serviceSelect.value === 'gemini' ? apiKeyInput.value.trim() : '',
        openaiApiKey: serviceSelect.value === 'openai' ? apiKeyInput.value.trim() : '',
        openrouterApiKey: serviceSelect.value === 'openrouter' ? apiKeyInput.value.trim() : ''
    });

    const renderModelOptions = (settings) => {
        const provider = registry.getProvider(settings.provider);
        modelSelect.innerHTML = '';

        provider.models.forEach((model) => {
            const option = document.createElement('option');
            option.value = model.id;
            option.textContent = `${model.label}${model.badge ? ` (${model.badge})` : ''}`;
            modelSelect.appendChild(option);
        });

        modelSelect.value = settings.model;
        modelCard.classList.toggle('hidden', provider.models.length === 0);
        customModelWrapper.classList.toggle('hidden', !settings.useCustomModel);
        customModelToggle.checked = settings.useCustomModel;
        customModelInput.value = settings.customModel;
        autoApiToggle.checked = settings.autoTranslateApiProviders;
    };

    const toggleApiKeySection = (settings) => {
        const provider = registry.getProvider(settings.provider);
        const needsKey = provider.requiresApiKey;

        apiKeySection.classList.toggle('hidden', !needsKey);
        testApiKey.style.display = needsKey ? 'flex' : 'none';

        if (!needsKey) return;

        document.querySelector('.api-key-section .form-label').innerHTML = `🔑 ${provider.label} API Key`;
        apiKeyInput.placeholder = `Enter your ${provider.label} API key...`;

        const helpLinks = {
            gemini: '<a href="https://aistudio.google.com/app/apikey" target="_blank">Google AI Studio</a>',
            openai: '<a href="https://platform.openai.com/api-keys" target="_blank">OpenAI Platform</a>',
            openrouter: '<a href="https://openrouter.ai/keys" target="_blank">OpenRouter</a>'
        };

        document.querySelector('.api-info').innerHTML = `Get your key from ${helpLinks[settings.provider]}.`;
        apiKeyInput.value = settings[provider.apiKeyStorageKey] || '';
    };

    const renderProviderSettings = (settings) => {
        const normalized = registry.normalizeSettings(settings);
        serviceSelect.value = normalized.provider;
        renderModelOptions(normalized);
        toggleApiKeySection(normalized);
    };

    const loadSettings = async () => {
        try {
            const result = await chrome.storage.sync.get({ ...registry.DEFAULT_SETTINGS, translationService: '' });
            const settings = registry.normalizeSettings(result);
            selectedLanguage = settings.targetLanguage;
            updateLanguageSelection(selectedLanguage);
            renderProviderSettings(settings);
            await chrome.storage.sync.set(settings);
        } catch (error) {
            console.error('Error loading settings:', error);
            showStatus('Error loading settings', 'error');
        }
    };

    const saveSettings = async () => {
        try {
            const settings = getCurrentSettings();
            const keyError = registry.validateApiKey(settings);

            if (keyError) {
                showStatus(keyError.message, 'error');
                apiKeyInput.focus();
                return false;
            }

            await chrome.storage.sync.set(settings);
            return true;
        } catch (error) {
            console.error('Error saving settings:', error);
            return false;
        }
    };
```

- [ ] **Step 4: Update provider change and model control listeners**

Replace the current service selection listener with:

```js
    serviceSelect.addEventListener('change', async () => {
        const current = registry.normalizeSettings({ provider: serviceSelect.value, targetLanguage: selectedLanguage });
        const stored = await chrome.storage.sync.get(registry.DEFAULT_SETTINGS);
        const settings = registry.normalizeSettings({ ...stored, provider: current.provider });

        renderProviderSettings(settings);

        if (settings.provider === 'google_translate') {
            if (await saveSettings()) showStatus('Switched to Google Translate!');
        } else {
            showStatus(`${registry.getProvider(settings.provider).label} selected.`);
        }
    });

    modelSelect.addEventListener('change', saveSettings);
    customModelToggle.addEventListener('change', async () => {
        customModelWrapper.classList.toggle('hidden', !customModelToggle.checked);
        await saveSettings();
    });
    customModelInput.addEventListener('input', saveSettings);
    autoApiToggle.addEventListener('change', saveSettings);
```

- [ ] **Step 5: Replace API test click handler with background test request**

Replace the current `testApiKey.addEventListener('click', async () => { ... })` body with:

```js
    testApiKey.addEventListener('click', async () => {
        const settings = getCurrentSettings();
        const keyError = registry.validateApiKey(settings);

        if (keyError) {
            showStatus(keyError.message, 'error');
            apiKeyInput.focus();
            return;
        }

        testApiKey.disabled = true;
        testApiKey.innerHTML = '🔄 Testing translation...';

        chrome.runtime.sendMessage({
            type: 'TEST_TRANSLATION_REQUEST',
            settings,
            targetLanguage: 'de'
        }, (response) => {
            testApiKey.disabled = false;
            testApiKey.innerHTML = '🧪 Test API Key';

            if (response?.success) {
                showStatus(`Test passed: ${response.translatedText}`);
                return;
            }

            showStatus(response?.error || 'API test failed', 'error');
        });
    });
```

- [ ] **Step 6: Run static checks**

Run:

```bash
node --check "Telegram Translator/scripts/popup.js"
node --test tests/provider-registry.test.mjs
```

Expected: both commands pass.

- [ ] **Step 7: Commit popup flow**

Run:

```bash
git add "Telegram Translator/index.html" "Telegram Translator/scripts/popup.js"
git commit -m "Update popup provider and model settings"
```

## Task 4: Content Script Behavior And Documentation

**Files:**
- Modify: `Telegram Translator/manifest.json`
- Modify: `Telegram Translator/scripts/content.js`
- Modify: `README.md`

- [ ] **Step 1: Load registry before content script**

In `Telegram Translator/manifest.json`, update the content script `js` list to:

```json
"js": [
  "scripts/provider-registry.js",
  "scripts/content.js"
]
```

- [ ] **Step 2: Update content script settings read**

In `Telegram Translator/scripts/content.js`, add near the top after selector constants:

```js
const providerRegistry = window.TranslatorProviderRegistry;
```

Replace the `chrome.storage.sync.get(['translationService'], (result) => { ... })` block in `requestTranslation` with:

```js
    chrome.storage.sync.get({ ...providerRegistry.DEFAULT_SETTINGS, translationService: '' }, (result) => {
        const settings = providerRegistry.normalizeSettings(result);
        const provider = providerRegistry.getProvider(settings.provider);
        const shouldAutoTranslate = settings.provider === 'google_translate' || settings.autoTranslateApiProviders;

        if (shouldAutoTranslate) {
            performTranslation(messageBubble, cleanText);
        } else {
            showTranslateButton(messageBubble, cleanText, provider.label);
        }
    });
```

- [ ] **Step 3: Make translate button label provider-based**

Change the function signature from:

```js
function showTranslateButton(messageBubble, cleanText, service) {
```

to:

```js
function showTranslateButton(messageBubble, cleanText, providerLabel) {
```

Replace service-name/icon logic inside that function with:

```js
    const serviceName = providerLabel || 'AI';
    const serviceIcon = serviceName === 'OpenAI' ? '🤖' : serviceName === 'Gemini' ? '✨' : '🌐';
```

Set `data-service` to a generic API value:

```js
    translateButton.setAttribute('data-service', 'api-provider');
```

Replace background selection with:

```js
        background: linear-gradient(135deg, #2563eb 0%, #0f766e 100%) !important;
```

- [ ] **Step 4: Update debug helper current service read**

Replace debug reads of `translationService` in `content.js` with:

```js
    chrome.storage.sync.get({ ...providerRegistry.DEFAULT_SETTINGS, translationService: '' }, (result) => {
        const settings = providerRegistry.normalizeSettings(result);
        console.log('Current Provider:', settings.provider);
        console.log('Current Model:', providerRegistry.getEffectiveModel(settings));
        console.log('Auto API Providers:', settings.autoTranslateApiProviders);
    });
```

- [ ] **Step 5: Update README provider list**

In `README.md`, replace the translation services feature list with:

```markdown
*   **Multi-Provider Support:** Choose your preferred translation engine:
    *   **Google Translate:** Fast, free, and automatic translations.
    *   **Gemini:** Recommended Gemini 2.5 models plus custom model IDs.
    *   **OpenAI:** Recommended GPT mini models plus custom model IDs.
    *   **OpenRouter:** Curated low-cost/free options plus custom model IDs.
*   **Flexible Translation Behavior:** Use automatic translation for Google Translate, and optionally enable auto-translation for API providers.
*   **Real API Testing:** Test the selected provider and model with a small live translation request before using it in Telegram.
```

- [ ] **Step 6: Run checks**

Run:

```bash
node --check "Telegram Translator/scripts/content.js"
node --test tests/provider-registry.test.mjs
rg -n "translationService|gemini_flash|gemini_pro|mistral" "Telegram Translator/scripts/content.js" "Telegram Translator/scripts/background.js" "Telegram Translator/scripts/popup.js"
```

Expected: `node --check` and tests pass. The `rg` command may still find `translationService` only in migration reads, and should not find `gemini_flash`, `gemini_pro`, or standalone `mistral` branches outside migration maps.

- [ ] **Step 7: Commit content and docs**

Run:

```bash
git add "Telegram Translator/manifest.json" "Telegram Translator/scripts/content.js" README.md
git commit -m "Update content script for provider settings"
```

## Task 5: Final Verification And Browser Check

**Files:**
- Modify only if verification finds issues in files touched by Tasks 1-4.

- [ ] **Step 1: Run all local checks**

Run:

```bash
node --check "Telegram Translator/scripts/provider-registry.js"
node --check "Telegram Translator/scripts/background.js"
node --check "Telegram Translator/scripts/popup.js"
node --check "Telegram Translator/scripts/content.js"
node --test tests/provider-registry.test.mjs
```

Expected: all commands pass.

- [ ] **Step 2: Inspect final extension references**

Run:

```bash
rg -n "api.openai.com|provider-registry|openaiApiKey|openrouterApiKey|autoTranslateApiProviders|customModel" "Telegram Translator"
```

Expected: all new provider/settings references appear in the relevant extension files.

- [ ] **Step 3: Open popup HTML in the in-app browser for visual validation**

Use the Browser plugin against the local file:

```text
file:///mnt/c/Users/Admin/Documents/code/AI-Telegram-Translator-Extention/Telegram%20Translator/index.html
```

Expected:

- Provider select shows Google Translate, Gemini, OpenAI, and OpenRouter.
- Gemini/OpenAI/OpenRouter reveal model, custom model, API key, test, and auto-translate controls.
- Google Translate hides API-only controls.
- Text fits in the popup width.

- [ ] **Step 4: Validate Chrome extension loading manually**

Open `chrome://extensions`, enable Developer Mode, and load unpacked from:

```text
/mnt/c/Users/Admin/Documents/code/AI-Telegram-Translator-Extention/Telegram Translator
```

Expected:

- Extension loads without manifest errors.
- Popup opens.
- No console errors from missing registry globals.

- [ ] **Step 5: Verify live provider test paths with real keys when available**

For each key available locally, select the provider and default model, then click `Test API Key`.

Expected:

- Gemini default `gemini-2.5-flash-lite` returns a German translation.
- OpenAI default `gpt-4o-mini` returns a German translation.
- OpenRouter default `google/gemma-3-27b-it:free` returns a German translation or a clear provider-side quota/model availability error.

- [ ] **Step 6: Commit final fixes if needed**

If verification required code changes, run:

```bash
git add "Telegram Translator" README.md tests/provider-registry.test.mjs
git commit -m "Fix provider registry verification issues"
```

If no changes were needed, do not create an empty commit.

## Plan Self-Review

- Spec coverage: Tasks cover registry architecture, provider/model shortlist, OpenAI/OpenRouter support, custom model IDs, optional API-provider auto-translation, real translation API tests, migration, manifest permissions, icon fix, and verification.
- Placeholder scan: The plan contains no deferred implementation markers.
- Type consistency: The canonical setting keys are consistent across registry, background, popup, content, and tests.
