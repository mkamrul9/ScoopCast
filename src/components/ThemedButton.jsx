import React, { useCallback } from 'react';
import { Pressable, StyleSheet } from 'react-native';

/**
 * ThemedButton
 * Wrapped in React.memo so it only re-renders when `onPress` or `children`
 * actually change. This prevents needless re-renders triggered by parent
 * components that tick on a timer (e.g. the recording console at 50ms intervals).
 *
 * PERF NOTE: Always pass a stable `onPress` reference from the parent using
 * useCallback — otherwise React.memo's shallow comparison will still see a
 * new function on every render and re-render this component anyway.
 *
 * @param {function} onPress  - Stable callback (should be wrapped in useCallback)
 * @param {object}   style    - Optional additional styles to merge onto the Pressable
 * @param {*}        children - Button content
 */
export const ThemedButton = React.memo(({ onPress, style, children }) => {
    return (
        <Pressable
            onPress={onPress}
            style={({ pressed }) => [
                styles.base,
                pressed && styles.pressed,
                style,
            ]}
            accessibilityRole="button"
        >
            {children}
        </Pressable>
    );
});

ThemedButton.displayName = 'ThemedButton';

const styles = StyleSheet.create({
    base: {
        // Sensible default; callers override via the style prop
    },
    pressed: {
        opacity: 0.75,
    },
});
