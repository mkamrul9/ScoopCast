import { Redirect } from 'expo-router';
import { useSettingsStore } from '../src/store/useSettingsStore';

/** First launch goes to onboarding, every other one straight to the recorder. */
export default function Index() {
    const onboarded = useSettingsStore((state) => state.onboarded);
    return <Redirect href={onboarded ? '/(tabs)' : '/onboarding'} />;
}
