// Features that are designed but not finished. Each one stays completely out
// of the UI until it really works: both stores reject apps that advertise
// features or purchases that do nothing.
export const FEATURES = {
    // Before turning this on:
    //   1. Install react-native-purchases and fill in PurchaseService.
    //   2. Create the products in App Store Connect and Play Console.
    //   3. Rewrite PRO_FEATURES in app/paywall.jsx so that it lists only what
    //      Pro really adds. It still promises cloud sync, 192kHz audio and
    //      MP3/WAV export, none of which exist.
    // While it is off, everyone gets the full app with no limits.
    monetization: false,

    // Before turning this on: deploy a transcription backend and set
    // EXPO_PUBLIC_TRANSCRIPTION_URL (see TranscriptionService).
    transcription: false,
};
