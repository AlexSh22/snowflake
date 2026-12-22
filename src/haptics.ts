import * as Haptics from 'expo-haptics';
/** A light tick under the finger. Phones without vibration simply ignore it. */
export const tick = () => { Haptics.selectionAsync().catch(() => {}); };
export const done = () => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); };
