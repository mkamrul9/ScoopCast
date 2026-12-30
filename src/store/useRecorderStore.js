// Lets other screens know the microphone is live. On iOS, switching the audio
// session to playback stops an active recording, so playback must wait.

import { create } from 'zustand';

export const useRecorderStore = create((set) => ({
    isBusy: false,
    setBusy: (isBusy) => set({ isBusy }),
}));
