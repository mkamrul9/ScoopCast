// app/(tabs)/library.jsx  →  Tab 2: Library
//
// ScoopCast library — fully redesigned for v1.0.1.
// New features:
//   • Share button on every card (free — M4A via OS share sheet)
//   • Export action sheet (Pro-gated — MP3/WAV)
//   • Transcribe inline (Pro-gated — Whisper AI)
//   • Animated playback progress bar
//   • Expanded card when playing (shows waveform progress + transcript)
//   • Session count + "X / 5 free" banner for free users

import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
    StyleSheet, Text, View, FlatList,
    Pressable, TextInput, Alert, Modal,
    Animated, ActionSheetIOS, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';

import { THEME } from '../../src/constants/theme';
import { useSessionStore } from '../../src/store/useSessionStore';
import { useEntitlementStore, FREE_LIMITS } from '../../src/store/useEntitlementStore';
import { deletePermanentFile } from '../../src/services/FileManager';
import { requireBiometricUnlock } from '../../src/utils/Biometrics';
import { exportService, EXPORT_FORMATS } from '../../src/services/ExportService';
import { useFeatureGate } from '../../src/hooks/useFeatureGate';
import TranscriptView from '../../src/components/TranscriptView';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
const formatTime = (millis) => {
    if (!millis) return '0:00';
    const totalSeconds = Math.floor(millis / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
};

const formatDate = (isoString) => {
    if (!isoString) return '—';
    const d = new Date(isoString);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
        + '  '
        + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
};

// ─────────────────────────────────────────────────────────────────────────────
// RenameModal
// ─────────────────────────────────────────────────────────────────────────────
const RenameModal = React.memo(({ visible, currentName, onSave, onCancel }) => {
    const [name, setName] = useState(currentName || '');

    React.useEffect(() => {
        if (visible) setName(currentName || '');
    }, [visible, currentName]);

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={onCancel}
        >
            <View style={modalStyles.overlay}>
                <View style={modalStyles.sheet}>
                    <Text style={modalStyles.title}>Rename Scoop</Text>
                    <TextInput
                        style={modalStyles.input}
                        value={name}
                        onChangeText={setName}
                        placeholder="Session name…"
                        placeholderTextColor={THEME.subText}
                        autoFocus
                        selectTextOnFocus
                        maxLength={60}
                    />
                    <View style={modalStyles.actions}>
                        <Pressable style={modalStyles.cancelBtn} onPress={onCancel}>
                            <Text style={modalStyles.cancelText}>Cancel</Text>
                        </Pressable>
                        <Pressable
                            style={modalStyles.saveBtn}
                            onPress={() => onSave(name.trim() || currentName)}
                        >
                            <Text style={modalStyles.saveText}>Save</Text>
                        </Pressable>
                    </View>
                </View>
            </View>
        </Modal>
    );
});
RenameModal.displayName = 'RenameModal';

// ─────────────────────────────────────────────────────────────────────────────
// PlaybackBar — animated progress bar shown when a session is playing
// ─────────────────────────────────────────────────────────────────────────────
const PlaybackBar = ({ progress }) => {
    const width = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.timing(width, {
            toValue: progress,
            duration: 250,
            useNativeDriver: false,
        }).start();
    }, [progress, width]);

    return (
        <View style={barStyles.track}>
            <Animated.View style={[
                barStyles.fill,
                { width: width.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) },
            ]} />
        </View>
    );
};

const barStyles = StyleSheet.create({
    track: {
        height: 3, backgroundColor: THEME.border, borderRadius: 2,
        marginTop: 8, overflow: 'hidden',
    },
    fill: {
        height: '100%', backgroundColor: THEME.primary, borderRadius: 2,
    },
});

