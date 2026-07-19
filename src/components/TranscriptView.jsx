// src/components/TranscriptView.jsx
//
// Expandable transcript panel shown inline below Library session cards.
// Tap any segment line to seek audio playback to that timestamp.
//
// STATES:
//   idle      → "Transcribe" button shown (Pro badge if not Pro)
//   loading   → Spinner + "Transcribing…"
//   done      → Transcript text with timestamp chips + Copy / Export buttons
//   error     → Retry button

import React, { useState, useCallback } from 'react';
import {
    StyleSheet, Text, View, Pressable,
    ScrollView, ActivityIndicator, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { THEME } from '../constants/theme';
import { transcriptionService } from '../services/TranscriptionService';
import { useEntitlementStore } from '../store/useEntitlementStore';

// Format seconds → "0:00"
const fmtSec = (s) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec < 10 ? '0' : ''}${sec}`;
};

const TranscriptView = ({ session, onSeek }) => {
    const isPro = useEntitlementStore((state) => state.isPro);
    const [state, setState] = useState('idle'); // 'idle' | 'loading' | 'done' | 'error'
    const [transcript, setTranscript] = useState(null);

    // ── Transcribe ─────────────────────────────────────────────────────────────
    const handleTranscribe = useCallback(async () => {
        if (!isPro) return; // caller should gate via useFeatureGate — this is a safety net
        setState('loading');
        const result = await transcriptionService.transcribe(session.uri, session.duration);
        if (result) {
            setTranscript(result);
            setState('done');
        } else {
            setState('error');
        }
    }, [isPro, session]);

    // ── Copy transcript to clipboard ──────────────────────────────────────────
    const handleCopy = useCallback(async () => {
        if (!transcript) return;
        await Clipboard.setStringAsync(transcript.text);
        Alert.alert('Copied!', 'Full transcript copied to clipboard.');
    }, [transcript]);

    // ── Export transcript as .txt file ────────────────────────────────────────
    const handleExportText = useCallback(async () => {
        if (!isPro || !transcript) return;
        try {
            const safeName = (session.name || 'transcript').replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
            const txtUri = `${FileSystem.cacheDirectory}${safeName}.txt`;
            // Build a timestamped text export
            const lines = transcript.segments.map(
                (seg) => `[${fmtSec(seg.start)}]  ${seg.text}`
            );
            const fullText = `ScoopCast Transcript\n${session.name || ''}\n\n${lines.join('\n')}`;
            await FileSystem.writeAsStringAsync(txtUri, fullText, {
                encoding: FileSystem.EncodingType.UTF8,
            });
            await Sharing.shareAsync(txtUri, {
                mimeType: 'text/plain',
                dialogTitle: `Export transcript — "${session.name || 'recording'}"`,
                UTI: 'public.plain-text',
            });
        } catch (err) {
            Alert.alert('Export Failed', 'Could not export transcript. Please try again.');
        }
    }, [isPro, transcript, session]);

    // ── Render states ──────────────────────────────────────────────────────────
    if (state === 'idle') {
        return (
            <Pressable
                style={styles.transcribeBtn}
                onPress={handleTranscribe}
            >
                <Ionicons name="sparkles" size={14} color={THEME.primary} />
                <Text style={styles.transcribeBtnText}>Transcribe</Text>
                {!isPro && (
                    <View style={styles.proChip}>
                        <Text style={styles.proChipText}>PRO</Text>
                    </View>
                )}
            </Pressable>
        );
    }

    if (state === 'loading') {
        return (
            <View style={styles.loadingRow}>
                <ActivityIndicator color={THEME.primary} size="small" />
                <Text style={styles.loadingText}>Transcribing…</Text>
            </View>
        );
    }

    if (state === 'error') {
        return (
            <Pressable style={styles.errorRow} onPress={handleTranscribe}>
                <Ionicons name="refresh-circle-outline" size={16} color={THEME.danger} />
                <Text style={styles.errorText}>Failed — tap to retry</Text>
            </Pressable>
        );
    }

    // state === 'done'
    return (
        <View style={styles.transcriptContainer}>
            {/* Toolbar */}
            <View style={styles.toolbar}>
                <Text style={styles.toolbarLabel}>
                    Transcript · {transcript.segments.length} segments
                </Text>
                <View style={styles.toolbarActions}>
                    <Pressable style={styles.toolbarBtn} onPress={handleCopy} hitSlop={8}>
                        <Ionicons name="copy-outline" size={15} color={THEME.primary} />
                    </Pressable>
                    {isPro && (
                        <Pressable style={styles.toolbarBtn} onPress={handleExportText} hitSlop={8}>
                            <Ionicons name="share-outline" size={15} color={THEME.primary} />
                        </Pressable>
                    )}
                </View>
            </View>

            {/* Segments */}
            <ScrollView
                style={styles.segmentScroll}
                showsVerticalScrollIndicator={false}
                nestedScrollEnabled
            >
                {transcript.segments.map((seg, i) => (
                    <Pressable
                        key={i}
                        style={styles.segment}
                        onPress={() => onSeek && onSeek(seg.start * 1000)}
                    >
                        <Text style={styles.segmentTime}>{fmtSec(seg.start)}</Text>
                        <Text style={styles.segmentText}>{seg.text}</Text>
                    </Pressable>
                ))}
            </ScrollView>
        </View>
    );
};

export default TranscriptView;

const styles = StyleSheet.create({
    // Idle — transcribe button
    transcribeBtn: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        paddingVertical: 8, paddingHorizontal: 12,
        backgroundColor: THEME.primary + '12',
        borderRadius: 10, marginTop: 10,
        alignSelf: 'flex-start',
        borderWidth: 1, borderColor: THEME.primary + '30',
    },
    transcribeBtnText: { color: THEME.primary, fontSize: 13, fontWeight: '700' },
    proChip: {
        backgroundColor: THEME.gold + '20', borderRadius: 4,
        paddingHorizontal: 5, paddingVertical: 2,
        borderWidth: 1, borderColor: THEME.gold + '40',
    },
    proChipText: { color: THEME.gold, fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },

    // Loading
    loadingRow: {
        flexDirection: 'row', alignItems: 'center', gap: 8,
        paddingVertical: 10, marginTop: 8,
    },
    loadingText: { color: THEME.subText, fontSize: 13 },

    // Error
    errorRow: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        paddingVertical: 8, marginTop: 8,
    },
    errorText: { color: THEME.danger, fontSize: 13, fontWeight: '600' },

    // Done — transcript
    transcriptContainer: {
        marginTop: 12,
        backgroundColor: THEME.bg,
        borderRadius: 12,
        borderWidth: 1, borderColor: THEME.border,
        overflow: 'hidden',
    },
    toolbar: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        padding: 10,
        borderBottomWidth: 1, borderBottomColor: THEME.border,
    },
    toolbarLabel: { color: THEME.subText, fontSize: 11, fontWeight: '700' },
    toolbarActions: { flexDirection: 'row', gap: 12 },
    toolbarBtn: { padding: 4 },
    segmentScroll: { maxHeight: 200, padding: 10 },
    segment: {
        flexDirection: 'row', gap: 10, paddingVertical: 6,
    },
    segmentTime: {
        color: THEME.primary, fontSize: 11, fontWeight: '700',
        width: 36, paddingTop: 1,
    },
    segmentText: { color: THEME.text, fontSize: 13, lineHeight: 19, flex: 1 },
});
