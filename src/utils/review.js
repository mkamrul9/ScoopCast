import * as StoreReview from 'expo-store-review';
import { useSessionStore } from '../store/useSessionStore';
import { useSettingsStore } from '../store/useSettingsStore';

/**
 * Asks for a store rating once, right after something went well, and only from
 * people who have made a few recordings. The OS decides whether to show it.
 */
export async function maybeAskForReview() {
    const settings = useSettingsStore.getState();
    if (settings.reviewRequested || useSessionStore.getState().sessions.length < 3) return;
    try {
        if (!(await StoreReview.hasAction())) return;
        settings.update({ reviewRequested: true });
        await StoreReview.requestReview();
    } catch {
        // Not worth interrupting anyone over.
    }
}
