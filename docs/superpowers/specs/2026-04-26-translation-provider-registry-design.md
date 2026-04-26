# Translation Provider Registry Modernization Design

## Context

The Chrome extension currently supports Google Translate plus several hard-coded AI service modes: Gemini 2.0 Flash, Gemini 2.5 Pro, and Mistral via OpenRouter. Those modes are wired directly through the popup, content script, and background worker. The API test logic is also provider-specific and tied to old model assumptions, which makes it brittle.

We will modernize the extension around a central provider/model registry. The approved provider set is:

- Google Translate
- Gemini
- OpenAI
- OpenRouter

Mistral will no longer appear as a standalone provider. Users who want Mistral models can use OpenRouter with a curated or custom model ID.

## Goals

- Replace hard-coded service branches with a provider/model registry shared by popup and background logic.
- Offer 2-4 recommended translation-friendly models per AI provider.
- Add a custom model ID field for Gemini, OpenAI, and OpenRouter.
- Add OpenAI as a first-class provider.
- Keep OpenRouter as a first-class provider.
- Fix the `Test API` flow so it sends a real small translation request with the selected provider and model.
- Add optional auto-translation for paid/API providers, disabled by default.
- Migrate existing saved settings where possible.
- Keep Google Translate as the zero-key, no-model fallback provider.

## Non-Goals

- Runtime model discovery from provider APIs.
- A full build system or framework migration.
- A large visual redesign of the popup.
- Automatic quality scoring between models.
- Removing Google Translate.

## Model Shortlist

The model recommendations were selected for translation-oriented cost/benefit as of 2026-04-26, using current official provider and model pages.

### Google Translate

- No model picker.
- Default free provider for automatic translation.

### Gemini

- `gemini-2.5-flash-lite` as the default budget model.
- `gemini-2.5-flash` as the balanced model.
- `gemini-2.5-pro` as the premium model for difficult or nuanced text.

### OpenAI

- `gpt-4o-mini` as the default budget model.
- `gpt-4.1-mini` as the higher-precision mid-tier model.
- `gpt-5-mini` as the modern premium-small model.

### OpenRouter

- `google/gemma-3-27b-it:free` as a free starter option.
- `qwen/qwen3-32b` as a low-cost strong general option.
- `google/gemini-2.5-flash-lite` as a budget Google-backed option.
- `openai/gpt-4o-mini` as a budget OpenAI-backed option.

## Architecture

Add a central provider/model registry module that describes each provider in one place. The registry should expose enough data and helper functions for both UI rendering and background translation calls.

Each provider entry should include:

- Stable provider ID.
- Display label and short description.
- Whether an API key is required.
- Storage key for the API key, when applicable.
- Recommended model list.
- Default model ID.
- Whether custom model IDs are supported.
- Request builder for a translation request.
- Response parser for a provider response.
- Error normalizer for provider-specific failures.

The background worker should select the effective model from:

1. The custom model ID when custom mode is enabled and non-empty.
2. The saved curated model ID.
3. The provider default model.

The popup should use the same registry to render provider options, model options, API-key guidance, and custom-model behavior.

## Storage Design

The new canonical settings should be:

- `provider`: one of `google_translate`, `gemini`, `openai`, `openrouter`.
- `model`: selected curated model ID for the provider.
- `useCustomModel`: boolean.
- `customModel`: custom model ID string.
- `autoTranslateApiProviders`: boolean, default `false`.
- `targetLanguage`: existing target language setting.
- `geminiApiKey`: existing Gemini API key.
- `openaiApiKey`: new OpenAI API key.
- `openrouterApiKey`: existing OpenRouter API key.

Legacy settings should be migrated on popup load and background access:

- `translationService: google_translate` maps to `provider: google_translate`.
- `translationService: gemini_flash` maps to `provider: gemini`, `model: gemini-2.5-flash-lite`.
- `translationService: gemini_pro` maps to `provider: gemini`, `model: gemini-2.5-pro`.
- `translationService: mistral` maps to `provider: openrouter`, `model: google/gemma-3-27b-it:free`.

The old `translationService` key may remain for compatibility during the migration, but new code should read and write the canonical settings.

## Popup UX

The popup should keep the current basic flow while making provider and model selection clearer:

- Provider select: Google Translate, Gemini, OpenAI, OpenRouter.
- Model select: shown only for Gemini, OpenAI, and OpenRouter.
- Custom model toggle: shown only for Gemini, OpenAI, and OpenRouter.
- Custom model text field: enabled only when the toggle is on.
- API key section: shown for Gemini, OpenAI, and OpenRouter.
- Test API button: shown for Gemini, OpenAI, and OpenRouter.
- Auto-translate paid providers toggle: shown for Gemini, OpenAI, and OpenRouter, default off.

The test button should use the currently selected provider and effective model, send a small translation request such as translating `Hello, how are you?` to German, and show either the translated output or a concise error.

## Content Script Behavior

The content script should continue to own Telegram DOM observation and insertion only. It should not know provider API details.

For each message:

- If provider is Google Translate, auto-translate as before.
- If provider is Gemini, OpenAI, or OpenRouter and `autoTranslateApiProviders` is `true`, auto-translate.
- If provider is Gemini, OpenAI, or OpenRouter and `autoTranslateApiProviders` is `false`, show a translate button.

The translate button label can use the provider name and effective model label when available.

## Background Translation Flow

The background worker should receive translation requests in the current shape and resolve settings internally.

Flow:

1. Load canonical settings with migration fallback.
2. Resolve provider and effective model.
3. Validate required API key.
4. Build provider-specific request body and endpoint through the registry.
5. Send request.
6. Parse provider response through the registry.
7. Return the existing `TRANSLATE_RESPONSE` shape on success.
8. Return the existing `TRANSLATE_ERROR` shape with a normalized message on failure.

The test API flow should call the same translation path with a test payload and return a popup-friendly result.

## Error Handling

Errors should be normalized into concise user-facing categories:

- Missing API key.
- Invalid API key or access denied.
- Rate limit or quota exceeded.
- Model not found or unavailable.
- Empty or malformed provider response.
- Network error.
- Unknown provider error with HTTP status when available.

In Telegram message bubbles, errors should stay short. In the popup test result, errors can include provider and model context.

## Manifest And Permissions

The manifest needs to include OpenAI host permissions:

- `https://api.openai.com/*`

Existing permissions for Telegram Web, Google Translate, Gemini, and OpenRouter should remain.

The icon path inconsistency for the 32px action icon should be fixed while touching the manifest, because `assets/icon32.png` exists and the current action icon points to `assets.png`.

## Verification

Because the project currently has no test framework, add a minimal Node-based verification script or small pure-function tests for the new core logic. The tests should cover:

- Registry lookup and default model resolution.
- Custom model override behavior.
- Legacy setting migration.
- API-key requirement checks.
- Provider response parsing with representative sample responses.
- Test request uses the selected effective model.

Manual or browser-assisted verification should cover:

- Popup fields change correctly for each provider.
- Custom model field overrides curated selection.
- Auto-translate toggle changes content-script behavior.
- Test API sends a real translation request for the selected model.
- OpenAI host permission is present.
- Existing saved legacy settings migrate to usable new settings.

## Approved Design Decisions

- Use the provider/model registry approach.
- Keep the curated model shortlist compact at 2-4 models per AI provider.
- Include a custom model free-text field.
- Add optional auto-translation for API providers, disabled by default.
- Remove Mistral as a standalone provider.
- Make `Test API` perform a real translation request with the selected provider and effective model.
