import React, { useEffect, useRef } from 'react';
import { StyleSheet, Animated } from 'react-native';
import { THEME } from '../constants/theme';

export const WaveformBar = React.memo(({ level }) => {
    // expo-av returns dB levels roughly between -160 (silence) and 0 (loudest).
    // We translate this to a pixel height between 5px and 100px.
    const targetHeight = Math.max(5, (level + 160) * 0.8);

    const animatedHeight = useRef(new Animated.Value(5)).current;

    useEffect(() => {
        Animated.spring(animatedHeight, {
            toValue: targetHeight,
            damping: 15,
            stiffness: 200,
            mass: 0.5,
            useNativeDriver: false
        }).start();
    }, [level]);

    return <Animated.View style={[styles.waveBar, { height: animatedHeight }]} />;
});

const styles = StyleSheet.create({
    waveBar: {
        width: 6,
        backgroundColor: THEME.primary,
        borderRadius: 6,
    },
});