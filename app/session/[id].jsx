// app/session/[id].jsx  →  Player
//
// Where a recording pays off: jump between flagged moments, play them back to
// back as a highlight reel, and share a clip instead of the whole file.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';

import { FlagEditor } from '../../src/components/FlagEditor';
import { RenameModal } from '../../src/components/RenameModal';
import { Waveform } from '../../src/components/Waveform';
import { THEME } from '../../src/constants/theme';
import { PLAYBACK_MODE } from '../../src/hooks/useAudioRecorder';
import { useDeleteRecording } from '../../src/hooks/useDeleteRecording';
import { crashReporter } from '../../src/services/CrashReportingService';
import { exportService } from '../../src/services/ExportService';
import { resolveSessionUri } from '../../src/services/FileManager';
import { useRecorderStore } from '../../src/store/useRecorderStore';
import { useSessionStore } from '../../src/store/useSessionStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { notify } from '../../src/utils/dialog';
import { createFlag, flagTitle, rangesDuration, reelRanges, sortFlags } from '../../src/utils/flags';
import { formatDate, formatTime, plural } from '../../src/utils/format';
import { buzzLight } from '../../src/utils/haptics';
import { maybeAskForReview } from '../../src/utils/review';

const SPEEDS = [1, 1.25, 1.5, 2];
const SKIP_MS = 15000;

export default function SessionScreen() {
    const { id, flag } = useLocalSearchParams();
    const session = useSessionStore((state) => state.sessions.find((s) => s.id === id));
    const router = useRouter();

    if (!session) {
        return (
            <SafeAreaView style={styles.missing}>
                <Text style={styles.missingText}>This recording is no longer here.</Text>
                <Pressable style={styles.missingButton} accessibilityRole="button"
                    onPress={() => router.replace('/library')}>
                    <Text style={styles.missingButtonText}>Go to Library</Text>
                </Pressable>
            </SafeAreaView>
        );
    }
    return <Player key={session.id} session={session} initialFlagId={flag} />;
}

