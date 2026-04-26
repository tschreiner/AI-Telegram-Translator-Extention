import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import registry from '../Telegram Translator/scripts/provider-registry.js';

function loadBackgroundWorker(initialStorage, fetchImpl, options = {}) {
  const storage = Object.assign({}, initialStorage);
  const setCalls = [];
  const removeCalls = [];
  let messageListener = null;
  let setCallCount = 0;
  const context = vm.createContext({
    console,
    fetch: fetchImpl,
    URLSearchParams,
    chrome: {
      storage: {
        sync: {
          async get(keys) {
            if (Array.isArray(keys)) {
              return keys.reduce((values, key) => {
                if (Object.prototype.hasOwnProperty.call(storage, key)) {
                  values[key] = storage[key];
                }

                return values;
              }, {});
            }

            if (typeof keys === 'string') {
              return Object.prototype.hasOwnProperty.call(storage, keys) ? { [keys]: storage[keys] } : {};
            }

            if (keys && typeof keys === 'object') {
              return Object.assign({}, keys, storage);
            }

            return Object.assign({}, storage);
          },
          async set(values) {
            setCallCount += 1;
            if (typeof options.failSetPredicate === 'function' && options.failSetPredicate(values, setCallCount)) {
              throw new Error('sync write failed');
            }

            setCalls.push(Object.assign({}, values));
            Object.assign(storage, values);
          },
          async remove(keys) {
            const keyList = Array.isArray(keys) ? keys : [keys];

            removeCalls.push(keyList.slice());

            for (const key of keyList) {
              delete storage[key];
            }
          }
        }
      },
      runtime: {
        onMessage: {
          addListener(listener) {
            messageListener = listener;
          }
        }
      }
    }
  });

  context.self = context;
  context.importScripts = (...scriptNames) => {
    for (const scriptName of scriptNames) {
      const source = readFileSync(new URL(`../Telegram Translator/scripts/${scriptName}`, import.meta.url), 'utf8');
      vm.runInContext(source, context, { filename: scriptName });
    }
  };

  const backgroundSource = readFileSync(new URL('../Telegram Translator/scripts/background.js', import.meta.url), 'utf8');
  vm.runInContext(backgroundSource, context, { filename: 'background.js' });

  return {
    context,
    storage,
    setCalls,
    removeCalls,
    sendMessage(request) {
      return new Promise((resolve) => {
        const asyncResponse = messageListener(request, {}, resolve);

        if (asyncResponse !== true) {
          resolve(undefined);
        }
      });
    }
  };
}

test('attaches registry to the approved global name', () => {
  assert.equal(globalThis.TranslatorProviderRegistry, registry);
});

test('exposes provider metadata using the downstream UI contract', () => {
  const googleTranslate = registry.getProvider('google_translate');
  assert.equal(googleTranslate.label, 'Google Translate');
  assert.equal(googleTranslate.requiresApiKey, false);
  assert.equal(googleTranslate.apiKeyStorageKey, '');
  assert.equal(googleTranslate.supportsCustomModel, false);
  assert.deepEqual(googleTranslate.models, []);

  for (const providerId of ['gemini', 'openai', 'openrouter']) {
    const provider = registry.getProvider(providerId);

    assert.equal(typeof provider.label, 'string');
    assert.equal(typeof provider.description, 'string');
    assert.equal(provider.requiresApiKey, true);
    assert.equal(typeof provider.apiKeyStorageKey, 'string');
    assert.equal(typeof provider.defaultModel, 'string');
    assert.equal(provider.supportsCustomModel, true);
    assert.ok(provider.models.length > 0);

    for (const model of provider.models) {
      assert.equal(typeof model.id, 'string');
      assert.equal(typeof model.label, 'string');
      assert.equal(typeof model.badge, 'string');
    }
  }

  assert.equal(registry.getProvider('gemini').label, 'Gemini');
  assert.equal(registry.getProvider('gemini').requiresApiKey, true);
  assert.equal(registry.getProvider('gemini').apiKeyStorageKey, 'geminiApiKey');
  assert.deepEqual(Object.keys(registry.getProvider('gemini').models[0]), ['id', 'label', 'badge']);
});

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