// ─────────────────────────────────────────────────────────────────────────────
// SessionCard — expanded design with share/export/transcribe actions
// ─────────────────────────────────────────────────────────────────────────────
const SessionCard = React.memo(({
    session, isPlaying, playbackProgress,
    onPlay, onStop, onRename, onDelete, onShare, onExport,
    isPro, onPaywall,
}) => {
    const [showTranscript, setShowTranscript] = useState(false);

    const handleTranscribePress = useCallback(() => {
        if (!isPro) {
            onPaywall();
            return;
        }
        setShowTranscript((v) => !v);
    }, [isPro, onPaywall]);

    return (
        <View style={[styles.card, isPlaying && styles.cardActive]}>
            {/* Playing accent bar */}
            {isPlaying && <View style={styles.cardAccentBar} />}

            {/* Row 1: icon + meta + play */}
            <View style={styles.cardRow}>
                <Pressable
                    style={[styles.iconCircle, isPlaying && styles.iconCircleActive]}
                    onPress={isPlaying ? onStop : onPlay}
                    accessibilityLabel={isPlaying ? 'Stop playback' : 'Play recording'}
                    hitSlop={8}
                >
                    <Ionicons
                        name={isPlaying ? 'pause' : 'play'}
                        size={16}
                        color={isPlaying ? THEME.bg : THEME.primary}
                    />
                </Pressable>

                <View style={styles.cardMeta}>
                    <Text style={styles.cardName} numberOfLines={1}>
                        {session.name || `Scoop — ${formatDate(session.date)}`}
                    </Text>
                    <Text style={styles.cardSub}>
                        {formatDate(session.date)} · {formatTime(session.duration)}
                        {session.markers?.length > 0 && ` · ${session.markers.length} flag${session.markers.length !== 1 ? 's' : ''}`}
                    </Text>
                </View>
            </View>

            {/* Playback progress bar */}
            {isPlaying && <PlaybackBar progress={playbackProgress} />}

            {/* Row 2: action buttons */}
            <View style={styles.actionRow}>
                {/* Share (free) */}
                <Pressable style={styles.actionChip} onPress={onShare} hitSlop={6}>
                    <Ionicons name="share-outline" size={14} color={THEME.subText} />
                    <Text style={styles.actionChipText}>Share</Text>
                </Pressable>

                {/* Export (Pro) */}
                <Pressable
                    style={[styles.actionChip, !isPro && styles.actionChipLocked]}
                    onPress={isPro ? onExport : onPaywall}
                    hitSlop={6}
                >
                    <Ionicons
                        name={isPro ? 'download-outline' : 'lock-closed-outline'}
                        size={14}
                        color={isPro ? THEME.subText : THEME.gold}
                    />
                    <Text style={[styles.actionChipText, !isPro && { color: THEME.gold }]}>
                        Export
                    </Text>
                    {!isPro && (
                        <Text style={styles.proMicroChip}>PRO</Text>
                    )}
                </Pressable>

                {/* Transcribe (Pro) */}
                <Pressable
                    style={[styles.actionChip, !isPro && styles.actionChipLocked]}
                    onPress={handleTranscribePress}
                    hitSlop={6}
                >
                    <Ionicons
                        name={isPro ? 'sparkles-outline' : 'lock-closed-outline'}
                        size={14}
                        color={isPro ? THEME.primary : THEME.gold}
                    />
                    <Text style={[styles.actionChipText, { color: isPro ? THEME.primary : THEME.gold }]}>
                        {showTranscript ? 'Hide' : 'Transcribe'}
                    </Text>
                    {!isPro && <Text style={styles.proMicroChip}>PRO</Text>}
                </Pressable>

                {/* Spacer + rename + delete */}
                <View style={{ flex: 1 }} />
                <Pressable onPress={onRename} style={styles.iconBtn} hitSlop={8}>
                    <Ionicons name="pencil-outline" size={18} color={THEME.subText} />
                </Pressable>
                <Pressable onPress={onDelete} style={styles.iconBtn} hitSlop={8}>
                    <Ionicons name="trash-outline" size={18} color={THEME.danger} />
                </Pressable>
            </View>

            {/* Transcript panel (Pro) */}
            {showTranscript && isPro && (
                <TranscriptView
                    session={session}
                    onSeek={null}
                />
            )}
        </View>
    );
});
SessionCard.displayName = 'SessionCard';

