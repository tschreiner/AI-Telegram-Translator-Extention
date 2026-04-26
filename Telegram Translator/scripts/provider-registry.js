(function (root, factory) {
  const registry = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = registry;
  }

  root.TranslatorProviderRegistry = registry;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PROVIDERS = Object.freeze({
    google_translate: Object.freeze({
      id: 'google_translate',
      name: 'Google Translate',
      apiKeyField: '',
      defaultModel: '',
      models: Object.freeze([]),
      supportsCustomModel: false
    }),
    gemini: Object.freeze({
      id: 'gemini',
      name: 'Gemini',
      apiKeyField: 'geminiApiKey',
      defaultModel: 'gemini-2.5-flash-lite',
      models: Object.freeze([
        'gemini-2.5-flash-lite',
        'gemini-2.5-flash',
        'gemini-2.5-pro'
      ]),
      supportsCustomModel: true
    }),
    openai: Object.freeze({
      id: 'openai',
      name: 'OpenAI',
      apiKeyField: 'openaiApiKey',
      defaultModel: 'gpt-4o-mini',
      models: Object.freeze([
        'gpt-4o-mini',
        'gpt-4.1-mini',
        'gpt-5-mini'
      ]),
      supportsCustomModel: true
    }),
    openrouter: Object.freeze({
      id: 'openrouter',
      name: 'OpenRouter',
      apiKeyField: 'openrouterApiKey',
      defaultModel: 'google/gemma-3-27b-it:free',
      models: Object.freeze([
        'google/gemma-3-27b-it:free',
        'qwen/qwen3-32b',
        'google/gemini-2.5-flash-lite',
        'openai/gpt-4o-mini'
      ]),
      supportsCustomModel: true
    })
  });

  const DEFAULT_SETTINGS = Object.freeze({
    provider: 'google_translate',
    model: '',
    targetLanguage: 'en',
    geminiApiKey: '',
    openaiApiKey: '',
    openrouterApiKey: '',
    useCustomModel: false,
    customModel: '',
    autoTranslateApiProviders: false
  });

  const LEGACY_SERVICE_MAP = Object.freeze({
    google_translate: Object.freeze({
      provider: 'google_translate',
      model: ''
    }),
    gemini_flash: Object.freeze({
      provider: 'gemini',
      model: 'gemini-2.5-flash-lite'
    }),
    gemini_pro: Object.freeze({
      provider: 'gemini',
      model: 'gemini-2.5-pro'
    }),
    mistral: Object.freeze({
      provider: 'openrouter',
      model: 'google/gemma-3-27b-it:free'
    })
  });

  const LANGUAGE_NAMES = Object.freeze({
    en: 'English',
    es: 'Spanish',
    fr: 'French',
    de: 'German',
    it: 'Italian',
    pt: 'Portuguese',
    ru: 'Russian',
    ja: 'Japanese',
    ko: 'Korean',
    zh: 'Chinese (Simplified)',
    ar: 'Arabic',
    hi: 'Hindi',
    tr: 'Turkish',
    pl: 'Polish',
    nl: 'Dutch',
    sv: 'Swedish',
    da: 'Danish',
    no: 'Norwegian',
    fi: 'Finnish'
  });

  function getProvider(providerId) {
    return PROVIDERS[providerId] || PROVIDERS.google_translate;
  }

  function normalizeSettings(rawSettings) {
    const raw = rawSettings && typeof rawSettings === 'object' ? rawSettings : {};
    const hasCanonicalProvider = typeof raw.provider === 'string' && Boolean(PROVIDERS[raw.provider]);
    const legacy = hasCanonicalProvider ? null : LEGACY_SERVICE_MAP[raw.translationService];
    const requestedProvider = hasCanonicalProvider ? raw.provider : (legacy ? legacy.provider : raw.provider);
    const provider = getProvider(requestedProvider).id;
    const providerConfig = getProvider(provider);
    const requestedModel = hasCanonicalProvider ? raw.model : (legacy ? legacy.model : raw.model);
    const model = providerConfig.defaultModel
      ? (typeof requestedModel === 'string' ? requestedModel : providerConfig.defaultModel)
      : '';

    return Object.assign({}, DEFAULT_SETTINGS, raw, {
      provider,
      model
    });
  }

  function getEffectiveModel(settings) {
    const normalized = normalizeSettings(settings);
    const provider = getProvider(normalized.provider);
    const customModel = typeof normalized.customModel === 'string' ? normalized.customModel.trim() : '';
    const selectedModel = typeof normalized.model === 'string' ? normalized.model : '';

    if (!provider.defaultModel) {
      return '';
    }

    if (provider.supportsCustomModel && normalized.useCustomModel && customModel) {
      return customModel;
    }

    if (provider.models.includes(selectedModel)) {
      return selectedModel;
    }

    return provider.defaultModel;
  }

  function getApiKey(settings) {
    const normalized = normalizeSettings(settings);
    const provider = getProvider(normalized.provider);

    if (!provider.apiKeyField) {
      return '';
    }

    const apiKey = normalized[provider.apiKeyField];
    return typeof apiKey === 'string' ? apiKey.trim() : '';
  }

  function validateApiKey(settings) {
    const normalized = normalizeSettings(settings);
    const provider = getProvider(normalized.provider);

    if (!provider.apiKeyField || getApiKey(normalized)) {
      return null;
    }

    return new Error(provider.name + ' API key is required.');
  }

  function getLanguageName(code) {
    return LANGUAGE_NAMES[code] || code || DEFAULT_SETTINGS.targetLanguage;
  }

  function buildPrompt(text, targetLanguage) {
    const languageName = getLanguageName(targetLanguage);
    return 'Translate this text to ' + languageName + '. Preserve the original tone and context. Return only the translation without any explanations:\n\n' + text;
  }

  function buildChatCompletionBody(model, text, targetLanguage) {
    return {
      model,
      messages: [
        {
          role: 'user',
          content: buildPrompt(text, targetLanguage)
        }
      ],
      max_tokens: 2000,
      temperature: 0.1,
      top_p: 0.9
    };
  }

  function buildTranslationRequest(settings, text, targetLanguage) {
    const normalized = normalizeSettings(settings);
    const provider = getProvider(normalized.provider);
    const apiKey = getApiKey(normalized);
    const model = getEffectiveModel(normalized);
    const language = targetLanguage || normalized.targetLanguage;

    if (provider.id === 'google_translate') {
      const params = new URLSearchParams({
        client: 'gtx',
        sl: 'auto',
        tl: language,
        dt: 't',
        q: text
      });

      return {
        url: 'https://translate.googleapis.com/translate_a/single?' + params.toString(),
        options: {
          method: 'GET'
        }
      };
    }

    if (provider.id === 'gemini') {
      return {
        url: 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey),
        options: {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: buildPrompt(text, language)
                  }
                ]
              }
            ],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 2000,
              topP: 0.8,
              topK: 40
            }
          })
        }
      };
    }

    if (provider.id === 'openai') {
      return {
        url: 'https://api.openai.com/v1/chat/completions',
        options: {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + apiKey
          },
          body: JSON.stringify(buildChatCompletionBody(model, text, language))
        }
      };
    }

    return {
      url: 'https://openrouter.ai/api/v1/chat/completions',
      options: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + apiKey,
          'HTTP-Referer': 'https://telegram-translator.extension',
          'X-Title': 'Telegram Translator'
        },
        body: JSON.stringify(buildChatCompletionBody(model, text, language))
      }
    };
  }

  function parseProviderResponse(providerId, data) {
    const provider = getProvider(providerId);
    let translatedText = '';

    if (provider.id === 'google_translate') {
      if (data && Array.isArray(data[0])) {
        translatedText = data[0].map(function (sentence) {
          return Array.isArray(sentence) ? sentence[0] : '';
        }).join('');
      }
    } else if (provider.id === 'gemini') {
      translatedText = data
        && data.candidates
        && data.candidates[0]
        && data.candidates[0].content
        && data.candidates[0].content.parts
        && data.candidates[0].content.parts[0]
        && data.candidates[0].content.parts[0].text;
    } else {
      translatedText = data
        && data.choices
        && data.choices[0]
        && data.choices[0].message
        && data.choices[0].message.content;
    }

    if (typeof translatedText === 'string' && translatedText.trim()) {
      return translatedText.trim();
    }

    throw new Error('Unexpected response format from ' + provider.name + '.');
  }

  function normalizeProviderError(responseOrError, providerId) {
    const provider = getProvider(providerId);
    const status = responseOrError && (responseOrError.status || (responseOrError.response && responseOrError.response.status));

    if (status === 401 || status === 403) {
      if (provider.id === 'openai') {
        return new Error('Invalid or unauthorized OpenAI API key.');
      }
      if (provider.id === 'openrouter') {
        return new Error('Invalid or unauthorized OpenRouter API key.');
      }
      if (provider.id === 'gemini') {
        return new Error('Invalid or unauthorized Gemini API key.');
      }
    }

    if (status === 429) {
      return new Error(provider.name + ' quota or rate limit exceeded. Please try again later.');
    }

    if (status === 404) {
      if (provider.id === 'openrouter') {
        return new Error('OpenRouter model was not found or is unavailable.');
      }
      return new Error(provider.name + ' model was not found or is unavailable.');
    }

    if (status >= 500) {
      return new Error(provider.name + ' service is temporarily unavailable. Please try again later.');
    }

    if (responseOrError && responseOrError.message) {
      return new Error(responseOrError.message);
    }

    if (status) {
      return new Error(provider.name + ' request failed with status ' + status + '.');
    }

    return new Error(provider.name + ' request failed.');
  }

  return Object.freeze({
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
  });
});
