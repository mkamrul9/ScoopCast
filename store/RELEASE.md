# Release checklist

## 1. Try it on a phone

Automated tests can't cover a real microphone. Build an APK and check these by hand:

```bash
npx eas-cli build --platform android --profile preview
```

- [ ] Record for a few minutes with the screen off, then play it back to the end.
- [ ] Stop a recording from the notification. It should be in the Library.
- [ ] Take a phone call while recording. The audio from before the call should be saved.
- [ ] Share a clip and a highlight reel to WhatsApp or email, and play them there.
- [ ] Install over version 1.0, if you have it. Old recordings should still open.

## 2. Take screenshots

Google Play needs at least 2 phone screenshots and the App Store needs its own set. Good ones: Studio with flags, the player with a highlight reel, and the Moments list.

Already in this folder: `play-icon-512.png` and `feature-graphic-1024x500.png`. Text for both stores is in [LISTING.md](LISTING.md).

## 3. Google Play Console

- [ ] **Privacy policy:** `https://github.com/mkamrul9/ScoopCast/blob/main/PRIVACY.md` (works once this is on `main`).
- [ ] **Data safety:** no data collected, no data shared.
- [ ] **Ads:** none. **App access:** no sign-in needed.
- [ ] **Foreground service:** declare *Microphone*. Reason: "The user starts an audio recording and it continues while the screen is off or another app is open. A notification with a Stop button is shown." Google asks for a short video of this.
- [ ] **Content rating** and **target audience:** fill in the forms. The app has no user-generated public content.
- [ ] **Closed test:** personal developer accounts created after November 13, 2023 need 12 testers opted in for 14 days in a row before they can apply for production.

## 4. App Store Connect

- [ ] **App privacy:** Data Not Collected.
- [ ] **Review notes:** "Background audio is used only to continue a recording the user started. No account is needed."

## 5. Build and submit

Merging to `main` starts the production Android build. By hand:

```bash
npx eas-cli build --platform all --profile production
npx eas-cli submit --platform android
npx eas-cli submit --platform ios
```

## Before turning anything on in `src/constants/features.js`

- **Purchases:** connect real store products first. The purchase code is a stub that never completes a sale.
- **Transcription:** needs a real service. Update the privacy policy and both data declarations, because audio would leave the device.