const Player = ({ session, initialFlagId }) => {
    const router = useRouter();
    const { renameSession, addFlag, updateFlag, deleteFlag } = useSessionStore.getState();
    const lookBackSeconds = useSettingsStore((state) => state.lookBackSeconds);
    const deleteRecording = useDeleteRecording();

    const { duration, fileName, uri: savedUri, id } = session;
    const uri = useMemo(
        () => resolveSessionUri({ id, fileName, uri: savedUri }),
        [id, fileName, savedUri]
    );
    const player = useAudioPlayer(uri ? { uri } : null, { updateInterval: 100 });
    const status = useAudioPlayerStatus(player);
    const position = Math.min(duration, status.currentTime * 1000);

    const flags = useMemo(() => sortFlags(session.markers), [session.markers]);
    const reel = useMemo(() => reelRanges(flags), [flags]);

    const [selectedId, setSelectedId] = useState(initialFlagId ?? null);
    const [speed, setSpeed] = useState(1);
    const [renaming, setRenaming] = useState(false);
    const [sharing, setSharing] = useState(false);
    // Clips waiting to play: { kind: 'reel' | 'clip', ranges, index, entered }
    const [queue, setQueue] = useState(null);

    const seek = useCallback(async (ms) => {
        await player.seekTo(Math.min(duration, Math.max(0, ms)) / 1000);
    }, [player, duration]);

    const startPlayback = useCallback(async () => {
        if (!uri) {
            notify('Audio file missing', 'The audio for this recording is no longer on this device.');
            return;
        }
        if (useRecorderStore.getState().isBusy) {
            notify('Still recording', 'Stop the current recording before playing another one.');
            return;
        }
        await setAudioModeAsync(PLAYBACK_MODE);
        player.play();
    }, [player, uri]);

    const run = useCallback((action) => {
        action().catch((error) => {
            crashReporter.captureException(error, { source: 'SessionScreen' });
            notify('Playback problem', 'This recording could not be played.');
        });
    }, []);

    const togglePlay = () => run(async () => {
        if (status.playing) {
            player.pause();
            return;
        }
        if (position >= duration - 200) await seek(0);
        await startPlayback();
    });

    const scrub = useCallback((ms) => {
        setQueue(null);
        run(() => seek(ms));
    }, [run, seek]);

    const playRanges = (kind, ranges) => run(async () => {
        setQueue({ kind, ranges, index: 0, entered: false });
        await seek(ranges[0].start);
        await startPlayback();
    });

    // Moves through the queued clips, and stops at the end of the last one.
    useEffect(() => {
        if (!queue) return;
        const { start, end } = queue.ranges[queue.index];
        if (!queue.entered) {
            // Right after a seek the player still reports the old position.
            if (position >= start - 300 && position < end) setQueue({ ...queue, entered: true });
            return;
        }
        if (position < end - 50) return;
        const next = queue.ranges[queue.index + 1];
        if (next) {
            setQueue({ ...queue, index: queue.index + 1, entered: false });
            run(() => seek(next.start));
        } else {
            player.pause();
            setQueue(null);
        }
    }, [queue, position, player, run, seek]);

    // Opened from a specific moment: line it up, ready to play.
    useEffect(() => {
        const flag = flags.find((f) => f.id === initialFlagId);
        if (flag && status.isLoaded) run(() => seek(flag.start));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [status.isLoaded, initialFlagId]);

    const cycleSpeed = () => {
        const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
        player.setPlaybackRate(next, 'high');
        setSpeed(next);
    };

    const flagHere = () => {
        const flag = createFlag({ time: position, lookBackMs: lookBackSeconds * 1000 });
        addFlag(id, flag);
        setSelectedId(flag.id);
        buzzLight();
    };

    const share = async (send) => {
        setSharing(true);
        const shared = await send();
        setSharing(false);
        if (shared) maybeAskForReview();
        else notify('Could not share', 'Sharing is not available for this recording right now.');
    };

    const removeRecording = async () => {
        player.pause();
        if (await deleteRecording([session])) router.back();
    };

    const reelPlaying = queue?.kind === 'reel' && status.playing;

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button"
                    accessibilityLabel="Back">
                    <Ionicons name="chevron-back" size={26} color={THEME.text} />
                </Pressable>
                <Pressable style={styles.heading} onPress={() => setRenaming(true)}
                    accessibilityRole="button" accessibilityLabel={`Rename ${session.name}`}>
                    <View style={styles.nameRow}>
                        <Text style={styles.name} numberOfLines={1}>{session.name}</Text>
                        <Ionicons name="pencil" size={13} color={THEME.subText} />
                    </View>
                    <Text style={styles.date}>{formatDate(session.date)}</Text>
                </Pressable>
            </View>

            <ScrollView
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
                automaticallyAdjustKeyboardInsets
                showsVerticalScrollIndicator={false}
            >
                <Waveform
                    peaks={session.peaks}
                    flags={flags}
                    duration={duration}
                    position={position}
                    onSeek={scrub}
                />
                <View style={styles.times}>
                    <Text style={styles.time}>{formatTime(position)}</Text>
                    <Text style={styles.time}>{formatTime(duration)}</Text>
                </View>

                <View style={styles.controls}>
                    <Pressable style={styles.sideControl} onPress={cycleSpeed} accessibilityRole="button"
                        accessibilityLabel={`Playback speed ${speed}x`}>
                        <Text style={styles.speed}>{speed}×</Text>
                    </Pressable>
                    <Pressable onPress={() => scrub(position - SKIP_MS)} hitSlop={10}
                        accessibilityRole="button" accessibilityLabel="Back 15 seconds">
                        <Ionicons name="play-back" size={26} color={THEME.text} />
                    </Pressable>
                    <Pressable style={styles.play} onPress={togglePlay} accessibilityRole="button"
                        accessibilityLabel={status.playing ? 'Pause' : 'Play'}>
                        <Ionicons name={status.playing ? 'pause' : 'play'} size={30} color="#FFF" />
                    </Pressable>
                    <Pressable onPress={() => scrub(position + SKIP_MS)} hitSlop={10}
                        accessibilityRole="button" accessibilityLabel="Forward 15 seconds">
                        <Ionicons name="play-forward" size={26} color={THEME.text} />
                    </Pressable>
                    <Pressable style={styles.sideControl} onPress={flagHere} accessibilityRole="button"
                        accessibilityLabel="Flag this moment">
                        <Ionicons name="flag" size={20} color={THEME.primaryText} />
                    </Pressable>
                </View>

                {flags.length > 0 && (
                    <View style={styles.reel}>
                        <View style={styles.reelText}>
                            <Text style={styles.reelTitle}>Highlight reel</Text>
                            <Text style={styles.reelInfo}>
                                {plural(flags.length, 'moment')} · {formatTime(rangesDuration(reel))} of{' '}
                                {formatTime(duration)}
                            </Text>
                        </View>
                        <Pressable
                            style={styles.reelButton}
                            onPress={() => (reelPlaying ? togglePlay() : playRanges('reel', reel))}
                            accessibilityRole="button"
                            accessibilityLabel={reelPlaying ? 'Pause highlight reel' : 'Play highlight reel'}
                        >
                            <Ionicons name={reelPlaying ? 'pause' : 'play'} size={18} color={THEME.bg} />
                        </Pressable>
                        <Pressable
                            style={styles.reelButton}
                            onPress={() => share(() => exportService.shareReel(session))}
                            disabled={sharing}
                            accessibilityRole="button"
                            accessibilityLabel="Share highlight reel"
                        >
                            <Ionicons name="share-outline" size={18} color={THEME.bg} />
                        </Pressable>
                    </View>
                )}

                <Text style={styles.section}>Moments</Text>
                {flags.length === 0 && (
                    <Text style={styles.empty}>
                        No flags yet. Play the recording and tap the flag button when you hear
                        something worth keeping. It saves the last {lookBackSeconds} seconds.
                    </Text>
                )}
                {flags.map((flag) => (
                    <FlagEditor
                        key={flag.id}
                        flag={flag}
                        duration={duration}
                        selected={flag.id === selectedId}
                        sharing={sharing}
                        onPlay={() => {
                            setSelectedId(flag.id);
                            playRanges('clip', [{ start: flag.start, end: flag.end }]);
                        }}
                        onChange={(changes) => updateFlag(id, flag.id, changes)}
                        onShare={() => share(() => exportService.shareClip(session, flag, flagTitle(flag)))}
                        onDelete={() => deleteFlag(id, flag.id)}
                    />
                ))}

                <Text style={styles.section}>Export</Text>
                <View style={styles.group}>
                    <Action icon="musical-notes-outline" label="Full recording"
                        detail="M4A audio" disabled={sharing}
                        onPress={() => share(() => exportService.shareRecording(session))} />
                    <Action icon="document-text-outline" label="Show notes"
                        detail="Timestamps and notes as text" disabled={sharing}
                        onPress={() => share(() => exportService.shareNotes(session))} />
                    <Action icon="pricetags-outline" label="Audacity labels"
                        detail="Your flags, ready for editing on a computer"
                        disabled={sharing || flags.length === 0}
                        onPress={() => share(() => exportService.shareAudacityLabels(session))} />
                    <Action icon="trash-outline" label="Delete recording" danger last
                        onPress={removeRecording} />
                </View>
            </ScrollView>

            <RenameModal
                visible={renaming}
                currentName={session.name}
                onCancel={() => setRenaming(false)}
                onSave={(name) => {
                    renameSession(id, name);
                    setRenaming(false);
                }}
            />
        </SafeAreaView>
    );
};

