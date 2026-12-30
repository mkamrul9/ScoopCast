// Haptics are decoration: a device without them must never see an error.
import * as Haptics from 'expo-haptics';

const quietly = (run) => () => { run().catch(() => {}); };

export const buzzLight = quietly(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
export const buzzMedium = quietly(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
export const buzzSuccess = quietly(() =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
