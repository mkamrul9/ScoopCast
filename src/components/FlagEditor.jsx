// src/components/FlagEditor.jsx
//
// One flagged moment on the player screen. Tapping it plays the clip; the
// selected flag opens up to add a note, adjust the edges, share, or remove it.

import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { THEME } from '../constants/theme';
import { FLAG_TYPES, flagTitle, flagType, trimFlag } from '../utils/flags';
import { formatTime } from '../utils/format';

const STEP_MS = 2000;

const TrimButtons = ({ label, onEarlier, onLater }) => (
    <View style={styles.trimGroup}>
        <Pressable onPress={onEarlier} style={styles.trimButton} hitSlop={6}
            accessibilityRole="button" accessibilityLabel={`${label} 2 seconds earlier`}>
            <Ionicons name="remove" size={16} color={THEME.text} />
        </Pressable>
        <Text style={styles.trimLabel}>{label}</Text>
        <Pressable onPress={onLater} style={styles.trimButton} hitSlop={6}
            accessibilityRole="button" accessibilityLabel={`${label} 2 seconds later`}>
            <Ionicons name="add" size={16} color={THEME.text} />
        </Pressable>
    </View>
);

const NoteInput = ({ note, onSave }) => {
    const [text, setText] = useState(note);
    const save = useRef(null);
    save.current = () => {
        if (text.trim() !== note) onSave(text.trim());
    };
    // Leaving the screen or opening another flag while typing doesn't blur the
    // input first, so save on the way out too.
    useEffect(() => () => save.current(), []);

    return (
        <TextInput
            style={styles.input}
            value={text}
            onChangeText={setText}
            onBlur={() => save.current()}
            placeholder="What was said? Add a note to find it later"
            placeholderTextColor={THEME.subText}
            accessibilityLabel="Note"
            returnKeyType="done"
            maxLength={140}
        />
    );
};

export const FlagEditor = ({ flag, duration, selected, sharing, onPlay, onChange, onShare, onDelete }) => {
    const type = flagType(flag.type);

    return (
        <View style={[styles.card, selected && { borderColor: type.color }]}>
            {/* Side by side, not nested: screen readers can't reach a button inside a button. */}
            <View style={styles.row}>
                <Pressable style={styles.play} onPress={onPlay} accessibilityRole="button"
                    accessibilityLabel={`Play ${flagTitle(flag)} at ${formatTime(flag.start)}`}>
                    <View style={[styles.icon, { backgroundColor: `${type.color}22` }]}>
                        <Ionicons name={type.icon} size={16} color={type.color} />
                    </View>
                    <View style={styles.meta}>
                        <Text style={styles.title} numberOfLines={2}>{flagTitle(flag)}</Text>
                        <Text style={styles.time}>
                            {formatTime(flag.start)} – {formatTime(flag.end)}
                            {flag.note ? `  ·  ${type.label}` : ''}
                        </Text>
                    </View>
                </Pressable>
                <Pressable style={styles.share} onPress={onShare} disabled={sharing} hitSlop={8}
                    accessibilityRole="button" accessibilityLabel={`Share clip: ${flagTitle(flag)}`}>
                    <Ionicons name="share-outline" size={16} color={THEME.bg} />
                    <Text style={styles.shareText}>Clip</Text>
                </Pressable>
            </View>

            {selected && (
                <View style={styles.editor}>
                    <NoteInput note={flag.note} onSave={(note) => onChange({ note })} />
                    <View style={styles.types}>
                        {FLAG_TYPES.map((option) => {
                            const active = option.id === flag.type;
                            return (
                                <Pressable
                                    key={option.id}
                                    onPress={() => onChange({ type: option.id })}
                                    style={[styles.type, active && {
                                        borderColor: option.color, backgroundColor: `${option.color}22`,
                                    }]}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected: active }}
                                >
                                    <Text style={[styles.typeText, active && { color: option.color }]}>
                                        {option.label}
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </View>
                    <View style={styles.trimRow}>
                        <TrimButtons
                            label="Start"
                            onEarlier={() => onChange(trimFlag(flag, { start: -STEP_MS }, duration))}
                            onLater={() => onChange(trimFlag(flag, { start: STEP_MS }, duration))}
                        />
                        <TrimButtons
                            label="End"
                            onEarlier={() => onChange(trimFlag(flag, { end: -STEP_MS }, duration))}
                            onLater={() => onChange(trimFlag(flag, { end: STEP_MS }, duration))}
                        />
                        <Pressable onPress={onDelete} hitSlop={10} accessibilityRole="button"
                            accessibilityLabel="Remove this flag">
                            <Ionicons name="trash-outline" size={18} color={THEME.danger} />
                        </Pressable>
                    </View>
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    card: {
        backgroundColor: THEME.surface, borderRadius: 16, borderWidth: 1,
        borderColor: THEME.border, marginBottom: 10,
    },
    row: { flexDirection: 'row', alignItems: 'center', paddingRight: 12 },
    play: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
    icon: {
        width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    },
    meta: { flex: 1 },
    title: { color: THEME.text, fontSize: 15, fontWeight: '700' },
    time: { color: THEME.subText, fontSize: 12, marginTop: 2, fontVariant: ['tabular-nums'] },
    share: {
        flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: THEME.primaryText,
        borderRadius: 100, paddingHorizontal: 12, paddingVertical: 8,
    },
    shareText: { color: THEME.bg, fontSize: 13, fontWeight: '800' },
    editor: { paddingHorizontal: 12, paddingBottom: 14, gap: 12 },
    input: {
        color: THEME.text, fontSize: 14, backgroundColor: THEME.bg, borderRadius: 12,
        borderWidth: 1, borderColor: THEME.border, paddingHorizontal: 12, paddingVertical: 10,
    },
    types: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    type: {
        borderWidth: 1, borderColor: THEME.border, borderRadius: 100,
        paddingHorizontal: 10, paddingVertical: 6,
    },
    typeText: { color: THEME.subText, fontSize: 12, fontWeight: '700' },
    trimRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    trimGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    trimButton: {
        width: 32, height: 32, borderRadius: 16, backgroundColor: THEME.surfaceHigh,
        alignItems: 'center', justifyContent: 'center',
    },
    trimLabel: { color: THEME.subText, fontSize: 12, fontWeight: '700' },
});
