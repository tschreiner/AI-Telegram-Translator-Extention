import assert from 'node:assert/strict';
import test from 'node:test';
import registry from '../Telegram Translator/scripts/provider-registry.js';

test('attaches registry to the approved global name', () => {
  assert.equal(globalThis.TranslatorProviderRegistry, registry);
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
    registry.parseProviderResponse('google_translate', [[['Hallo', 'Hello']]]),
    'Hallo'
  );
});

test('normalizes common HTTP provider errors', () => {
  assert.equal(registry.normalizeProviderError({ status: 401 }, 'openai').message, 'Invalid or unauthorized OpenAI API key.');
  assert.equal(registry.normalizeProviderError({ status: 429 }, 'gemini').message, 'Gemini quota or rate limit exceeded. Please try again later.');
  assert.equal(registry.normalizeProviderError({ status: 404 }, 'openrouter').message, 'OpenRouter model was not found or is unavailable.');
});
