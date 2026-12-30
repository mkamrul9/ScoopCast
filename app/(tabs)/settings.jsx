// app/(tabs)/settings.jsx  →  Tab 3: Settings

import React, { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';

import { FEATURES } from '../../src/constants/features';
import { THEME, tabBarSpace } from '../../src/constants/theme';
import { useDeleteRecording } from '../../src/hooks/useDeleteRecording';
import { recordingsSize } from '../../src/services/FileManager';
import { useEntitlementStore } from '../../src/store/useEntitlementStore';
import { useSessionStore } from '../../src/store/useSessionStore';
import { LOOK_BACK_CHOICES, useSettingsStore } from '../../src/store/useSettingsStore';
import { formatBytes, plural } from '../../src/utils/format';

const PRIVACY_URL = 'https://github.com/mkamrul9/ScoopCast/blob/main/PRIVACY.md';
const SUPPORT_URL = 'https://github.com/mkamrul9/ScoopCast/issues';

const Section = ({ title, children }) => (
    <>
        <Text style={styles.sectionTitle}>{title}</Text>
        <View style={styles.group}>{children}</View>
    </>
);

const Row = ({ icon, label, detail, right, onPress, danger, last }) => (
    <Pressable
        style={[styles.row, !last && styles.divider]}
        onPress={onPress}
        disabled={!onPress}
        // Grouping a row that only holds a switch would hide the switch from VoiceOver.
        accessible={Boolean(onPress)}
        accessibilityRole={onPress ? 'button' : undefined}
    >
        <Ionicons name={icon} size={20} color={danger ? THEME.danger : THEME.primaryText} />
        <View style={styles.rowText}>
            <Text style={[styles.label, danger && { color: THEME.danger }]}>{label}</Text>
            {detail ? <Text style={styles.detail}>{detail}</Text> : null}
        </View>
        {right}
    </Pressable>
);

const Toggle = ({ label, value, onChange }) => (
    <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: THEME.border, true: THEME.primary }}
        thumbColor="#FFF"
        accessibilityLabel={label}
    />
);

export default function SettingsScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const isPro = useEntitlementStore((state) => state.isPro);
    const sessions = useSessionStore((state) => state.sessions);
    const { lookBackSeconds, highQuality, biometricDelete, update } = useSettingsStore();
    const deleteRecordings = useDeleteRecording();
    const [bytes, setBytes] = useState(0);

    useFocusEffect(useCallback(() => setBytes(recordingsSize(sessions)), [sessions]));

    return (
        <SafeAreaView edges={['top']} style={styles.container}>
            <Text style={styles.title}>Settings</Text>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.content, { paddingBottom: tabBarSpace(insets.bottom) }]}
            >
                {FEATURES.monetization && !isPro && (
                    <Pressable style={styles.proBanner} onPress={() => router.push('/paywall')}
                        accessibilityRole="button">
                        <Text style={styles.proBannerText}>Upgrade to Pro</Text>
                        <Ionicons name="chevron-forward" size={18} color="#FFF" />
                    </Pressable>
                )}

                <Section title="Flags">
                    <View style={styles.lookBack}>
                        <Text style={styles.label}>Look-back</Text>
                        <Text style={styles.detail}>
                            How much of what was just said a flag keeps
                        </Text>
                        <View style={styles.choices}>
                            {LOOK_BACK_CHOICES.map((seconds) => {
                                const active = seconds === lookBackSeconds;
                                return (
                                    <Pressable
                                        key={seconds}
                                        style={[styles.choice, active && styles.choiceActive]}
                                        onPress={() => update({ lookBackSeconds: seconds })}
                                        accessibilityRole="radio"
                                        accessibilityState={{ checked: active }}
                                        accessibilityLabel={`${seconds} seconds`}
                                    >
                                        <Text style={[styles.choiceText, active && styles.choiceTextActive]}>
                                            {seconds}s
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                    </View>
                </Section>

                <Section title="Recording">
                    <Row
                        icon="mic-outline"
                        label="High quality"
                        detail={highQuality ? 'About 58 MB per hour' : 'About 29 MB per hour'}
                        last
                        right={(
                            <Toggle label="High quality" value={highQuality}
                                onChange={(value) => update({ highQuality: value })} />
                        )}
                    />
                </Section>

                <Section title="Privacy and storage">
                    <Row
                        icon="lock-closed-outline"
                        label="Stays on this device"
                        detail="No account and no uploads. A recording only leaves when you share it."
                    />
                    <Row
                        icon="finger-print-outline"
                        label="Unlock to delete"
                        detail="Ask for your face, fingerprint or passcode first"
                        right={(
                            <Toggle label="Unlock to delete" value={biometricDelete}
                                onChange={(value) => update({ biometricDelete: value })} />
                        )}
                    />
                    <Row
                        icon="folder-outline"
                        label="Storage used"
                        detail={`${plural(sessions.length, 'recording')} · ${formatBytes(bytes)}`}
                        last={sessions.length === 0}
                    />
                    {sessions.length > 0 && (
                        <Row icon="trash-outline" label="Delete all recordings" danger last
                            onPress={() => deleteRecordings(sessions)} />
                    )}
                </Section>

                <Section title="About">
                    <Row icon="document-text-outline" label="Privacy policy"
                        onPress={() => Linking.openURL(PRIVACY_URL)} />
                    <Row icon="chatbubble-outline" label="Report a problem"
                        onPress={() => Linking.openURL(SUPPORT_URL)} />
                    <Row icon="information-circle-outline" label="Version" last
                        right={<Text style={styles.detail}>{Constants.expoConfig?.version}</Text>} />
                </Section>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: THEME.bg },
    title: {
        fontSize: 28, fontWeight: '900', color: THEME.text, paddingHorizontal: 20, paddingTop: 16,
    },
    content: { paddingHorizontal: 16 },
    sectionTitle: {
        color: THEME.text, fontSize: 15, fontWeight: '800', marginTop: 26, marginBottom: 10, marginLeft: 4,
    },
    group: {
        backgroundColor: THEME.surface, borderRadius: 16, borderWidth: 1, borderColor: THEME.border,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, minHeight: 56 },
    divider: { borderBottomWidth: 1, borderBottomColor: THEME.border },
    rowText: { flex: 1 },
    label: { color: THEME.text, fontSize: 15, fontWeight: '600' },
    detail: { color: THEME.subText, fontSize: 13, marginTop: 2, lineHeight: 18 },

    lookBack: { padding: 14 },
    choices: { flexDirection: 'row', gap: 8, marginTop: 12 },
    choice: {
        flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 12,
        borderWidth: 1, borderColor: THEME.border,
    },
    choiceActive: { backgroundColor: THEME.primary, borderColor: THEME.primary },
    choiceText: { color: THEME.subText, fontSize: 14, fontWeight: '700' },
    choiceTextActive: { color: '#FFF' },

    proBanner: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        backgroundColor: THEME.primary, borderRadius: 16, padding: 16, marginTop: 16,
    },
    proBannerText: { color: '#FFF', fontSize: 15, fontWeight: '800' },
});
