# EchoRoute – App Documentation

---

## 📖 Overview

**EchoRoute** is a React Native application built with **Expo SDK 54** that records high‑fidelity audio from the device microphone, tags recordings with temporal markers, and stores the sessions locally for later review.  It is designed for field researchers, journalists, and anyone who needs to capture audio with precise context while being able to retrieve and visualize the captured data on‑device.

---

## 🎯 Purpose & Motivation

- **Context‑rich recordings:**  Users can drop “timeline flags” (markers) while recording, which are stored together with the audio file.
- **Zero‑friction workflow:**  The entire UI is driven by a single screen with intuitive gestures (double‑tap to start/stop, long‑press for markers).  No navigation hierarchy is needed, which reduces cognitive load in demanding environments.
- **Cross‑platform consistency:**  Built on top of **Expo** to guarantee identical behavior on iOS and Android without native module maintenance.

---

## 🏗️ Architecture

| Layer | Technology | Responsibility |
|-------|------------|----------------|
| **UI** | React Native + Reanimated 2 + Gesture‑Handler | Renders the recording button, marker chips and session list. |
| **Audio** | `expo-av` (`AudioRecording`) | Starts, pauses and stops microphone capture. |
| **State Management** | React hooks (`useState`, `useEffect`) | Holds session data, marker array, recording duration, and hardware status. |
| **Persistence** | Local filesystem via `expo-file-system` and a thin wrapper `storageManager` | Serialises session JSON and audio blobs to the app’s document directory. |
| **Testing** | Jest + `react-test-renderer` | Guarantees that UI components behave as expected under React 19. |
| **CI/CD** | EAS build profiles (`eas.json`) + GitHub Actions (deploy.yml) | Automatic lint, test, and production builds; OTA updates via EAS Update. |

---

## ✨ Core Features

1. **One‑tap recording** – Press the circular button to start/stop.  The UI changes colour (primary → danger) and a subtle shadow indicates the active state.
2. **Marker insertion** – While recording, a **double‑tap** gesture adds a marker chip with a timestamp.
3. **Session list** – Completed sessions are displayed as a scrollable list, each showing duration, number of markers and a preview play button.
4. **Local‑first storage** – Sessions are saved immediately after stop; no network call is required, ensuring offline reliability.
5. **Theming** – Colors are defined in a `THEME` constant, allowing quick dark‑mode adaptation.
6. **OTA updates** – Production releases can be patched instantly via `eas update` without requiring App Store review.

---

## 🛡️ Edge‑Case Handling & Resilience

| Situation | How the app handles it |
|-----------|------------------------|
| **Missing microphone permission** | `audioSessionManager.configureAudioHardware()` is called on mount; if permission is denied, a toast explains the issue and the start button is disabled. |
| **App backgrounded while recording** | The `useEffect` cleanup aborts the recording and persists the session, preventing corrupted audio files. |
| **Rapid double‑taps** | The gesture recognizer runs on the JS thread (`runOnJS(true)`) and debounces marker creation, guaranteeing a single marker per distinct double‑tap. |
| **Corrupted local storage** | `storageManager.getAllLocalSessions()` catches JSON parse errors and falls back to an empty array, avoiding a crash on startup. |
| **React 19 peer‑dependency conflict** | We introduced `react-test-renderer` at the same version as React and run tests with `await act()` to keep the component tree stable. |
| **Device with no Java (for EAS CLI)** | The installation script now checks for Java and aborts with a clear message; the user can install OpenJDK via `winget`. |

---

## 🚀 Current Functionality

- **Recording lifecycle** (`startRecording`, `stopRecording`) – creates an audio file and a JSON session record.
- **Marker UI** – `Pressable` chips show marker timestamps and are styled via `markerText` and `container` styles.
- **Session playback** – Each list item contains a `Play` button that loads the stored audio blob.
- **Themed styling** – All styles live in the `styles` object (see `index.jsx` lines 175‑188 for button and chip layout).
- **Testing suite** – `ThemedButton.test.js` validates component rendering and click callbacks.

---

## 📈 Future Work & Upgrades

| Area | Proposed improvement |
|------|----------------------|
| **Background audio** | Enable continuous recording when the app is in the background (requires `expo-background-fetch` and proper permissions). |
| **Cloud sync** | Add optional remote sync to a backend (e.g., Firebase Firestore) for sharing sessions across devices. |
| **Transcription** | Integrate `expo-speech` or a cloud STT service to generate transcripts for each recording. |
| **Advanced analytics** | Visualise marker distribution over time, export CSV/JSON for external analysis. |
| **Accessibility** | Provide VoiceOver/TalkBack labels and haptic feedback for button presses. |
| **Performance profiling** | Use `react-native-performance` to measure and optimise start‑up latency on low‑end devices. |
| **Dynamic theming** | Switch automatically between light/dark palettes based on OS preference. |
| **Unit‑test coverage** | Expand tests to cover the audio manager and storage layer (mock `expo-av` & `expo-file-system`). |
| **CI enhancements** | Add linting (`eslint`) and type‑checking (`typescript`) steps to the GitHub Actions workflow. |

---

## 📂 Where the Docs Live

The documentation lives in the repository under:
```
/docs/app_overview.md   <-- this file
```
Commit this file alongside `eas.json` and the CI workflow to keep the repo self‑documenting.

---

*Prepared by Antigravity – your AI coding assistant.*
