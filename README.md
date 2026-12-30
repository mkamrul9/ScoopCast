# ScoopCast

**Share the moment, not the hour.** ScoopCast is an audio recorder for interviews, podcasts, lectures and meetings. When someone says something good, tap a flag: it keeps the seconds that just went by. Afterwards every flag is a clip, ready to share.

Built with Expo SDK 54 and React Native 0.81, for Android and iOS.

## What it does

- **Look-back flags.** Tap Highlight, Quote, Fact-check or Follow up, or double-tap the screen. Each flag reaches back 5, 10, 15 or 30 seconds.
- **Lossless clips.** Share one moment as an M4A, without re-encoding.
- **Highlight reel.** Play or share all the moments of a recording back to back.
- **Moments library.** Search every flag and note across all recordings.
- **Exports.** Full recording, show notes with timestamps, and Audacity labels.
- **Keeps recording** with the screen off, and recovers finished recordings that never reached the library.
- **Private.** No account, no uploads, no analytics. See [PRIVACY.md](PRIVACY.md).

## Run it

You need Node.js 20.19.4 or newer.

```bash
npm ci
npx expo start
```

Background recording, the recording notification and the app icon need a real build, not Expo Go:

```bash
npx eas-cli build --platform android --profile preview   # installable APK
```

`npm run web` opens a browser preview. It is for working on the interface only: files, sharing and the live waveform need a phone.

## Test it

```bash
npm test
npx expo-doctor
```

[`.maestro/recording-flow.yaml`](.maestro/recording-flow.yaml) records, flags and saves on a connected device or emulator, using [Maestro](https://maestro.mobile.dev).

## How it is organised

| Path | What it holds |
|---|---|
| `app/` | Screens: Studio, Library, Settings, the player and onboarding |
| `src/audio/m4a.js` | Cuts and joins M4A recordings without re-encoding |
| `src/hooks/useAudioRecorder.js` | Recording, including stops from the Android notification |
| `src/services/FileManager.js` | Where audio lives on disk, and repair at launch |
| `src/utils/flags.js` | Look-back, trimming, the reel and text exports |
| `src/constants/features.js` | Switches for parts that aren't ready to ship |
| `store/` | Store listing, release checklist and graphics |

Purchases and transcription are switched off in `src/constants/features.js`. The comments there say what each one needs first.

## Release

Follow [store/RELEASE.md](store/RELEASE.md). Every push to `main` starts a production Android build on EAS.

## License

MIT

## Contact

Kamrul Islam, <cdkamrul9@gmail.com>, or open an [issue](https://github.com/mkamrul9/ScoopCast/issues).