// ─────────────────────────────────────────────────────────────────────────────
// LibraryScreen
// ─────────────────────────────────────────────────────────────────────────────
const LibraryScreen = () => {
    const router = useRouter();
    const sessions = useSessionStore((state) => state.sessions);
    const storeRenameSession = useSessionStore((state) => state.renameSession);
    const storeDeleteSession = useSessionStore((state) => state.deleteSession);
    const isPro = useEntitlementStore((state) => state.isPro);

    const [playingId, setPlayingId] = useState(null);
    const [playbackProgress, setPlaybackProgress] = useState(0);
    const [renameTarget, setRenameTarget] = useState(null);
    const soundRef = useRef(null);
    const { showPaywall } = useFeatureGate('export');

    // ── Stop playback when leaving tab ───────────────────────────────────────
    useFocusEffect(
        useCallback(() => {
            return () => {
                if (soundRef.current) {
                    soundRef.current.stopAsync().catch(() => { });
                    soundRef.current.unloadAsync().catch(() => { });
                    soundRef.current = null;
                    setPlayingId(null);
                    setPlaybackProgress(0);
                }
            };
        }, [])
    );

    // ── Playback ──────────────────────────────────────────────────────────────
    const handlePlay = useCallback(async (session) => {
        try {
            if (soundRef.current) {
                await soundRef.current.stopAsync();
                await soundRef.current.unloadAsync();
                soundRef.current = null;
                setPlayingId(null);
                setPlaybackProgress(0);
            }

            if (!session.uri) {
                Alert.alert('No Audio File', 'This session has no audio file attached.');
                return;
            }

            await Audio.setAudioModeAsync({
                allowsRecordingIOS: false,
                playsInSilentModeIOS: true,
                shouldDuckAndroid: true,
                playThroughEarpieceAndroid: false,
            });

            setPlayingId(session.id);
            setPlaybackProgress(0);

            const { sound } = await Audio.Sound.createAsync(
                { uri: session.uri },
                { shouldPlay: true, volume: 1.0 }
            );
            soundRef.current = sound;

            sound.setOnPlaybackStatusUpdate((status) => {
                if (status.isLoaded && status.durationMillis) {
                    setPlaybackProgress(status.positionMillis / status.durationMillis);
                }
                if (status.didJustFinish || status.error) {
                    setPlayingId(null);
                    setPlaybackProgress(0);
                    sound.unloadAsync().catch(() => { });
                    soundRef.current = null;
                }
            });
        } catch (error) {
            console.error('[Library] Playback error:', error);
            setPlayingId(null);
            Alert.alert('Playback Error', 'Could not play this recording. The file may have been moved or deleted.');
        }
    }, []);

    const handleStop = useCallback(async () => {
        try {
            if (soundRef.current) {
                await soundRef.current.stopAsync();
                await soundRef.current.unloadAsync();
                soundRef.current = null;
            }
            setPlayingId(null);
            setPlaybackProgress(0);
        } catch (error) {
            setPlayingId(null);
        }
    }, []);

    // ── Share (free) ──────────────────────────────────────────────────────────
    const handleShare = useCallback(async (session) => {
        Haptics.selectionAsync();
        await exportService.shareM4A(session.uri, session.name || 'recording');
    }, []);

    // ── Export (Pro) — action sheet ───────────────────────────────────────────
    const handleExport = useCallback((session) => {
        if (!isPro) {
            showPaywall();
            return;
        }
        Haptics.selectionAsync();

        if (Platform.OS === 'ios') {
            ActionSheetIOS.showActionSheetWithOptions(
                {
                    options: ['Cancel', 'Export as MP3', 'Export as WAV', 'Share M4A'],
                    cancelButtonIndex: 0,
                    title: `Export "${session.name || 'recording'}"`,
                },
                (buttonIndex) => {
                    if (buttonIndex === 1) exportService.convertAndShare(session.uri, session.name, EXPORT_FORMATS.MP3);
                    if (buttonIndex === 2) exportService.convertAndShare(session.uri, session.name, EXPORT_FORMATS.WAV);
                    if (buttonIndex === 3) exportService.shareM4A(session.uri, session.name);
                }
            );
        } else {
            Alert.alert(
                `Export "${session.name || 'recording'}"`,
                'Choose export format:',
                [
                    { text: 'MP3', onPress: () => exportService.convertAndShare(session.uri, session.name, EXPORT_FORMATS.MP3) },
                    { text: 'WAV', onPress: () => exportService.convertAndShare(session.uri, session.name, EXPORT_FORMATS.WAV) },
                    { text: 'Share M4A', onPress: () => exportService.shareM4A(session.uri, session.name) },
                    { text: 'Cancel', style: 'cancel' },
                ]
            );
        }
    }, [isPro, showPaywall]);

    // ── Rename ────────────────────────────────────────────────────────────────
    const handleRenamePress = useCallback((session) => {
        setRenameTarget({ id: session.id, name: session.name || '' });
    }, []);

    const handleRenameSave = useCallback((newName) => {
        if (!renameTarget) return;
        storeRenameSession(renameTarget.id, newName);
        setRenameTarget(null);
        Haptics.selectionAsync();
    }, [renameTarget, storeRenameSession]);

    const handleRenameCancel = useCallback(() => setRenameTarget(null), []);

    // ── Delete (biometric-gated) ──────────────────────────────────────────────
    const handleDelete = useCallback(async (session) => {
        if (playingId === session.id) await handleStop();

        const isVerified = await requireBiometricUnlock('delete this recording');
        if (!isVerified) {
            Alert.alert('Authentication Failed', 'Biometric verification is required to delete a recording.');
            return;
        }

        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        await deletePermanentFile(session.uri);
        storeDeleteSession(session.id);
    }, [playingId, handleStop, storeDeleteSession]);

    // ── List helpers ──────────────────────────────────────────────────────────
    const keyExtractor = useCallback((item) => item.id, []);

    const renderItem = useCallback(({ item }) => (
        <SessionCard
            session={item}
            isPlaying={playingId === item.id}
            playbackProgress={playingId === item.id ? playbackProgress : 0}
            onPlay={() => handlePlay(item)}
            onStop={handleStop}
            onRename={() => handleRenamePress(item)}
            onDelete={() => handleDelete(item)}
            onShare={() => handleShare(item)}
            onExport={() => handleExport(item)}
            isPro={isPro}
            onPaywall={showPaywall}
        />
    ), [playingId, playbackProgress, handlePlay, handleStop, handleRenamePress, handleDelete, handleShare, handleExport, isPro, showPaywall]);

    const EmptyComponent = useCallback(() => (
        <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
                <Ionicons name="radio-outline" size={40} color={THEME.subText} />
            </View>
            <Text style={styles.emptyTitle}>No Scoops Yet</Text>
            <Text style={styles.emptySubtitle}>
                Head to the Studio tab, record something, and it will appear here.
            </Text>
        </View>
    ), []);

    // ── Free tier limit bar ───────────────────────────────────────────────────
    const sessionsLeft = FREE_LIMITS.MAX_SESSIONS - sessions.length;
    const fillPercent = Math.min(sessions.length / FREE_LIMITS.MAX_SESSIONS, 1);

    return (
        <SafeAreaView style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <View>
                    <Text style={styles.title}>Library</Text>
                    <Text style={styles.subtitle}>
                        {sessions.length} scoop{sessions.length !== 1 ? 's' : ''}
                    </Text>
                </View>
                {!isPro && sessions.length > 0 && (
                    <Pressable onPress={showPaywall} style={styles.storageBar}>
                        <View style={styles.storageBarTrack}>
                            <View style={[styles.storageBarFill, {
                                width: `${fillPercent * 100}%`,
                                backgroundColor: fillPercent >= 1 ? THEME.danger : THEME.primary,
                            }]} />
                        </View>
                        <Text style={styles.storageBarText}>
                            {sessionsLeft > 0
                                ? `${sessions.length}/${FREE_LIMITS.MAX_SESSIONS} free`
                                : 'Limit reached · Upgrade'}
                        </Text>
                    </Pressable>
                )}
            </View>

            <FlatList
                data={sessions}
                keyExtractor={keyExtractor}
                renderItem={renderItem}
                ListEmptyComponent={EmptyComponent}
                contentContainerStyle={sessions.length === 0 ? styles.listEmpty : styles.list}
                showsVerticalScrollIndicator={false}
                ItemSeparatorComponent={() => <View style={styles.separator} />}
            />

            <RenameModal
                visible={!!renameTarget}
                currentName={renameTarget?.name}
                onSave={handleRenameSave}
                onCancel={handleRenameCancel}
            />
        </SafeAreaView>
    );
};

