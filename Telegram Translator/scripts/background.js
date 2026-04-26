importScripts('provider-registry.js');

const registry = self.TranslatorProviderRegistry;

if (!registry) {
  throw new Error('TranslatorProviderRegistry failed to load.');
}

console.log('Background service worker started.');

function pickCanonicalSettings(settings) {
  const canonical = {};

  for (const key of Object.keys(registry.DEFAULT_SETTINGS)) {
    canonical[key] = settings[key];
  }

  return canonical;
}

async function getSettings() {
  const storageDefaults = Object.assign({}, registry.DEFAULT_SETTINGS, {
    translationService: 'google_translate'
  });

  try {
    const storedSettings = await chrome.storage.sync.get(storageDefaults);
    const normalizedSettings = registry.normalizeSettings(storedSettings);
    const canonicalSettings = pickCanonicalSettings(normalizedSettings);

    await chrome.storage.sync.set(canonicalSettings);

    return canonicalSettings;
  } catch (error) {
    console.error('Error getting settings, using defaults:', error);
    return pickCanonicalSettings(registry.normalizeSettings(storageDefaults));
  }
}

async function incrementTranslationCount() {
  try {
    const { translationCount = 0 } = await chrome.storage.sync.get('translationCount');
    const newCount = translationCount + 1;

    await chrome.storage.sync.set({ translationCount: newCount });
    console.log('[Usage Tracker] Translation count:', newCount);
  } catch (error) {
    console.error('Error updating translation count:', error);
  }
}

async function translateText(text, targetLanguage, settings) {
  const normalizedSettings = registry.normalizeSettings(settings);
  const provider = registry.getProvider(normalizedSettings.provider);
  const apiKeyError = registry.validateApiKey(normalizedSettings);

  if (apiKeyError) {
    throw apiKeyError;
  }

  try {
    const request = registry.buildTranslationRequest(normalizedSettings, text, targetLanguage);
    const response = await fetch(request.url, request.options);

    if (!response.ok) {
      throw registry.normalizeProviderError(response, provider.id);
    }

    const data = await response.json();
    return registry.parseProviderResponse(provider.id, data);
  } catch (error) {
    throw registry.normalizeProviderError(error, provider.id);
  }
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

async function getTestSettings(request) {
  if (request.settings && typeof request.settings === 'object') {
    return registry.normalizeSettings(request.settings);
  }

  return getSettings();
}

function getTestTargetLanguage(request) {
  if (typeof request.targetLanguage === 'string' && request.targetLanguage.trim()) {
    return request.targetLanguage.trim();
  }

  if (
    request.settings
    && typeof request.settings.targetLanguage === 'string'
    && request.settings.targetLanguage.trim()
  ) {
    return request.settings.targetLanguage.trim();
  }

  return 'de';
}

async function handleTestRequest(request) {
  const settings = await getTestSettings(request);
  const targetLanguage = getTestTargetLanguage(request);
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
  if (!request || (request.type !== 'TRANSLATE_REQUEST' && request.type !== 'TEST_TRANSLATION_REQUEST')) {
    return undefined;
  }

  (async () => {
    try {
      if (request.type === 'TRANSLATE_REQUEST') {
        sendResponse(await handleTranslateRequest(request));
        return;
      }

      sendResponse(await handleTestRequest(request));
    } catch (error) {
      console.error('Translation request failed:', error);

      if (request.type === 'TRANSLATE_REQUEST') {
        sendResponse({
          type: 'TRANSLATE_ERROR',
          messageId: request.messageId,
          error: error.message,
          success: false
        });
        return;
      }

      sendResponse({
        type: 'TEST_TRANSLATION_ERROR',
        error: error.message,
        success: false
      });
    }
  })();

  return true;
});

console.log('Background service worker listener attached.');
