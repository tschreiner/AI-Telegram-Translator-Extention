document.addEventListener('DOMContentLoaded', async () => {
    // --- START: DONATION LOGIC CONSTANTS ---
    const DONATION_THRESHOLD = 50; // Show alert after 50 translations
    const DONATION_COOLDOWN_DAYS = 7; // Remind again after 7 days
    // --- END: DONATION LOGIC CONSTANTS ---

    const registry = window.TranslatorProviderRegistry;

    // Get all UI elements
    const donationAlert = document.getElementById('donation-alert');
    const closeDonationAlert = document.getElementById('close-donation-alert');
    const serviceSelect = document.getElementById('service-select');
    const modelCard = document.getElementById('model-card');
    const modelSelect = document.getElementById('model-select');
    const customModelToggle = document.getElementById('custom-model-toggle');
    const customModelWrapper = document.getElementById('custom-model-wrapper');
    const customModelInput = document.getElementById('custom-model-input');
    const autoApiToggle = document.getElementById('auto-api-toggle');
    const saveButton = document.getElementById('save-button');
    const status = document.getElementById('status');
    const languageSearch = document.getElementById('language-search');
    const languageList = document.getElementById('language-list');
    const apiKeySection = document.getElementById('api-key-section');
    const apiKeyInput = document.getElementById('api-key-input');
    const toggleApiKey = document.getElementById('toggle-api-key');
    const testApiKey = document.getElementById('test-api-key');
    const langChips = document.querySelectorAll('.lang-chip');

    let selectedLanguage = 'en';
    let allLanguageOptions = Array.from(document.querySelectorAll('.language-option'));
    let persistedSettings = registry ? registry.normalizeSettings({}) : {};
    let customModelSaveTimeoutId = null;

    // Initialize UI animations
    setTimeout(() => {
        document.body.style.opacity = '1';
    }, 100);

    // Show status with beautiful animations
    const showStatus = (message, type = 'success') => {
        status.className = `status ${type} visible`;

        // Add appropriate icon
        const icon = type === 'success' ? '✅' : '❌';
        status.textContent = `${icon} ${message}`;

        // Auto-hide after 3 seconds
        setTimeout(() => {
            status.classList.remove('visible');
        }, 3000);
    };

    if (!registry) {
        showStatus('Provider registry failed to load', 'error');
        return;
    }

    const STORAGE_KEYS = Object.keys(registry.DEFAULT_SETTINGS).concat('translationService');
    const API_HELP_LINKS = {
        gemini: {
            label: 'Google AI Studio',
            url: 'https://aistudio.google.com/app/apikey',
            note: 'Gemini models from Google AI Studio.'
        },
        openai: {
            label: 'OpenAI Platform',
            url: 'https://platform.openai.com/api-keys',
            note: 'OpenAI chat completion models.'
        },
        openrouter: {
            label: 'OpenRouter',
            url: 'https://openrouter.ai/keys',
            note: 'OpenRouter-hosted free and third-party models.'
        }
    };

    const pickCanonicalSettings = (settings) => {
        const canonical = {};

        Object.keys(registry.DEFAULT_SETTINGS).forEach((key) => {
            canonical[key] = settings[key];
        });

        return canonical;
    };

    const getCompatibilityTranslationService = (settings) => {
        const normalized = registry.normalizeSettings(settings);
        const effectiveModel = registry.getEffectiveModel(normalized);

        if (normalized.provider === 'google_translate') {
            return 'google_translate';
        }

        if (normalized.provider === 'gemini') {
            return effectiveModel === 'gemini-2.5-pro' ? 'gemini_pro' : 'gemini_flash';
        }

        return 'mistral';
    };

    const buildStoragePayload = (settings) => {
        const canonicalSettings = pickCanonicalSettings(registry.normalizeSettings(settings));

        return Object.assign({}, canonicalSettings, {
            translationService: getCompatibilityTranslationService(canonicalSettings)
        });
    };

    const buildComparableStoragePayload = (rawSettings) => Object.assign(
        {},
        pickCanonicalSettings(registry.normalizeSettings(rawSettings)),
        {
            translationService: typeof rawSettings.translationService === 'string'
                ? rawSettings.translationService.trim()
                : ''
        }
    );

    const storagePayloadMatches = (left, right) => STORAGE_KEYS.every((key) => left[key] === right[key]);

    const getCurrentProvider = () => registry.getProvider(serviceSelect.value);

    const buildDraftSettings = ({ baseSettings = persistedSettings, preserveBlankApiKey = false } = {}) => {
        const provider = getCurrentProvider();
        const apiKeyValue = apiKeyInput.value.trim();
        const rawSettings = Object.assign({}, baseSettings, {
            provider: serviceSelect.value,
            model: modelSelect.value,
            useCustomModel: customModelToggle.checked,
            customModel: customModelInput.value,
            autoTranslateApiProviders: autoApiToggle.checked,
            targetLanguage: selectedLanguage
        });

        if (provider.requiresApiKey && (apiKeyValue || !preserveBlankApiKey)) {
            rawSettings[provider.apiKeyStorageKey] = apiKeyValue;
        }

        return registry.normalizeSettings(rawSettings);
    };

    const getCurrentSettings = (options) => buildDraftSettings(options);

    const applyPersistedApiKeys = (settings) => registry.normalizeSettings(Object.assign({}, settings, {
        geminiApiKey: persistedSettings.geminiApiKey,
        openaiApiKey: persistedSettings.openaiApiKey,
        openrouterApiKey: persistedSettings.openrouterApiKey
    }));

    const getAutosaveSettings = (draftSettings) => {
        const autosaveCandidate = applyPersistedApiKeys(draftSettings);

        if (registry.validateApiKey(autosaveCandidate) === null) {
            return autosaveCandidate;
        }

        return registry.normalizeSettings(Object.assign({}, persistedSettings, {
            targetLanguage: draftSettings.targetLanguage,
            autoTranslateApiProviders: draftSettings.autoTranslateApiProviders
        }));
    };

    const populateProviderOptions = () => {
        serviceSelect.innerHTML = '';

        Object.keys(registry.PROVIDERS).forEach((providerId) => {
            const provider = registry.getProvider(providerId);
            const option = document.createElement('option');
            const suffix = provider.requiresApiKey ? ' (API Key)' : ' (Free)';

            option.value = provider.id;
            option.textContent = `${provider.label}${suffix}`;
            serviceSelect.appendChild(option);
        });
    };

    const renderModelOptions = (settings) => {
        const provider = registry.getProvider(settings.provider);

        modelSelect.innerHTML = '';
        autoApiToggle.checked = settings.autoTranslateApiProviders === true;

        if (!provider.defaultModel) {
            modelCard.classList.add('hidden');
            customModelToggle.checked = false;
            customModelWrapper.classList.add('hidden');
            customModelInput.value = '';
            return;
        }

        modelCard.classList.remove('hidden');

        provider.models.forEach((model) => {
            const option = document.createElement('option');
            const badge = model.badge ? ` (${model.badge})` : '';

            option.value = model.id;
            option.textContent = `${model.label}${badge}`;
            modelSelect.appendChild(option);
        });

        modelSelect.value = settings.model || provider.defaultModel;
        customModelToggle.checked = provider.supportsCustomModel && settings.useCustomModel === true;
        customModelToggle.disabled = !provider.supportsCustomModel;
        customModelInput.value = settings.customModel || '';
        customModelInput.disabled = !provider.supportsCustomModel;
        customModelWrapper.classList.toggle(
            'hidden',
            !provider.supportsCustomModel || !customModelToggle.checked
        );
    };

    const updateApiKeyBorder = () => {
        const provider = getCurrentProvider();

        if (!provider.requiresApiKey) {
            apiKeyInput.style.borderColor = '#f59e0b';
            return true;
        }

        if (apiKeyInput.value.trim()) {
            apiKeyInput.style.borderColor = '#10b981';
            return true;
        }

        apiKeyInput.style.borderColor = '#f59e0b';
        return false;
    };

    const toggleApiKeySection = (settings) => {
        const provider = registry.getProvider(settings.provider);

        if (!provider.requiresApiKey) {
            apiKeySection.style.maxHeight = '0';
            apiKeySection.style.opacity = '0';
            apiKeyInput.value = '';
            setTimeout(() => {
                if (!getCurrentProvider().requiresApiKey) {
                    apiKeySection.classList.add('hidden');
                }
            }, 300);
            return;
        }

        const help = API_HELP_LINKS[provider.id];
        const selectedModel = provider.models.find((model) => model.id === settings.model);
        const badge = selectedModel && selectedModel.badge ? selectedModel.badge : 'API Key';

        apiKeySection.classList.remove('hidden');
        document.querySelector('.api-key-section .form-label').innerHTML = `
            🔑 ${provider.label} API Key
            <span class="feature-badge">${badge}</span>
        `;
        document.querySelector('.api-info').innerHTML = `
            ℹ️ Get your API key from
            <a href="${help.url}" target="_blank">${help.label}</a>
            <br>
            <span style="color: #059669; font-weight: 600;">${help.note}</span>
        `;
        apiKeyInput.placeholder = `Enter your ${provider.label} API key...`;
        apiKeyInput.value = settings[provider.apiKeyStorageKey] || '';
        updateApiKeyBorder();

        setTimeout(() => {
            apiKeySection.style.maxHeight = '320px';
            apiKeySection.style.opacity = '1';
        }, 50);
    };

    const renderSettings = (settings) => {
        const normalized = registry.normalizeSettings(settings);

        selectedLanguage = normalized.targetLanguage;
        serviceSelect.value = normalized.provider;
        updateLanguageSelection(selectedLanguage);
        renderModelOptions(normalized);
        toggleApiKeySection(normalized);
    };

    const persistSettings = async (settings) => {
        const storagePayload = buildStoragePayload(settings);

        await chrome.storage.sync.set(storagePayload);
        persistedSettings = pickCanonicalSettings(storagePayload);
        return persistedSettings;
    };

    // Toggle API key visibility
    toggleApiKey.addEventListener('click', () => {
        if (apiKeyInput.type === 'password') {
            apiKeyInput.type = 'text';
            toggleApiKey.textContent = '🙈';
            toggleApiKey.style.transform = 'translateY(-50%) scale(1.1)';
        } else {
            apiKeyInput.type = 'password';
            toggleApiKey.textContent = '👁️';
            toggleApiKey.style.transform = 'translateY(-50%) scale(1)';
        }
    });

    // Load saved settings
    const loadSettings = async () => {
        try {
            const rawSettings = await chrome.storage.sync.get(STORAGE_KEYS);
            const settings = registry.normalizeSettings(rawSettings);
            const normalizedStoragePayload = buildStoragePayload(settings);

            persistedSettings = pickCanonicalSettings(settings);
            renderSettings(settings);

            if (!storagePayloadMatches(
                buildComparableStoragePayload(rawSettings),
                normalizedStoragePayload
            )) {
                await chrome.storage.sync.set(normalizedStoragePayload);
            }
        } catch (error) {
            console.error('Error loading settings:', error);
            showStatus('Error loading settings', 'error');
        }
    };

    // --- START: NEW FUNCTION TO HANDLE DONATION ALERT ---
    const checkAndShowDonationAlert = async () => {
        try {
            const { translationCount = 0, lastDonationAlertTimestamp = 0 } = await chrome.storage.sync.get(['translationCount', 'lastDonationAlertTimestamp']);

            const cooldownPeriod = DONATION_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
            const isCooldownOver = (Date.now() - lastDonationAlertTimestamp) > cooldownPeriod;

            console.log(`Translations: ${translationCount}, Cooldown Over: ${isCooldownOver}`);

            if (translationCount > DONATION_THRESHOLD && isCooldownOver) {
                donationAlert.classList.remove('hidden');
            }
        } catch (e) {
            console.error("Error checking donation status", e);
        }
    };

    closeDonationAlert.addEventListener('click', () => {
        donationAlert.classList.add('hidden');
        // Store the current time so we don't show the alert again for a while
        chrome.storage.sync.set({ lastDonationAlertTimestamp: Date.now() });
        console.log("Donation alert dismissed. Will remind later.");
    });

    // Save settings
    const saveSettings = async ({ requireKey = false, showErrors = false } = {}) => {
        try {
            if (customModelSaveTimeoutId) {
                clearTimeout(customModelSaveTimeoutId);
                customModelSaveTimeoutId = null;
            }

            const draftSettings = getCurrentSettings({ preserveBlankApiKey: !requireKey });
            const apiKeyError = requireKey ? registry.validateApiKey(draftSettings) : null;

            if (apiKeyError) {
                if (showErrors) {
                    showStatus(apiKeyError.message, 'error');
                    apiKeyInput.focus();
                    apiKeyInput.style.borderColor = '#ef4444';
                }
                return { success: false, errorShown: showErrors };
            }

            const settingsToPersist = requireKey ? draftSettings : getAutosaveSettings(draftSettings);
            await persistSettings(settingsToPersist);
            return { success: true, errorShown: false };
        } catch (error) {
            console.error('Error saving settings:', error);
            if (showErrors) {
                showStatus('Error saving settings', 'error');
            }
            return { success: false, errorShown: showErrors };
        }
    };

    const flushPendingCustomModelSave = async () => {
        if (customModelSaveTimeoutId) {
            clearTimeout(customModelSaveTimeoutId);
            customModelSaveTimeoutId = null;
            await saveSettings({ requireKey: false, showErrors: false });
        }
    };

    const scheduleCustomModelSave = () => {
        if (customModelSaveTimeoutId) {
            clearTimeout(customModelSaveTimeoutId);
        }

        customModelSaveTimeoutId = setTimeout(async () => {
            customModelSaveTimeoutId = null;
            await saveSettings({ requireKey: false, showErrors: false });
        }, 400);
    };

    // Update language selection in UI
    function updateLanguageSelection(langCode) {
        selectedLanguage = langCode;

        // Update chips
        langChips.forEach(chip => {
            if (chip.dataset.lang === langCode) {
                chip.classList.add('active');
            } else {
                chip.classList.remove('active');
            }
        });

        // Update language list
        allLanguageOptions.forEach(option => {
            if (option.dataset.value === langCode) {
                option.classList.add('selected');
                // Scroll to selected option
                option.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            } else {
                option.classList.remove('selected');
            }
        });
    }

    // Filter languages based on search
    const filterLanguages = (searchTerm) => {
        const filtered = allLanguageOptions.filter(option => {
            const text = option.textContent.toLowerCase();
            const value = option.dataset.value.toLowerCase();
            return text.includes(searchTerm.toLowerCase()) || value.includes(searchTerm.toLowerCase());
        });

        // Hide all options first
        allLanguageOptions.forEach(option => {
            option.style.display = 'none';
        });

        // Show filtered options with animation
        filtered.forEach((option, index) => {
            option.style.display = 'block';
            option.style.animationDelay = `${index * 20}ms`;
            option.style.animation = 'slideUp 0.3s ease-out forwards';
        });

        // Show "no results" if empty
        if (filtered.length === 0) {
            languageList.innerHTML = '<div class="language-option" style="color: #9ca3af; font-style: italic;">No languages found</div>';
        } else if (searchTerm === '') {
            // Reset to original
            languageList.innerHTML = '';
            allLanguageOptions.forEach(option => {
                languageList.appendChild(option);
                option.style.display = 'block';
            });
        }
    };

    const sendTestTranslationRequest = (settings) => new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({
            type: 'TEST_TRANSLATION_REQUEST',
            settings,
            targetLanguage: 'de'
        }, (response) => {
            if (chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
                return;
            }

            resolve(response);
        });
    });

    // Event Listeners

    // Provider selection
    serviceSelect.addEventListener('change', async () => {
        await flushPendingCustomModelSave();

        const provider = getCurrentProvider();
        const settings = registry.normalizeSettings(Object.assign({}, persistedSettings, {
            provider: provider.id
        }));

        renderSettings(settings);

        // Visual feedback
        serviceSelect.style.transform = 'scale(1.02)';
        setTimeout(() => {
            serviceSelect.style.transform = 'scale(1)';
        }, 200);

        const providerSaved = await saveSettings({ requireKey: false, showErrors: false });

        if (provider.id === 'google_translate') {
            if (providerSaved.success) {
                showStatus('Switched to Google Translate! 🚀');
            } else {
                showStatus('Failed to update provider settings', 'error');
            }
            return;
        }

        if (providerSaved.success) {
            showStatus(`Enter or test your ${provider.label} API key before saving.`);
        } else {
            showStatus('Failed to update provider settings', 'error');
        }
    });

    modelSelect.addEventListener('change', async () => {
        await flushPendingCustomModelSave();
        const settings = getCurrentSettings();
        renderModelOptions(settings);
        toggleApiKeySection(settings);
        await saveSettings({ requireKey: false, showErrors: false });
    });

    customModelToggle.addEventListener('change', async () => {
        customModelWrapper.classList.toggle('hidden', !customModelToggle.checked);
        await saveSettings({ requireKey: false, showErrors: false });
    });

    customModelInput.addEventListener('input', () => {
        scheduleCustomModelSave();
    });

    autoApiToggle.addEventListener('change', async () => {
        await saveSettings({ requireKey: false, showErrors: false });
    });

    // Language search
    languageSearch.addEventListener('input', (e) => {
        const searchTerm = e.target.value.trim();
        filterLanguages(searchTerm);
    });

    // Language chips
    langChips.forEach(chip => {
        chip.addEventListener('click', async () => {
            const langCode = chip.dataset.lang;
            updateLanguageSelection(langCode);

            // Visual feedback
            chip.style.transform = 'scale(1.1)';
            setTimeout(() => {
                chip.style.transform = 'scale(1)';
            }, 200);

            if ((await saveSettings({ requireKey: false, showErrors: false })).success) {
                const langName = chip.textContent;
                showStatus(`Language set to ${langName}! 🌍`);
            }
        });
    });

    // Language list options
    languageList.addEventListener('click', async (e) => {
        if (e.target.classList.contains('language-option')) {
            const langCode = e.target.dataset.value;
            if (langCode) {
                updateLanguageSelection(langCode);

                // Visual feedback
                e.target.style.transform = 'scale(1.02)';
                setTimeout(() => {
                    e.target.style.transform = 'scale(1)';
                }, 200);

                if ((await saveSettings({ requireKey: false, showErrors: false })).success) {
                    const langName = e.target.textContent;
                    showStatus(`Language updated to ${langName}! 🎯`);
                }
            }
        }
    });

    customModelInput.addEventListener('blur', async () => {
        await flushPendingCustomModelSave();
    });

    customModelInput.addEventListener('change', async () => {
        await flushPendingCustomModelSave();
    });

    // API key validation
    apiKeyInput.addEventListener('input', () => {
        updateApiKeyBorder();
    });

    // API key testing
    testApiKey.addEventListener('click', async () => {
        const settings = getCurrentSettings({ preserveBlankApiKey: false });
        const apiKeyError = registry.validateApiKey(settings);

        if (apiKeyError) {
            showStatus(apiKeyError.message, 'error');
            apiKeyInput.focus();
            apiKeyInput.style.borderColor = '#ef4444';
            return;
        }

        // UI feedback
        testApiKey.disabled = true;
        testApiKey.innerHTML = '🔄 Testing API Key...';
        testApiKey.style.background = 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)';

        try {
            const response = await sendTestTranslationRequest(settings);

            if (response && response.success && response.translatedText) {
                showStatus(`Test passed: ${response.translatedText}`);
                apiKeyInput.style.borderColor = '#10b981';
                testApiKey.style.background = 'linear-gradient(135deg, #10b981 0%, #059669 100%)';
            } else {
                showStatus((response && response.error) || 'API test failed', 'error');
                apiKeyInput.style.borderColor = '#ef4444';
            }
        } catch (error) {
            console.error('API key test failed:', error);
            showStatus(error.message || 'API test failed', 'error');
            apiKeyInput.style.borderColor = '#ef4444';
        } finally {
            testApiKey.disabled = false;
            testApiKey.innerHTML = '🧪 Test API Key';
            testApiKey.style.background = 'linear-gradient(135deg, #10b981 0%, #059669 100%)';
        }
    });

    // Save button
    saveButton.addEventListener('click', async () => {
        // Visual feedback
        saveButton.style.transform = 'scale(0.98)';
        saveButton.innerHTML = '💾 Saving...';

        const saveResult = await saveSettings({ requireKey: true, showErrors: true });

        if (saveResult.success) {
            showStatus('Settings saved successfully! 🎉');
            saveButton.innerHTML = '✅ Saved!';
            setTimeout(() => {
                saveButton.innerHTML = '💾 Save Settings';
            }, 1500);
        } else {
            if (!saveResult.errorShown) {
                showStatus('Failed to save settings 😞', 'error');
            }
            saveButton.innerHTML = '❌ Error';
            setTimeout(() => {
                saveButton.innerHTML = '💾 Save Settings';
            }, 1500);
        }

        setTimeout(() => {
            saveButton.style.transform = 'scale(1)';
        }, 200);
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        // Ctrl/Cmd + S to save
        if ((e.ctrlKey || e.metaKey) && e.key === 's') {
            e.preventDefault();
            saveButton.click();
        }

        // Ctrl/Cmd + F to focus search
        if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
            e.preventDefault();
            languageSearch.focus();
        }

        // Escape to clear search
        if (e.key === 'Escape') {
            languageSearch.value = '';
            filterLanguages('');
            languageSearch.blur();
        }
    });

    // Add hover effects for better interactivity
    const addHoverEffects = () => {
        // Cards hover effect
        document.querySelectorAll('.card').forEach(card => {
            card.addEventListener('mouseenter', () => {
                card.style.transform = 'translateY(-2px)';
            });
            card.addEventListener('mouseleave', () => {
                card.style.transform = 'translateY(0)';
            });
        });

        // Language options hover
        allLanguageOptions.forEach(option => {
            option.addEventListener('mouseenter', () => {
                if (!option.classList.contains('selected')) {
                    option.style.background = 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)';
                }
            });
            option.addEventListener('mouseleave', () => {
                if (!option.classList.contains('selected')) {
                    option.style.background = '';
                }
            });
        });
    };

    // Initialize
    populateProviderOptions();
    await loadSettings();
    await checkAndShowDonationAlert(); // Call the new function
    addHoverEffects();

    // Welcome animation
    setTimeout(() => {
        showStatus('Welcome to Telegram Translator! 🌟');
    }, 500);
});