test('canonical provider settings win over stale legacy translationService', () => {
  const settings = registry.normalizeSettings({
    translationService: 'gemini_flash',
    provider: 'openai',
    model: 'gpt-4o-mini'
  });

  assert.equal(settings.provider, 'openai');
  assert.equal(settings.model, 'gpt-4o-mini');
});

test('background settings migration preserves legacy-only Gemini selection', async () => {
  const worker = loadBackgroundWorker({
    translationService: 'gemini_flash',
    geminiApiKey: 'AIza-example',
    targetLanguage: 'de'
  });

  const settings = await worker.context.getSettings();

  assert.equal(settings.provider, 'gemini');
  assert.equal(settings.model, 'gemini-2.5-flash-lite');
  assert.equal(settings.targetLanguage, 'de');
  assert.equal(worker.storage.provider, 'gemini');
  assert.equal(worker.storage.model, 'gemini-2.5-flash-lite');
});

test('background getSettings keeps normalized settings when sync migration write fails', async () => {
  const worker = loadBackgroundWorker(
    {
      translationService: 'gemini_flash',
      geminiApiKey: 'AIza-example',
      targetLanguage: 'de'
    },
    async () => ({
      ok: true,
      json: async () => ({})
    }),
    {
      failSetPredicate(values) {
        return Object.prototype.hasOwnProperty.call(values, 'provider');
      }
    }
  );

  const settings = await worker.context.getSettings();

  assert.equal(settings.provider, 'gemini');
  assert.equal(settings.model, 'gemini-2.5-flash-lite');
  assert.equal(settings.targetLanguage, 'de');
  assert.equal(worker.storage.translationService, 'gemini_flash');
  assert.equal(worker.storage.provider, undefined);
});

test('normalizes booleans, strings, API keys, and custom model values safely', () => {
  const settings = registry.normalizeSettings({
    provider: ' openai ',
    model: ' gpt-4o-mini ',
    targetLanguage: ' de ',
    openaiApiKey: ' sk-openai ',
    useCustomModel: 'false',
    customModel: ' gpt-custom-translation ',
    autoTranslateApiProviders: 'false'
  });

  assert.equal(settings.provider, 'openai');
  assert.equal(settings.model, 'gpt-4o-mini');
  assert.equal(settings.targetLanguage, 'de');
  assert.equal(settings.openaiApiKey, 'sk-openai');
  assert.equal(settings.useCustomModel, false);
  assert.equal(settings.customModel, 'gpt-custom-translation');
  assert.equal(settings.autoTranslateApiProviders, false);
});