const Action = ({ icon, label, detail, onPress, disabled, danger, last }) => (
    <Pressable
        style={[styles.action, !last && styles.actionDivider, disabled && styles.disabled]}
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
    >
        <Ionicons name={icon} size={20} color={danger ? THEME.danger : THEME.primaryText} />
        <View style={styles.actionText}>
            <Text style={[styles.actionLabel, danger && { color: THEME.danger }]}>{label}</Text>
            {detail ? <Text style={styles.actionDetail}>{detail}</Text> : null}
        </View>
    </Pressable>
);

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: THEME.bg },
    header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
    heading: { flex: 1 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    name: { color: THEME.text, fontSize: 19, fontWeight: '800', flexShrink: 1 },
    date: { color: THEME.subText, fontSize: 12, marginTop: 2 },
    content: { paddingHorizontal: 16, paddingBottom: 48 },

    times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
    time: { color: THEME.subText, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
    controls: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 16,
    },
    play: {
        width: 68, height: 68, borderRadius: 34, backgroundColor: THEME.primary,
        alignItems: 'center', justifyContent: 'center',
    },
    sideControl: {
        width: 48, height: 48, borderRadius: 24, backgroundColor: THEME.surface,
        borderWidth: 1, borderColor: THEME.border, alignItems: 'center', justifyContent: 'center',
    },
    speed: { color: THEME.text, fontSize: 13, fontWeight: '800' },

    reel: {
        flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, borderRadius: 18,
        backgroundColor: THEME.primaryText,
    },
    reelText: { flex: 1 },
    reelTitle: { color: THEME.bg, fontSize: 17, fontWeight: '900' },
    reelInfo: { color: THEME.bg, fontSize: 12, fontWeight: '600', marginTop: 2 },
    reelButton: {
        width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF66',
        alignItems: 'center', justifyContent: 'center',
    },

    section: { color: THEME.text, fontSize: 16, fontWeight: '800', marginTop: 28, marginBottom: 12 },
    empty: { color: THEME.subText, fontSize: 14, lineHeight: 21 },
    group: {
        backgroundColor: THEME.surface, borderRadius: 16, borderWidth: 1, borderColor: THEME.border,
    },
    action: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
    actionDivider: { borderBottomWidth: 1, borderBottomColor: THEME.border },
    actionText: { flex: 1 },
    actionLabel: { color: THEME.text, fontSize: 15, fontWeight: '600' },
    actionDetail: { color: THEME.subText, fontSize: 12, marginTop: 2 },
    disabled: { opacity: 0.4 },

    missing: {
        flex: 1, backgroundColor: THEME.bg, alignItems: 'center', justifyContent: 'center', gap: 16,
    },
    missingText: { color: THEME.text, fontSize: 16 },
    missingButton: {
        backgroundColor: THEME.primary, borderRadius: 100, paddingHorizontal: 20, paddingVertical: 12,
    },
    missingButtonText: { color: '#FFF', fontWeight: '800' },
});
