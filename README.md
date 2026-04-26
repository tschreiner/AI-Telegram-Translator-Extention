# 🤖 Telegram AI Translator - Chrome Extension

A powerful, feature-rich Chrome extension that provides instant, AI-powered translations directly within the Telegram Web interface. It supports Google Translate plus modern provider-based API options for Gemini, OpenAI, and OpenRouter.

---

### ✨ Live Demo



![Demo GIF showing the extension in action: popup settings, translate button appearing, and translation block showing up](demo.gif)

---

### 🚀 Key Features

*   **Multi-API Support:** Choose your preferred translation engine:
    *   🔤 **Google Translate:** Fast, free, and automatic translations.
    *   ✨ **Gemini:** Recommended Gemini 2.5 models are built in, and you can also enter custom model IDs.
    *   🤖 **OpenAI:** Recommended GPT mini models are built in, and you can also enter custom model IDs.
    *   🌐 **OpenRouter:** Curated low-cost and free options are built in, and you can also enter custom model IDs.
*   **Smart UI:**
    *   **Auto-translation** for Google Translate out of the box.
    *   **Optional auto-translation for API providers** when you enable the popup toggle.
    *   **Click-to-Translate** buttons for API-based services when you want tighter cost control.
*   **Polished Interface:** A beautiful and intuitive popup for managing settings.
*   **Customizable:** Select from over 100 target languages.
*   **Secure:** API keys are stored securely using `chrome.storage.sync`.
*   **Real API Testing:** Test the selected provider and model directly from the popup before saving.
*   **Error Handling:** Clear error messages for invalid API keys or network issues.

---

### 📥 How to Install

1.  **Download:** Download this repository as a ZIP file and extract it to a local folder.
2.  **Open Chrome Extensions:** Open Chrome and navigate to `chrome://extensions`.
3.  **Enable Developer Mode:** Turn on the "Developer mode" toggle in the top-right corner.
4.  **Load Unpacked:** Click on "Load unpacked" and select the folder where you extracted the files.
5.  **Done!** The Telegram Translator extension is now installed. Pin it to your toolbar for easy access.

---

### ⚙️ How to Use

1.  **Open Telegram Web:** Navigate to [web.telegram.org](https://web.telegram.org/).
2.  **Set Your Language:** Click the extension icon in your toolbar.
3.  **Choose a Provider:** Select Google Translate, Gemini, OpenAI, or OpenRouter from the dropdown.
    *   If you choose Gemini, OpenAI, or OpenRouter, enter the matching API key in the provided field.
    *   Pick one of the recommended models or provide a custom model ID if your provider supports it.
4.  **Select Target Language:** Choose the language you want messages to be translated into.
5.  **Test Your Setup:** Use the built-in test action to verify the selected provider and model with a real API request.
6.  **Save Settings:** Click "Save Settings". Google Translate auto-translates by default, and API providers can either show a translate button or auto-translate if you enable that option.

---

### ❤️ Support The Project

If you find this tool useful and want to support its development, please consider:

<a href="https://www.paypal.com/paypalme/itkcartoons" target="_blank">
<img src="https://img.shields.io/badge/Donate-PayPal-blue.svg?logo=paypal&style=for-the-badge" alt="Donate with PayPal">
</a>


---

### 🛠️ Tech Stack

*   **Core:** JavaScript (ES6+), HTML5, CSS3
*   **APIs:** Chrome Extension Manifest V3, `chrome.storage` API
*   **Translation Services:** Google Translate (via public API), Google Gemini API, OpenAI API, OpenRouter API
*   **Tools:** Git, Visual Studio Code

---

### 📄 License

This project is licensed under the **MIT License**. See the [LICENSE](LICENSE) file for details.
