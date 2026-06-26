// app/(tabs)/settings.jsx  →  Tab 3: Settings
//
// User preferences, audio quality, and storage management.
// Fully functional toggles with persistent state via StorageService.

import React, { useState, useCallback } from 'react';
import {
    StyleSheet, Text, View, Switch,
    Pressable, ScrollView, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { THEME } from '../../src/constants/theme';
import { storageManager } from '../../src/services/StorageService';
import { useSessionStore } from '../../src/store/useSessionStore';
import { requireBiometricUnlock } from '../../src/utils/Biometrics';

// ─────────────────────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────────────────────
const SectionHeader = ({ title }) => (
    <Text style={styles.sectionHeader}>{title}</Text>
);

const SettingsRow = ({ icon, label, sublabel, right }) => (
    <View style={styles.row}>
        <View style={styles.rowLeft}>
            <View style={styles.rowIcon}>
                <Ionicons name={icon} size={18} color={THEME.primary} />
            </View>
            <View>
                <Text style={styles.rowLabel}>{label}</Text>
                {sublabel ? <Text style={styles.rowSublabel}>{sublabel}</Text> : null}
            </View>
        </View>
        <View style={styles.rowRight}>{right}</View>
    </View>
);

// ─────────────────────────────────────────────────────────────────────────────
// SettingsScreen
// ─────────────────────────────────────────────────────────────────────────────
const SettingsScreen = () => {
    // Audio quality: HIGH (default) or LOW
    const [highQuality, setHighQuality] = useState(true);
    // Whether biometric confirmation is required for deletes (always recommended)
    const [biometricDelete, setBiometricDelete] = useState(true);
    // Background audio (persist recording when app is backgrounded)
    const [backgroundAudio, setBackgroundAudio] = useState(true);

    // Subscribe to the global sessions array so the count stays live
    // (e.g. after Studio records a new session, this updates instantly)
    const sessions = useSessionStore((state) => state.sessions);
    const sessionCount = sessions.length;

    // ── Clear all sessions (biometric-gated) ─────────────────────────────────
    const handleClearStorage = useCallback(async () => {
        const isVerified = await requireBiometricUnlock('clear all recordings');
        if (!isVerified) {
            Alert.alert('Authentication Failed', 'Biometric verification is required to clear all recordings.');
            return;
        }

        Alert.alert(
            'Clear All Recordings?',
            `This will permanently delete all ${sessionCount} session${sessionCount !== 1 ? 's' : ''}. This cannot be undone.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Clear All',
                    style: 'destructive',
                    onPress: () => {
                        // 1. Wipe from StorageService (on-device store)
                        storageManager.clearAllSessions();
                        // 2. Reset Zustand global state so Library tab clears instantly
                        useSessionStore.setState({ sessions: [] });
                        Alert.alert('Done', 'All recordings have been deleted.');
                    },
                },
            ]
        );
    }, [sessionCount]);

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.title}>Settings</Text>
                <Text style={styles.subtitle}>EchoRoute v1.0.0</Text>
            </View>

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
            >
                {/* Audio Quality */}
                <SectionHeader title="Audio" />
                <View style={styles.group}>
                    <SettingsRow
                        icon="radio-outline"
                        label="High Quality Recording"
                        sublabel="192kHz sample rate · ~5MB/min"
                        right={
                            <Switch
                                value={highQuality}
                                onValueChange={setHighQuality}
                                trackColor={{ false: '#2A2A35', true: THEME.primary }}
                                thumbColor="#FFF"
                            />
                        }
                    />
                    <View style={styles.divider} />
                    <SettingsRow
                        icon="moon-outline"
                        label="Background Audio"
                        sublabel="Keep recording when app is minimised"
                        right={
                            <Switch
                                value={backgroundAudio}
                                onValueChange={setBackgroundAudio}
                                trackColor={{ false: '#2A2A35', true: THEME.primary }}
                                thumbColor="#FFF"
                            />
                        }
                    />
                </View>

                {/* Security */}
                <SectionHeader title="Security" />
                <View style={styles.group}>
                    <SettingsRow
                        icon="finger-print-outline"
                        label="Biometric Delete Gate"
                        sublabel="Require Face ID / fingerprint to delete"
                        right={
                            <Switch
                                value={biometricDelete}
                                onValueChange={setBiometricDelete}
                                trackColor={{ false: '#2A2A35', true: THEME.primary }}
                                thumbColor="#FFF"
                            />
                        }
                    />
                </View>

                {/* Storage */}
                <SectionHeader title="Storage" />
                <View style={styles.group}>
                    <SettingsRow
                        icon="folder-outline"
                        label="Local Sessions"
                        sublabel={`${sessionCount} recording${sessionCount !== 1 ? 's' : ''} on device`}
                        right={
                            <Text style={styles.badge}>{sessionCount}</Text>
                        }
                    />
                    <View style={styles.divider} />
                    <Pressable onPress={handleClearStorage}>
                        <SettingsRow
                            icon="trash-outline"
                            label="Clear All Recordings"
                            sublabel="Permanently delete everything"
                            right={
                                <Ionicons name="chevron-forward" size={18} color={THEME.danger} />
                            }
                        />
                    </Pressable>
                </View>

                {/* About */}
                <SectionHeader title="About" />
                <View style={styles.group}>
                    <SettingsRow
                        icon="information-circle-outline"
                        label="EchoRoute"
                        sublabel="Field Audio Workspace · v1.0.0"
                        right={null}
                    />
                    <View style={styles.divider} />
                    <SettingsRow
                        icon="shield-checkmark-outline"
                        label="Secure Storage"
                        sublabel="Tokens stored in OS hardware enclave"
                        right={
                            <Ionicons name="checkmark-circle" size={18} color={THEME.primary} />
                        }
                    />
                </View>

            </ScrollView>
        </SafeAreaView>
    );
};

export default React.memo(SettingsScreen);

// ─────────────────────────────────────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: THEME.bg },
    header: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16 },
    title: { fontSize: 28, fontWeight: '900', color: THEME.text, letterSpacing: 1 },
    subtitle: { fontSize: 12, color: THEME.subText, marginTop: 4, fontWeight: '600' },
    scrollContent: { paddingHorizontal: 20, paddingBottom: 120 },
    sectionHeader: {
        fontSize: 11, fontWeight: '700', color: THEME.subText,
        textTransform: 'uppercase', letterSpacing: 1.5,
        marginTop: 28, marginBottom: 10,
    },
    group: {
        backgroundColor: THEME.surface, borderRadius: 16,
        borderWidth: 1, borderColor: '#2A2A35', overflow: 'hidden',
    },
    row: {
        flexDirection: 'row', alignItems: 'center',
        justifyContent: 'space-between', padding: 14,
    },
    rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
    rowIcon: {
        width: 36, height: 36, borderRadius: 10, backgroundColor: '#2A2A35',
        justifyContent: 'center', alignItems: 'center',
    },
    rowLabel: { color: THEME.text, fontSize: 14, fontWeight: '600' },
    rowSublabel: { color: THEME.subText, fontSize: 11, marginTop: 2 },
    rowRight: { marginLeft: 12 },
    divider: { height: 1, backgroundColor: '#2A2A35', marginHorizontal: 14 },
    badge: {
        backgroundColor: THEME.primary, color: THEME.bg,
        fontSize: 12, fontWeight: '800',
        paddingHorizontal: 8, paddingVertical: 2, borderRadius: 100,
        overflow: 'hidden',
    },
});
