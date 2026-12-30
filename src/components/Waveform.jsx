// src/components/Waveform.jsx
//
// The scrubber on the player screen: the recording's shape, the flagged
// ranges, and the playhead. Tap or drag anywhere to seek.

import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { THEME } from '../constants/theme';
import { flagType } from '../utils/flags';
import { formatTime } from '../utils/format';

const HEIGHT = 96;
const FLAT = new Array(80).fill(0.12); // recordings made before v1.1 have no saved shape

export const Waveform = React.memo(({ peaks, flags, duration, position, onSeek }) => {
    const [width, setWidth] = useState(0);
    const latest = useRef({});
    latest.current = { width, duration, onSeek };

    const responder = useMemo(() => {
        const seek = (event) => {
            const now = latest.current;
            if (!now.width) return;
            const ratio = Math.min(1, Math.max(0, event.nativeEvent.locationX / now.width));
            now.onSeek(ratio * now.duration);
        };
        return PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onMoveShouldSetPanResponder: () => true,
            onPanResponderTerminationRequest: () => false,
            onPanResponderGrant: seek,
            onPanResponderMove: seek,
        });
    }, []);

    const bars = peaks?.length ? peaks : FLAT;
    const at = (ms) => `${Math.min(100, (ms / Math.max(1, duration)) * 100)}%`;
    const played = position / Math.max(1, duration);

    return (
        <View
            style={styles.track}
            onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel="Playback position"
            accessibilityValue={{ text: `${formatTime(position)} of ${formatTime(duration)}` }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={({ nativeEvent }) =>
                onSeek(position + (nativeEvent.actionName === 'increment' ? 10000 : -10000))}
            {...responder.panHandlers}
        >
            {/* Children ignore touches so locationX is always relative to the track. */}
            <View style={[StyleSheet.absoluteFill, styles.noTouch]}>
                {flags.map((flag) => (
                    <View
                        key={flag.id}
                        style={[styles.range, {
                            left: at(flag.start),
                            width: at(flag.end - flag.start),
                            backgroundColor: `${flagType(flag.type).color}30`,
                            borderTopColor: flagType(flag.type).color,
                        }]}
                    />
                ))}
                <View style={styles.bars}>
                    {bars.map((level, i) => (
                        <View
                            key={i}
                            style={[styles.bar, {
                                height: Math.max(3, level * (HEIGHT - 24)),
                                backgroundColor: (i + 0.5) / bars.length <= played
                                    ? THEME.primary : THEME.border,
                            }]}
                        />
                    ))}
                </View>
                <View style={[styles.playhead, { left: at(position) }]} />
            </View>
        </View>
    );
});
Waveform.displayName = 'Waveform';

const styles = StyleSheet.create({
    track: {
        height: HEIGHT, borderRadius: 16, overflow: 'hidden',
        backgroundColor: THEME.surface, borderWidth: 1, borderColor: THEME.border,
    },
    noTouch: { pointerEvents: 'none' },
    bars: { flex: 1, flexDirection: 'row', alignItems: 'center' },
    bar: { flex: 1, marginHorizontal: 0.5, borderRadius: 2 },
    range: { position: 'absolute', top: 0, bottom: 0, minWidth: 3, borderTopWidth: 3 },
    playhead: {
        position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1,
        backgroundColor: THEME.text,
    },
});
