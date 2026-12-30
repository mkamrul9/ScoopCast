// src/components/SkiaWaveform.jsx
//
// GPU-rendered audio waveform via @shopify/react-native-skia.
//
// HOW IT WORKS:
//   1. Each level (0..1, see utils/levels.js) becomes a pixel height.
//   2. We build a single Skia Path of rounded vertical bars in useMemo —
//      the geometry is only recalculated when `levels` changes (every 100ms).
//   3. The path is painted directly to the GPU canvas with a horizontal neon gradient.
//   4. A second identical path is painted with a wide semi-transparent stroke first
//      to create a "glow" halo effect without any extra draw calls.
//
// PERFORMANCE:
//   - Skia renders on the UI thread's Skia backend — no JS bridge crossing per frame.
//   - useMemo prevents path reconstruction on unrelated parent re-renders.
//   - useWindowDimensions makes the canvas fill the available width responsively.

import React, { useMemo } from 'react';
import { useWindowDimensions, StyleSheet, View } from 'react-native';
import { Canvas, Path, Skia, LinearGradient, vec, BlurMask } from '@shopify/react-native-skia';
import { THEME } from '../constants/theme';

const CANVAS_HEIGHT = 120;

/**
 * SkiaWaveform
 *
 * @param {number[]} levels      - Loudness values in 0..1, one per bar.
 * @param {boolean}  isRecording - When false, renders a dim idle flat-line.
 */
export const SkiaWaveform = React.memo(({ levels, isRecording }) => {
    const { width: windowWidth } = useWindowDimensions();
    // The canvas fills the stage minus its 20px horizontal margins (×2) and 48px padding
    const CANVAS_WIDTH = windowWidth - 88;
    const CENTER_Y = CANVAS_HEIGHT / 2;

    // ── Build the Skia bar path ─────────────────────────────────────────────
    const { barPath, glowPath } = useMemo(() => {
        const skPath = Skia.Path.Make();
        const count = levels.length;
        const barWidth = CANVAS_WIDTH / count;

        levels.forEach((level, index) => {
            // At least 4px, so there is always a visible baseline.
            const normalised = Math.max(4, level * CANVAS_HEIGHT);

            const x = index * barWidth + barWidth / 2;
            const startY = CENTER_Y - normalised / 2;
            const endY = CENTER_Y + normalised / 2;

            skPath.moveTo(x, startY);
            skPath.lineTo(x, endY);
        });

        // The glow path is the same geometry — we just use it with a wider, blurred stroke
        const glowSkPath = skPath.copy();

        return { barPath: skPath, glowPath: glowSkPath };
    }, [levels, CANVAS_WIDTH, CENTER_Y]);

    // Idle state: dim, flat single line across center
    const idlePath = useMemo(() => {
        const p = Skia.Path.Make();
        p.moveTo(0, CENTER_Y);
        p.lineTo(CANVAS_WIDTH, CENTER_Y);
        return p;
    }, [CANVAS_WIDTH, CENTER_Y]);

    return (
        <View style={[styles.container, { width: CANVAS_WIDTH }]}>
            <Canvas style={{ width: CANVAS_WIDTH, height: CANVAS_HEIGHT }}>
                {isRecording ? (
                    <>
                        {/* Pass 1: Glow halo — wide blurred stroke in accent colour */}
                        <Path
                            path={glowPath}
                            style="stroke"
                            strokeWidth={10}
                            strokeCap="round"
                            opacity={0.25}
                        >
                            <LinearGradient
                                start={vec(0, 0)}
                                end={vec(CANVAS_WIDTH, 0)}
                                colors={[THEME.primary, THEME.accent]}
                            />
                            <BlurMask blur={8} style="normal" />
                        </Path>

                        {/* Pass 2: Sharp foreground bars */}
                        <Path
                            path={barPath}
                            style="stroke"
                            strokeWidth={4}
                            strokeCap="round"
                            strokeJoin="round"
                        >
                            <LinearGradient
                                start={vec(0, 0)}
                                end={vec(CANVAS_WIDTH, 0)}
                                colors={[THEME.primary, THEME.accent]}
                            />
                        </Path>
                    </>
                ) : (
                    /* Idle: dim flat line */
                    <Path
                        path={idlePath}
                        style="stroke"
                        strokeWidth={2}
                        strokeCap="round"
                        color={THEME.subText}
                        opacity={0.3}
                    />
                )}
            </Canvas>
        </View>
    );
});

SkiaWaveform.displayName = 'SkiaWaveform';

const styles = StyleSheet.create({
    container: {
        height: CANVAS_HEIGHT,
        justifyContent: 'center',
        alignItems: 'center',
    },
});
