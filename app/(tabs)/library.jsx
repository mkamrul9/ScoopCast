// app/(tabs)/library.jsx  →  Tab 2: Library
//
// Manages all saved recording sessions:
//  - Browse sessions with metadata (date, duration, marker count)
//  - Rename sessions
//  - Playback sessions
//  - Biometric-gated delete

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    StyleSheet, Text, View, SafeAreaView, FlatList,
    Pressable, TextInput, Alert, Modal, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';

import { THEME } from '../../src/constants/theme';
import { storageManager } from '../../src/services/StorageService';
import { requireBiometricUnlock } from '../../src/utils/Biometrics';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
const formatTime = (millis) => {
    const totalSeconds = Math.floor(millis / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
};

const formatDate = (isoString) => {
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

    useEffect(() => {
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
                    <Text style={modalStyles.title}>Rename Session</Text>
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
// SessionCard
// ─────────────────────────────────────────────────────────────────────────────
const SessionCard = React.memo(({ session, isPlaying, onPlay, onStop, onRename, onDelete }) => (
    <View style={styles.card}>
        {/* Left: icon + meta */}
        <View style={styles.cardLeft}>
            <View style={[styles.iconCircle, isPlaying && styles.iconCircleActive]}>
                <Ionicons
                    name={isPlaying ? 'pause' : 'mic'}
                    size={18}
                    color={isPlaying ? THEME.bg : THEME.primary}
                />
            </View>
            <View style={styles.cardMeta}>
                <Text style={styles.cardName} numberOfLines={1}>
                    {session.name || `Session ${formatDate(session.date)}`}
                </Text>
                <Text style={styles.cardSub}>
                    {formatDate(session.date)} · {formatTime(session.duration)} · {session.markers?.length ?? 0} flag{session.markers?.length !== 1 ? 's' : ''}
                </Text>
            </View>
        </View>

        {/* Right: actions */}
        <View style={styles.cardActions}>
            <Pressable
                style={styles.actionBtn}
                onPress={isPlaying ? onStop : onPlay}
                accessibilityLabel={isPlaying ? 'Stop playback' : 'Play recording'}
                hitSlop={8}
            >
                <Ionicons
                    name={isPlaying ? 'stop-circle-outline' : 'play-circle-outline'}
                    size={26}
                    color={isPlaying ? THEME.danger : THEME.primary}
                />
            </Pressable>
            <Pressable
                style={styles.actionBtn}
                onPress={onRename}
                accessibilityLabel="Rename session"
                hitSlop={8}
            >
                <Ionicons name="pencil-outline" size={20} color={THEME.subText} />
            </Pressable>
            <Pressable
                style={styles.actionBtn}
                onPress={onDelete}
                accessibilityLabel="Delete session"
                hitSlop={8}
            >
                <Ionicons name="trash-outline" size={20} color={THEME.danger} />
            </Pressable>
        </View>
    </View>
));
SessionCard.displayName = 'SessionCard';

// ─────────────────────────────────────────────────────────────────────────────
// LibraryScreen
// ─────────────────────────────────────────────────────────────────────────────
const LibraryScreen = () => {
    const [sessions, setSessions] = useState([]);
    const [playingId, setPlayingId] = useState(null);
    const [renameTarget, setRenameTarget] = useState(null); // { id, name }
    const soundRef = useRef(null);

    // Load sessions whenever this tab mounts / comes back into focus
    useEffect(() => {
        setSessions(storageManager.getAllLocalSessions());
        return () => {
            // Clean up any active playback when leaving the tab
            if (soundRef.current) {
                soundRef.current.stopAsync().catch(() => {});
                soundRef.current.unloadAsync().catch(() => {});
            }
        };
    }, []);

    // ── Playback ──────────────────────────────────────────────────────────────
    const handlePlay = useCallback(async (session) => {
        try {
            // Stop any currently playing sound first
            if (soundRef.current) {
                await soundRef.current.stopAsync();
                await soundRef.current.unloadAsync();
                soundRef.current = null;
            }

            if (!session.uri) {
                Alert.alert('Playback Error', 'No audio file found for this session.');
                return;
            }

            setPlayingId(session.id);
            const { sound } = await Audio.Sound.createAsync(
                { uri: session.uri },
                { shouldPlay: true }
            );
            soundRef.current = sound;

            sound.setOnPlaybackStatusUpdate((status) => {
                if (status.didJustFinish) {
                    setPlayingId(null);
                    sound.unloadAsync();
                    soundRef.current = null;
                }
            });
        } catch (error) {
            console.error('[Library] Playback error:', error);
            setPlayingId(null);
            Alert.alert('Playback Error', 'Could not play this recording.');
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
        } catch (error) {
            console.error('[Library] Stop error:', error);
        }
    }, []);

    // ── Rename ────────────────────────────────────────────────────────────────
    const handleRenamePress = useCallback((session) => {
        setRenameTarget({ id: session.id, name: session.name || '' });
    }, []);

    const handleRenameSave = useCallback((newName) => {
        if (!renameTarget) return;
        const updated = storageManager.renameSession(renameTarget.id, newName);
        setSessions(updated);
        setRenameTarget(null);
    }, [renameTarget]);

    const handleRenameCancel = useCallback(() => {
        setRenameTarget(null);
    }, []);

    // ── Delete (biometric-gated) ──────────────────────────────────────────────
    const handleDelete = useCallback(async (sessionId) => {
        // If the session being deleted is playing, stop it first
        if (playingId === sessionId) {
            await handleStop();
        }

        const isVerified = await requireBiometricUnlock('delete this recording');
        if (!isVerified) {
            Alert.alert('Authentication Failed', 'Biometric verification is required to delete a recording.');
            return;
        }

        const updated = storageManager.deleteSession(sessionId);
        setSessions(updated);
    }, [playingId, handleStop]);

    // ── FlatList helpers ──────────────────────────────────────────────────────
    const keyExtractor = useCallback((item) => item.id, []);

    const renderItem = useCallback(({ item }) => (
        <SessionCard
            session={item}
            isPlaying={playingId === item.id}
            onPlay={() => handlePlay(item)}
            onStop={handleStop}
            onRename={() => handleRenamePress(item)}
            onDelete={() => handleDelete(item.id)}
        />
    ), [playingId, handlePlay, handleStop, handleRenamePress, handleDelete]);

    const EmptyComponent = useCallback(() => (
        <View style={styles.emptyState}>
            <Ionicons name="mic-off-outline" size={48} color={THEME.subText} />
            <Text style={styles.emptyTitle}>No Recordings Yet</Text>
            <Text style={styles.emptySubtitle}>
                Head to the Studio tab to record your first session.
            </Text>
        </View>
    ), []);

    return (
        <SafeAreaView style={styles.container}>

            <View style={styles.header}>
                <Text style={styles.title}>Library</Text>
                <Text style={styles.subtitle}>
                    {sessions.length} session{sessions.length !== 1 ? 's' : ''}
                </Text>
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
    header: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16 },
    title: { fontSize: 28, fontWeight: '900', color: THEME.text, letterSpacing: 1 },
    subtitle: { fontSize: 12, color: THEME.subText, marginTop: 4, fontWeight: '600' },
    list: { paddingHorizontal: 20, paddingBottom: 20 },
    listEmpty: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40 },
    emptyState: { alignItems: 'center', gap: 12 },
    emptyTitle: { fontSize: 18, fontWeight: '700', color: THEME.text },
    emptySubtitle: { fontSize: 14, color: THEME.subText, textAlign: 'center', lineHeight: 20 },
    separator: { height: 10 },
    card: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        backgroundColor: THEME.surface, borderRadius: 16, padding: 14,
        borderWidth: 1, borderColor: '#2A2A35',
    },
    cardLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 12, marginRight: 8 },
    iconCircle: {
        width: 40, height: 40, borderRadius: 20, backgroundColor: '#2A2A35',
        justifyContent: 'center', alignItems: 'center',
    },
    iconCircleActive: { backgroundColor: THEME.primary },
    cardMeta: { flex: 1 },
    cardName: { color: THEME.text, fontSize: 14, fontWeight: '700' },
    cardSub: { color: THEME.subText, fontSize: 11, marginTop: 3 },
    cardActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    actionBtn: { padding: 6 },
});

const modalStyles = StyleSheet.create({
    overlay: {
        flex: 1, backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'center', alignItems: 'center', padding: 30,
    },
    sheet: {
        backgroundColor: THEME.surface, borderRadius: 20, padding: 24,
        width: '100%', borderWidth: 1, borderColor: '#2A2A35',
    },
    title: { fontSize: 18, fontWeight: '800', color: THEME.text, marginBottom: 16 },
    input: {
        backgroundColor: '#0F0F13', color: THEME.text, fontSize: 16,
        padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#2A2A35',
        marginBottom: 20,
    },
    actions: { flexDirection: 'row', gap: 12 },
    cancelBtn: {
        flex: 1, padding: 14, borderRadius: 12, backgroundColor: '#2A2A35',
        alignItems: 'center',
    },
    cancelText: { color: THEME.subText, fontWeight: '700' },
    saveBtn: {
        flex: 1, padding: 14, borderRadius: 12, backgroundColor: THEME.primary,
        alignItems: 'center',
    },
    saveText: { color: THEME.bg, fontWeight: '800' },
});
