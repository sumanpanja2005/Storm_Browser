# STORM Browser

**Your Web. Your Way.** — A modern, privacy-focused web browser built for Windows desktop (Electron + React) and Android mobile (Kotlin + WebView).

Current version: **v0.1.1**

## Main Features

### Desktop (Windows)
- **Native Chromium Tabs**: Each tab runs inside an isolated Electron `WebContentsView` with `contextIsolation`, `sandbox`, strict `http:`/`https:` scheme filtering, and no preload attached to remote pages.
- **Out-of-the-Box Web Search**: Works immediately without API keys by opening searches in your chosen default search engine (**Google**, **DuckDuckGo**, or **Brave Search**), configurable under **Settings**.
- **Optional Native Search API**: Supports main-process-only Brave Search, Serper, or legacy Google Custom Search API credentials via `.env`, with automatic fallback to browser search if a provider fails.
- **Keyboard Shortcuts**: Full navigation across both the browser shell and live web pages (`Ctrl+T`, `Ctrl+W`, `Ctrl+R`, `F5`, `Ctrl+L`, `Ctrl+Tab`, `Ctrl+Shift+Tab`, `Alt+Left`, `Alt+Right`, `Ctrl+F`, `Ctrl++`, `Ctrl+-`, `Ctrl+0`).
- **Tab & Page Controls**: Middle-click to close tabs, full title/URL hover tooltips, native right-click context menu (Back, Forward, Reload, Open Link in New Tab, Copy Link), per-tab zoom factor, and native Find-in-Page bar with match count.
- **Friendly Error & Offline States**: Distinguishes offline, DNS, timeout, SSL, invalid URL, and connection errors with Retry and Back to Home actions.

### Android
- Native Kotlin app (`com.stormbrowser.mobile`, Android 8.0+ / API 26+) using hardened `WebView` settings (`usesCleartextTraffic="false"`, disabled file/content access, no mixed content), multi-tab switcher sheet, quick access shortcuts, and Google Search fallback.

## Technology Stack

- **Desktop**: Electron, React 19, Vite 6, Tailwind CSS v4, Lucide React
- **Android**: Kotlin, AndroidX, Material Components, ViewBinding, Android `WebView` (Gradle 8.10.2, JDK 17)
- **CI/CD**: GitHub Actions (Windows releases, Android APK releases, GitHub Pages landing page)

## Prerequisites

- **Desktop**: Node.js (v22 recommended, matching CI) and `npm`
- **Android**: JDK 17, Gradle 8.10.2+, and Android SDK (`compileSdk = 35`, `minSdk = 26`)

## Installation

```bash
npm install
```

Or for reproducible installs matching the lockfile:

```bash
npm ci
```

## Environment Variable Configuration (Optional)

STORM Browser works out of the box without any `.env` file. To enable native STORM search results inside the desktop UI during development or builds, copy `.env.example` to `.env` and configure one provider (main process only — never exposed to renderer code):

```env
STORM_SEARCH_PROVIDER=brave
STORM_BRAVE_API_KEY=your_api_key
```

Supported variables documented in `.env.example`:
- `STORM_SEARCH_PROVIDER` (`brave`, `serper`, or legacy `google-cse`)
- `STORM_BRAVE_API_KEY`
- `STORM_SERPER_API_KEY`
- `STORM_GOOGLE_API_KEY`
- `STORM_GOOGLE_CSE_ID`

Do not commit real API keys or `.env`.

## Development Commands

Run the Vite dev server and Electron desktop app together:

```bash
npm run dev
```

Or individually:

```bash
npm run dev:vite
npm run dev:electron
```

Run the built desktop app locally:

```bash
npm start
```

## Desktop Production Build

Build only the frontend bundle:

```bash
npm run build
```

Package Windows x64 NSIS installer and portable executable into `release/`:

```bash
npm run dist:win
```

## Android Build Instructions

From the `android/` directory:

```bash
gradle assembleRelease --no-daemon
```

The generated APK is written to `android/app/build/outputs/apk/release/app-release.apk`. Preview release builds currently use debug signing until a dedicated release keystore secret is configured.

## GitHub Release Process

Both desktop and Android release workflows trigger automatically on version tags matching `v*`:

1. Update version metadata:
   - `package.json` (`version`)
   - `android/app/build.gradle.kts` (`versionCode`, `versionName`)
   - `docs/index.html` fallback download URLs (the landing page also auto-fetches `releases/latest` via GitHub API)
2. Commit changes and push a matching tag:

```bash
git add .
git commit -m "chore: release v0.1.1"
git tag v0.1.1
git push origin main --tags
```

- `.github/workflows/release.yml` runs `npm run dist:win:publish` on Windows to publish the NSIS installer and portable EXE.
- `.github/workflows/android-release.yml` builds the Android APK, dynamically names it `STORM-Browser-<version>-android.apk`, and attaches it to the matching GitHub release tag.
- `.github/workflows/pages.yml` deploys `docs/` to GitHub Pages.
