(function (root, factory) {
  const registry = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = registry;
  }

  root.TranslatorProviderRegistry = registry;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function createModel(id, label, badge) {
    return Object.freeze({ id, label, badge });
  }

  const PROVIDERS = Object.freeze({
    google_translate: Object.freeze({
      id: 'google_translate',
      label: 'Google Translate',
      description: 'Free public Google Translate endpoint.',
      requiresApiKey: false,
      apiKeyStorageKey: '',
      defaultModel: '',
      supportsCustomModel: false,
      models: Object.freeze([])
    }),
    gemini: Object.freeze({
      id: 'gemini',
      label: 'Gemini',
      description: 'Google Gemini models via the Gemini API.',
      requiresApiKey: true,
      apiKeyStorageKey: 'geminiApiKey',
      defaultModel: 'gemini-2.5-flash-lite',
      supportsCustomModel: true,
      models: Object.freeze([
        createModel('gemini-2.5-flash-lite', 'Gemini 2.5 Flash Lite', 'Fast'),
        createModel('gemini-2.5-flash', 'Gemini 2.5 Flash', 'Balanced'),
        createModel('gemini-2.5-pro', 'Gemini 2.5 Pro', 'Pro')
      ])
    }),
    openai: Object.freeze({
      id: 'openai',
      label: 'OpenAI',
      description: 'OpenAI chat completion models.',
      requiresApiKey: true,
      apiKeyStorageKey: 'openaiApiKey',
      defaultModel: 'gpt-4o-mini',
      supportsCustomModel: true,
      models: Object.freeze([
        createModel('gpt-4o-mini', 'GPT-4o mini', 'Fast'),
        createModel('gpt-4.1-mini', 'GPT-4.1 mini', 'Balanced'),
        createModel('gpt-5-mini', 'GPT-5 mini', 'Latest')
      ])
    }),
    openrouter: Object.freeze({
      id: 'openrouter',
      label: 'OpenRouter',
      description: 'OpenRouter-hosted models, including free and third-party options.',
      requiresApiKey: true,
      apiKeyStorageKey: 'openrouterApiKey',
      defaultModel: 'google/gemma-3-27b-it:free',
      supportsCustomModel: true,
      models: Object.freeze([
        createModel('google/gemma-3-27b-it:free', 'Gemma 3 27B IT', 'Free'),
        createModel('qwen/qwen3-32b', 'Qwen3 32B', 'Reasoning'),
        createModel('google/gemini-2.5-flash-lite', 'Gemini 2.5 Flash Lite', 'Fast'),
        createModel('openai/gpt-4o-mini', 'GPT-4o mini', 'OpenAI')
      ])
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
    af: 'Afrikaans',
    sq: 'Albanian',
    am: 'Amharic',
    ar: 'Arabic',
    hy: 'Armenian',
    az: 'Azerbaijani',
    eu: 'Basque',
    be: 'Belarusian',
    bn: 'Bengali',
    bs: 'Bosnian',
    bg: 'Bulgarian',
    ca: 'Catalan',
    ceb: 'Cebuano',
    ny: 'Chichewa',
    'zh-CN': 'Chinese (Simplified)',
    'zh-TW': 'Chinese (Traditional)',
    zh: 'Chinese (Simplified)',
    co: 'Corsican',
    hr: 'Croatian',
    cs: 'Czech',
    da: 'Danish',
    nl: 'Dutch',
    en: 'English',
    eo: 'Esperanto',
    et: 'Estonian',
    tl: 'Filipino',
    fi: 'Finnish',
    fr: 'French',
    fy: 'Frisian',
    gl: 'Galician',
    ka: 'Georgian',
    de: 'German',
    el: 'Greek',
    gu: 'Gujarati',
    ht: 'Haitian Creole',
    ha: 'Hausa',
    haw: 'Hawaiian',
    he: 'Hebrew',
    iw: 'Hebrew',
    hi: 'Hindi',
    hmn: 'Hmong',
    hu: 'Hungarian',
    is: 'Icelandic',
    ig: 'Igbo',
    id: 'Indonesian',
    ga: 'Irish',
    it: 'Italian',
    ja: 'Japanese',
    jw: 'Javanese',
    kn: 'Kannada',
    kk: 'Kazakh',
    km: 'Khmer',
    ko: 'Korean',
    ku: 'Kurdish',
    ky: 'Kyrgyz',
    lo: 'Lao',
    la: 'Latin',
    lv: 'Latvian',
    lt: 'Lithuanian',
    lb: 'Luxembourgish',
    mk: 'Macedonian',
    mg: 'Malagasy',
    ms: 'Malay',
    ml: 'Malayalam',
    mt: 'Maltese',
    mi: 'Maori',
    mr: 'Marathi',
    mn: 'Mongolian',
    my: 'Myanmar',
    ne: 'Nepali',
    no: 'Norwegian',
    ps: 'Pashto',
    fa: 'Persian',
    pl: 'Polish',
    pt: 'Portuguese',
    pa: 'Punjabi',
    ro: 'Romanian',
    ru: 'Russian',
    sm: 'Samoan',
    gd: 'Scots Gaelic',
    sr: 'Serbian',
    st: 'Sesotho',
    sn: 'Shona',
    sd: 'Sindhi',
    si: 'Sinhala',
    sk: 'Slovak',
    sl: 'Slovenian',
    so: 'Somali',
    es: 'Spanish',
    su: 'Sundanese',
    sw: 'Swahili',
    sv: 'Swedish',
    tg: 'Tajik',
    ta: 'Tamil',
    te: 'Telugu',
    th: 'Thai',
    tr: 'Turkish',
    uk: 'Ukrainian',
    ur: 'Urdu',
    uz: 'Uzbek',
    vi: 'Vietnamese',
    cy: 'Welsh',
    xh: 'Xhosa',
    yi: 'Yiddish',
    yo: 'Yoruba',
    zu: 'Zulu'
  });

  function getProvider(providerId) {
    return PROVIDERS[providerId] || PROVIDERS.google_translate;
  }

  function trimString(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function trimStringOrDefault(value, defaultValue) {
    const trimmed = trimString(value);
    return trimmed || defaultValue;
  }

  function providerHasModel(provider, modelId) {
    return provider.models.some(function (model) {
      return model.id === modelId;
    });
  }

  function normalizeSettings(rawSettings) {
    const raw = rawSettings && typeof rawSettings === 'object' ? rawSettings : {};
    const canonicalProvider = trimString(raw.provider);
    const legacyService = trimString(raw.translationService);
    const hasCanonicalProvider = Boolean(PROVIDERS[canonicalProvider]);
    const legacy = hasCanonicalProvider ? null : LEGACY_SERVICE_MAP[legacyService];
    const requestedProvider = hasCanonicalProvider ? canonicalProvider : (legacy ? legacy.provider : canonicalProvider);
    const provider = getProvider(requestedProvider).id;
    const providerConfig = getProvider(provider);
    const requestedModel = hasCanonicalProvider ? trimString(raw.model) : (legacy ? legacy.model : trimString(raw.model));
    const model = providerConfig.defaultModel
      ? (providerHasModel(providerConfig, requestedModel) ? requestedModel : providerConfig.defaultModel)
      : '';

    return Object.assign({}, DEFAULT_SETTINGS, raw, {
      provider,
      model,
      targetLanguage: trimStringOrDefault(raw.targetLanguage, DEFAULT_SETTINGS.targetLanguage),
      geminiApiKey: trimString(raw.geminiApiKey),
      openaiApiKey: trimString(raw.openaiApiKey),
      openrouterApiKey: trimString(raw.openrouterApiKey),
      useCustomModel: raw.useCustomModel === true,
      customModel: trimString(raw.customModel),
      autoTranslateApiProviders: raw.autoTranslateApiProviders === true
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

    if (providerHasModel(provider, selectedModel)) {
      return selectedModel;
    }

    return provider.defaultModel;
  }

  function getApiKey(settings) {
    const normalized = normalizeSettings(settings);
    const provider = getProvider(normalized.provider);

    if (!provider.requiresApiKey) {
      return '';
    }

    const apiKey = normalized[provider.apiKeyStorageKey];
    return typeof apiKey === 'string' ? apiKey.trim() : '';
  }

  function validateApiKey(settings) {
    const normalized = normalizeSettings(settings);
    const provider = getProvider(normalized.provider);

    if (!provider.requiresApiKey || getApiKey(normalized)) {
      return null;
    }

    return new Error(provider.label + ' API key is required.');
  }

  function getLanguageName(code) {
    const languageCode = trimStringOrDefault(code, DEFAULT_SETTINGS.targetLanguage);
    return LANGUAGE_NAMES[languageCode] || languageCode;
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
    const language = trimStringOrDefault(targetLanguage, normalized.targetLanguage);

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

    throw new Error('Unexpected response format from ' + provider.label + '.');
  }

  function normalizeProviderError(responseOrError, providerId) {
    const provider = getProvider(providerId);
    const status = responseOrError && (responseOrError.status || (responseOrError.response && responseOrError.response.status));
    const message = responseOrError && typeof responseOrError.message === 'string'
      ? responseOrError.message.trim()
      : '';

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
      return new Error(provider.label + ' quota or rate limit exceeded. Please try again later.');
    }

    if (status === 404) {
      if (provider.id === 'openrouter') {
        return new Error('OpenRouter model was not found or is unavailable.');
      }
      return new Error(provider.label + ' model was not found or is unavailable.');
    }

    if (status >= 500) {
      return new Error(provider.label + ' service is temporarily unavailable. Please try again later.');
    }

    if (
      responseOrError instanceof TypeError
      || /networkerror|failed to fetch|load failed|network request failed/i.test(message)
    ) {
      return new Error('Network error while contacting ' + provider.label + '.');
    }

    if (message) {
      return new Error(message);
    }

    if (status) {
      return new Error(provider.label + ' request failed with status ' + status + '.');
    }

    return new Error(provider.label + ' request failed.');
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
