# EchoRoute

[![Expo SDK](https://img.shields.io/badge/Expo%20SDK-54.0.0-blue)](https://expo.dev)  
[![React Native](https://img.shields.io/badge/React%20Native-0.73.5-green)](https://reactnative.dev)  
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow)](LICENSE)

---

## 📖 Overview

**EchoRoute** is a lightweight, cross‑platform React Native application built with **Expo SDK 54** that captures high‑fidelity audio, lets users drop temporal markers during a recording session, and stores the sessions locally for later playback and analysis.  It is aimed at field researchers, journalists, and anyone who needs context‑rich audio recordings without relying on network connectivity.

---

## ✨ Core Features

| Feature | Description |
|---------|-------------|
| **One‑tap recording** | Press the circular button to start/stop recording. The button changes colour (primary → danger) and a subtle shadow indicates the active state. |
| **Marker insertion** | Double‑tap while recording adds a timestamped marker chip, allowing you to flag important moments. |
| **Session list** | Completed sessions are shown in a scrollable list with duration, marker count and a preview play button. |
| **Local‑first storage** | Sessions are persisted immediately to the device filesystem via `expo-file-system`, guaranteeing offline reliability. |
| **Theming** | All colours are defined in the `THEME` constant for easy dark‑mode or brand customisation. |
| **OTA updates** | Production hot‑fixes can be delivered instantly via **EAS Update** without App Store review. |
| **Automated CI/CD** | GitHub Actions runs lint, tests and triggers an EAS production build on every push to `main`. |

---

## 🛠️ Tech Stack

- **Framework**: React Native (0.73.x) with **Expo SDK 54**
- **Audio**: `expo-av` (`Audio.Recording`)
- **Gestures**: `react-native-gesture-handler` + **Reanimated 2** for smooth double‑tap handling
- **State**: React hooks (`useState`, `useEffect`)
- **Persistence**: `expo-file-system`
- **Testing**: Jest + `react-test-renderer`
- **CI/CD**: EAS Build & Update, GitHub Actions (`.github/workflows/deploy.yml`)
- **Version control**: Git, `eas.json` for build profiles

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** ≥ 18 (use `nvm` or `nvs` to manage versions)
- **Expo CLI** (`npm i -g expo-cli`)
- **Java Runtime** (required for EAS builds – install OpenJDK 17 via `winget install Microsoft.OpenJDK.17` on Windows)

### Installation

```bash
# Clone the repository
git clone https://github.com/your‑org/EchoRoute.git
cd EchoRoute

# Install dependencies (includes react‑test‑renderer)
npm ci
```

### Running the app locally

```bash
# Start the Metro bundler and launch the Expo Go client
npx expo start -c
```

- Scan the QR code with the Expo Go app on iOS/Android, or press **i** / **a** in the terminal to open an emulator.
- The app will request microphone permission on first launch.

### Running the test suite

```bash
npm test -- --watchAll=false --maxWorkers=2
```

All tests should pass. The suite currently covers the UI button component and basic interaction logic.

---

## 📦 Build & Deploy

### EAS Build Profiles (`eas.json`)

```json
{
  "cli": { "version": ">= 7.0.0" },
  "build": {
    "development": { "developmentClient": true, "distribution": "internal" },
    "preview": { "distribution": "internal" },
    "production": {
      "autoIncrement": true,
      "ios": { "simulator": false },
      "android": { "buildType": "app-bundle" }
    }
  },
  "submit": { "production": {} }
}
```

- **Development** – fast builds for internal testing (`eas build --profile development`).
- **Production** – automatically increments version numbers and produces an AAB for Android and an IPA for iOS.

### CI/CD (GitHub Actions)

The workflow (`.github/workflows/deploy.yml`) runs on every push to `main`:

1. Checks out the code.
2. Installs Node.js and caches `npm` modules.
3. Installs dependencies (`npm ci`).
4. Executes the Jest test suite.
5. Authenticates with Expo (`expo/expo-github-action`).
6. Triggers a non‑interactive production build with `eas build`.

---

## 🔧 Contributing

We welcome contributions! Follow these steps:

1. **Fork the repository** and create a feature branch:

   ```bash
   git checkout -b feature/awesome‑feature
   ```

2. **Install dependencies** (`npm ci`).
3. **Write tests** for any new code (Jest is the default test runner).
4. **Run lint & tests** before committing:

   ```bash
   npm test
   ```

5. **Open a Pull Request** targeting the `main` branch. Ensure the CI workflow passes.
6. **Documentation** – update `docs/app_overview.md` or the README when adding new features.

### Code Style

- Use **Prettier** formatting (`npm run format`).
- Follow the existing component naming convention (`PascalCase`).
- Keep the `THEME` constant in `app/index.jsx` for colour changes.

---

## 📄 License

This project is licensed under the **MIT License** – see the [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgements

- **Expo** – for simplifying cross‑platform development.
- **React Native Community** – for the gesture‑handler and Reanimated libraries.
- **Open‑source contributors** – for the testing utilities and CI templates.

---

## 📧 Contact & Support

- **Author**: Kamrul Islam – <cdkamrul9@gmail.com>
- **Issues**: Open a GitHub issue for bugs or feature requests.
- **Discussion**: Join the `#echoroute` channel on our community Slack (link in the repo README).

---

*Generated by Antigravity – your AI coding assistant.*