test('invalid curated model normalizes to provider default model', () => {
  const settings = registry.normalizeSettings({
    provider: 'gemini',
    model: 'old-gemini-model'
  });

  assert.equal(settings.model, 'gemini-2.5-flash-lite');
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

test('resolves common language codes to readable names', () => {
  assert.equal(registry.getLanguageName('vi'), 'Vietnamese');
  assert.equal(registry.getLanguageName('id'), 'Indonesian');
  assert.equal(registry.getLanguageName('he'), 'Hebrew');
  assert.equal(registry.getLanguageName('iw'), 'Hebrew');
  assert.equal(registry.getLanguageName('zh-CN'), 'Chinese (Simplified)');
  assert.equal(registry.getLanguageName('zh-TW'), 'Chinese (Traditional)');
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

test('builds Google Translate request with encoded URL params', () => {
  const request = registry.buildTranslationRequest(
    registry.normalizeSettings({ provider: 'google_translate' }),
    'Hello world',
    'de'
  );
  const url = new URL(request.url);

  assert.equal(url.origin + url.pathname, 'https://translate.googleapis.com/translate_a/single');
  assert.equal(url.searchParams.get('client'), 'gtx');
  assert.equal(url.searchParams.get('sl'), 'auto');
  assert.equal(url.searchParams.get('tl'), 'de');
  assert.equal(url.searchParams.get('dt'), 't');
  assert.equal(url.searchParams.get('q'), 'Hello world');
  assert.equal(request.options.method, 'GET');
});

test('builds Gemini request with selected model and prompt body', () => {
  const settings = registry.normalizeSettings({
    provider: 'gemini',
    model: 'gemini-2.5-pro',
    geminiApiKey: ' AIza-example '
  });

  const request = registry.buildTranslationRequest(settings, 'Hello', 'vi');
  const body = JSON.parse(request.options.body);

  assert.equal(request.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent?key=AIza-example');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers['Content-Type'], 'application/json');
  assert.match(body.contents[0].parts[0].text, /Vietnamese/);
  assert.match(body.contents[0].parts[0].text, /Hello/);
});

test('builds OpenRouter request with headers and selected model body', () => {
  const settings = registry.normalizeSettings({
    provider: 'openrouter',
    model: 'qwen/qwen3-32b',
    openrouterApiKey: ' sk-or-example '
  });

  const request = registry.buildTranslationRequest(settings, 'Hello', 'id');
  const body = JSON.parse(request.options.body);

  assert.equal(request.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers.Authorization, 'Bearer sk-or-example');
  assert.equal(request.options.headers['HTTP-Referer'], 'https://telegram-translator.extension');
  assert.equal(request.options.headers['X-Title'], 'Telegram Translator');
  assert.equal(body.model, 'qwen/qwen3-32b');
  assert.match(body.messages[0].content, /Indonesian/);
});

test('builds chat completion request with custom model when enabled', () => {
  const settings = registry.normalizeSettings({
    provider: 'openai',
    model: 'gpt-4o-mini',
    openaiApiKey: 'sk-openai',
    useCustomModel: true,
    customModel: ' gpt-custom-translation '
  });

  const request = registry.buildTranslationRequest(settings, 'Hello', 'de');

  assert.equal(JSON.parse(request.options.body).model, 'gpt-custom-translation');
});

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

test('background test translation request returns success response shape', async () => {
  const worker = loadBackgroundWorker({}, async () => ({
    ok: true,
    async json() {
      return {
        choices: [
          {
            message: {
              content: 'Hallo, wie geht es dir?'
            }
          }
        ]
      };
    }
  }));

  const response = await worker.sendMessage({
    type: 'TEST_TRANSLATION_REQUEST',
    targetLanguage: 'de',
    settings: {
      provider: 'openai',
      model: 'gpt-4o-mini',
      openaiApiKey: 'sk-openai'
    }
  });

  assert.equal(response.type, 'TEST_TRANSLATION_RESPONSE');
  assert.equal(response.provider, 'openai');
  assert.equal(response.model, 'gpt-4o-mini');
  assert.equal(response.translatedText, 'Hallo, wie geht es dir?');
  assert.equal(response.success, true);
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
    registry.parseProviderResponse('google_translate', [[['Hallo', 'Hello']]]),
    'Hallo'
  );
});

test('normalizes common HTTP provider errors', () => {
  assert.equal(registry.normalizeProviderError({ status: 401 }, 'openai').message, 'Invalid or unauthorized OpenAI API key.');
  assert.equal(registry.normalizeProviderError({ status: 429 }, 'gemini').message, 'Gemini quota or rate limit exceeded. Please try again later.');
  assert.equal(registry.normalizeProviderError({ status: 404 }, 'openrouter').message, 'OpenRouter model was not found or is unavailable.');
  assert.equal(
    registry.normalizeProviderError(new TypeError('Failed to fetch'), 'openai').message,
    'Network error while contacting OpenAI.'
  );
});
