// Development preview only: draws the live waveform with plain views, so that
// `npm run web` doesn't need Skia's 8 MB WebAssembly build.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { THEME } from '../constants/theme';

export const SkiaWaveform = ({ levels, isRecording }) => (
    <View style={styles.row}>
        {levels.map((level, i) => (
            <View
                key={i}
                style={[styles.bar, {
                    height: Math.max(4, level * 120),
                    backgroundColor: isRecording ? THEME.primary : THEME.border,
                }]}
            />
        ))}
    </View>
);

const styles = StyleSheet.create({
    row: { height: 120, flexDirection: 'row', alignItems: 'center', gap: 4 },
    bar: { width: 4, borderRadius: 2 },
});