export default React.memo(LibraryScreen);

// ─────────────────────────────────────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: THEME.bg },

    // Header
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12,
    },
    title: { fontSize: 28, fontWeight: '900', color: THEME.text, letterSpacing: 0.5 },
    subtitle: { fontSize: 12, color: THEME.subText, marginTop: 3, fontWeight: '600' },

    // Storage bar (free users)
    storageBar: { alignItems: 'flex-end', gap: 5 },
    storageBarTrack: {
        width: 80, height: 5, backgroundColor: THEME.border, borderRadius: 3, overflow: 'hidden',
    },
    storageBarFill: { height: '100%', borderRadius: 3 },
    storageBarText: { fontSize: 10, color: THEME.subText, fontWeight: '600' },

    // List
    list: { paddingHorizontal: 16, paddingBottom: 120 },
    listEmpty: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40, paddingBottom: 120 },
    separator: { height: 10 },

    // Empty state
    emptyState: { alignItems: 'center', gap: 14 },
    emptyIcon: {
        width: 80, height: 80, borderRadius: 40,
        backgroundColor: THEME.surface, borderWidth: 1, borderColor: THEME.border,
        justifyContent: 'center', alignItems: 'center',
    },
    emptyTitle: { fontSize: 18, fontWeight: '700', color: THEME.text },
    emptySubtitle: { fontSize: 14, color: THEME.subText, textAlign: 'center', lineHeight: 22 },

    // Card
    card: {
        backgroundColor: THEME.surface, borderRadius: 18, padding: 14,
        borderWidth: 1, borderColor: THEME.border,
        overflow: 'hidden',
    },
    cardActive: {
        borderColor: THEME.primary + '40',
        backgroundColor: THEME.primary + '06',
    },
    cardAccentBar: {
        position: 'absolute', left: 0, top: 0, bottom: 0, width: 3,
        backgroundColor: THEME.primary, borderTopLeftRadius: 18, borderBottomLeftRadius: 18,
    },
    cardRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconCircle: {
        width: 42, height: 42, borderRadius: 21, backgroundColor: THEME.bg,
        justifyContent: 'center', alignItems: 'center',
        borderWidth: 1, borderColor: THEME.border,
    },
    iconCircleActive: { backgroundColor: THEME.primary, borderColor: THEME.primary },
    cardMeta: { flex: 1 },
    cardName: { color: THEME.text, fontSize: 14, fontWeight: '700' },
    cardSub: { color: THEME.subText, fontSize: 11, marginTop: 3, lineHeight: 16 },

    // Action row (Share / Export / Transcribe)
    actionRow: {
        flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12,
        paddingTop: 10, borderTopWidth: 1, borderTopColor: THEME.border,
    },
    actionChip: {
        flexDirection: 'row', alignItems: 'center', gap: 5,
        paddingHorizontal: 10, paddingVertical: 6,
        backgroundColor: THEME.bg, borderRadius: 8,
        borderWidth: 1, borderColor: THEME.border,
    },
    actionChipLocked: {
        borderColor: THEME.gold + '30', backgroundColor: THEME.gold + '08',
    },
    actionChipText: { fontSize: 12, color: THEME.subText, fontWeight: '600' },
    proMicroChip: {
        fontSize: 8, color: THEME.gold, fontWeight: '800',
        backgroundColor: THEME.gold + '20', borderRadius: 3,
        paddingHorizontal: 4, paddingVertical: 1, letterSpacing: 0.3,
        overflow: 'hidden',
    },
    iconBtn: { padding: 4 },
});

const modalStyles = StyleSheet.create({
    overlay: {
        flex: 1, backgroundColor: 'rgba(0,0,0,0.8)',
        justifyContent: 'center', alignItems: 'center', padding: 30,
    },
    sheet: {
        backgroundColor: THEME.surface, borderRadius: 24, padding: 24,
        width: '100%', borderWidth: 1, borderColor: THEME.border,
    },
    title: { fontSize: 18, fontWeight: '800', color: THEME.text, marginBottom: 16 },
    input: {
        backgroundColor: THEME.bg, color: THEME.text, fontSize: 16,
        padding: 14, borderRadius: 14, borderWidth: 1, borderColor: THEME.border,
        marginBottom: 20,
    },
    actions: { flexDirection: 'row', gap: 12 },
    cancelBtn: {
        flex: 1, padding: 14, borderRadius: 14, backgroundColor: THEME.bg,
        alignItems: 'center', borderWidth: 1, borderColor: THEME.border,
    },
    cancelText: { color: THEME.subText, fontWeight: '700' },
    saveBtn: {
        flex: 1, padding: 14, borderRadius: 14, backgroundColor: THEME.primary,
        alignItems: 'center',
    },
    saveText: { color: '#FFF', fontWeight: '800' },
});
