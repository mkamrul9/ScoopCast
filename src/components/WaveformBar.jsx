import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
    useSharedValue,
    useAnimatedStyle,
    withSpring
} from 'react-native-reanimated';
import { THEME } from '../constants/theme';

export const WaveformBar = React.memo(({ level }) => {
    // expo-av returns dB levels roughly between -160 (silence) and 0 (loudest).
    // We translate this to a pixel height between 5px and 100px.
    const targetHeight = Math.max(5, (level + 160) * 0.8);

    // Define a shared value directly on the Native UI thread.
    const animatedHeight = useSharedValue(5);

    // Whenever the raw level changes, trigger a native spring animation
    useEffect(() => {
        animatedHeight.value = withSpring(targetHeight, {
            damping: 15,     // Friction. Lower bounces more.
            stiffness: 200,  // Tension. Higher snaps faster.
            mass: 0.5        // Lighter mass = faster acceleration
        });
    }, [level]);

    // Map the native shared value to the style object
    const animatedStyle = useAnimatedStyle(() => ({
        height: animatedHeight.value,
    }));

    // Render using the Reanimated View
    return <Animated.View style={[styles.waveBar, animatedStyle]} />;
});

const styles = StyleSheet.create({
    waveBar: {
        width: 6,
        backgroundColor: THEME.primary,
        borderRadius: 6,
    },
});