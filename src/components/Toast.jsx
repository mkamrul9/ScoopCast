// src/components/Toast.jsx
//
// Apple-style drop-down notification that slides in from the top of the screen.
// Used by the Studio tab to confirm "Session Saved" without reflowing the UI.
//
// BUG FIX vs. naive implementation:
//   `translateY` MUST be stored in a `useRef` — if you write
//   `const translateY = new Animated.Value(-100)` directly in the component
//   body, React recreates a brand-new Animated.Value on every render, which
//   instantly resets the animation position and makes the toast flicker/freeze.

import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { THEME } from '../constants/theme';

export const Toast = ({ message, visible, onHide }) => {
    // Store the Animated.Value in a ref so it survives re-renders
    const translateY = useRef(new Animated.Value(-100)).current;
    const { top } = useSafeAreaInsets();

    useEffect(() => {
        if (visible) {
            // Slide down from above the screen
            Animated.spring(translateY, {
                toValue: top + 12,
                useNativeDriver: true,
                tension: 80,
                friction: 12,
            }).start();

            // Auto-hide after 3 seconds
            const timer = setTimeout(() => {
                Animated.timing(translateY, {
                    toValue: -100,
                    duration: 300,
                    useNativeDriver: true,
                }).start(() => onHide());
            }, 3000);

            return () => clearTimeout(timer);
        } else {
            // Instantly reset position when hidden (e.g. on dismiss)
            translateY.setValue(-100);
        }
    }, [visible, translateY, onHide, top]);

    // Keep the component in the tree even when hidden so the animation
    // can run. Pointer events are disabled when invisible so it doesn't
    // block touches beneath it.
    return (
        <Animated.View
            accessibilityLiveRegion="polite"
            style={[
                styles.toast,
                { pointerEvents: visible ? 'auto' : 'none', transform: [{ translateY }] },
            ]}
        >
            <Text style={styles.text}>{message}</Text>
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    toast: {
        position: 'absolute',
        top: 0,
        alignSelf: 'center',
        backgroundColor: THEME.primary,
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 100,
        zIndex: 9999,
    },
    text: {
        color: '#FFF',
        fontWeight: 'bold',
        fontSize: 14,
    },
});
