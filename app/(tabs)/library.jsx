// app/(tabs)/library.jsx  →  Tab 2: Library
//
// Two ways back into what was recorded: by recording, or by moment. "Moments"
// lists every flag from every recording, so it grows into a personal quote bank.

import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { THEME, tabBarSpace } from '../../src/constants/theme';
import { useSessionStore } from '../../src/store/useSessionStore';
import { FLAG_TYPES, allMoments, flagTitle, flagType, matchesQuery } from '../../src/utils/flags';
import { formatDate, formatTime, plural } from '../../src/utils/format';
import { downsample } from '../../src/utils/levels';

const MiniWave = ({ peaks }) => (
    <View style={styles.miniWave}>
        {downsample(peaks, 28).map((level, i) => (
            <View key={i} style={[styles.miniBar, { height: Math.max(3, level * 28) }]} />
        ))}
    </View>
);

const SessionCard = React.memo(({ session, onPress }) => (
    <Pressable style={styles.card} onPress={onPress} accessibilityRole="button">
        <View style={styles.cardText}>
            <Text style={styles.cardTitle} numberOfLines={1}>{session.name}</Text>
            <Text style={styles.cardInfo}>
                {formatTime(session.duration)} · {formatDate(session.date)}
            </Text>
            {session.markers?.length > 0 && (
                <View style={styles.flagSummary}>
                    <Ionicons name="flag" size={11} color={THEME.primaryText} />
                    <Text style={styles.flagSummaryText}>{plural(session.markers.length, 'moment')}</Text>
                </View>
            )}
        </View>
        {session.peaks?.length > 0 && <MiniWave peaks={session.peaks} />}
        <Ionicons name="chevron-forward" size={18} color={THEME.subText} />
    </Pressable>
));
SessionCard.displayName = 'SessionCard';

const MomentCard = React.memo(({ flag, session, onPress }) => {
    const type = flagType(flag.type);
    return (
        <Pressable style={styles.card} onPress={onPress} accessibilityRole="button">
            <View style={[styles.momentIcon, { backgroundColor: `${type.color}22` }]}>
                <Ionicons name={type.icon} size={16} color={type.color} />
            </View>
            <View style={styles.cardText}>
                <Text style={styles.cardTitle} numberOfLines={2}>{flagTitle(flag)}</Text>
                <Text style={styles.cardInfo} numberOfLines={1}>
                    {formatTime(flag.start)} · {session.name}
                </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={THEME.subText} />
        </Pressable>
    );
});
MomentCard.displayName = 'MomentCard';

const Empty = ({ icon, title, text }) => (
    <View style={styles.empty}>
        <Ionicons name={icon} size={36} color={THEME.subText} />
        <Text style={styles.emptyTitle}>{title}</Text>
        <Text style={styles.emptyText}>{text}</Text>
    </View>
);

export default function LibraryScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const sessions = useSessionStore((state) => state.sessions);
    const [view, setView] = useState('recordings');
    const [query, setQuery] = useState('');
    const [type, setType] = useState(null);

    const moments = useMemo(() => allMoments(sessions), [sessions]);
    const items = useMemo(() => {
        if (view === 'recordings') return sessions.filter((s) => matchesQuery(s, query));
        const needle = query.trim().toLowerCase();
        return moments.filter(({ flag, session }) =>
            (!type || flag.type === type)
            && (!needle || `${flagTitle(flag)} ${session.name}`.toLowerCase().includes(needle)));
    }, [view, sessions, moments, query, type]);

    const empty = query || type
        ? { icon: 'search', title: 'No matches', text: 'Try a different word or filter.' }
        : view === 'recordings'
            ? {
                icon: 'mic-outline', title: 'No recordings yet',
                text: 'Record something in Studio and it will show up here.',
            }
            : {
                icon: 'flag-outline', title: 'No moments yet',
                text: 'Flag something while recording and it lands here, ready to replay or share.',
            };

    return (
        <SafeAreaView edges={['top']} style={styles.container}>
            <Text style={styles.title}>Library</Text>

            <View style={styles.tabs} accessibilityRole="tablist">
                {[['recordings', 'Recordings', sessions.length], ['moments', 'Moments', moments.length]]
                    .map(([key, label, count]) => (
                        <Pressable
                            key={key}
                            style={[styles.tab, view === key && styles.tabActive]}
                            onPress={() => { setView(key); setType(null); }}
                            accessibilityRole="tab"
                            accessibilityState={{ selected: view === key }}
                        >
                            <Text style={[styles.tabText, view === key && styles.tabTextActive]}>
                                {label} {count > 0 ? count : ''}
                            </Text>
                        </Pressable>
                    ))}
            </View>

            {sessions.length > 0 && (
                <View style={styles.search}>
                    <Ionicons name="search" size={16} color={THEME.subText} />
                    <TextInput
                        style={styles.searchInput}
                        value={query}
                        onChangeText={setQuery}
                        placeholder="Search names and notes"
                        placeholderTextColor={THEME.subText}
                        accessibilityLabel="Search names and notes"
                        returnKeyType="search"
                        autoCorrect={false}
                    />
                    {query !== '' && (
                        <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityRole="button"
                            accessibilityLabel="Clear search">
                            <Ionicons name="close-circle" size={18} color={THEME.subText} />
                        </Pressable>
                    )}
                </View>
            )}

            {view === 'moments' && moments.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false}
                    style={styles.filters} contentContainerStyle={styles.filtersContent}>
                    {FLAG_TYPES.map((option) => {
                        const active = type === option.id;
                        return (
                            <Pressable
                                key={option.id}
                                onPress={() => setType(active ? null : option.id)}
                                style={[styles.filter, active && {
                                    borderColor: option.color, backgroundColor: `${option.color}22`,
                                }]}
                                accessibilityRole="button"
                                accessibilityState={{ selected: active }}
                            >
                                <Ionicons name={option.icon} size={13} color={option.color} />
                                <Text style={styles.filterText}>{option.label}</Text>
                            </Pressable>
                        );
                    })}
                </ScrollView>
            )}

            <FlatList
                key={view}
                data={items}
                keyExtractor={(item) => item.key ?? item.id}
                renderItem={({ item }) => (view === 'recordings'
                    ? <SessionCard session={item} onPress={() => router.push(`/session/${item.id}`)} />
                    : (
                        <MomentCard
                            flag={item.flag}
                            session={item.session}
                            onPress={() => router.push(`/session/${item.session.id}?flag=${item.flag.id}`)}
                        />
                    ))}
                ListEmptyComponent={<Empty {...empty} />}
                contentContainerStyle={[styles.list, { paddingBottom: tabBarSpace(insets.bottom) }]}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                showsVerticalScrollIndicator={false}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: THEME.bg },
    title: {
        fontSize: 28, fontWeight: '900', color: THEME.text, paddingHorizontal: 20, paddingTop: 16,
    },

    tabs: {
        flexDirection: 'row', marginHorizontal: 16, marginTop: 16, padding: 4,
        backgroundColor: THEME.surface, borderRadius: 14,
    },
    tab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10 },
    tabActive: { backgroundColor: THEME.surfaceHigh },
    tabText: { color: THEME.subText, fontSize: 14, fontWeight: '700' },
    tabTextActive: { color: THEME.text },

    search: {
        flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 12,
        paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: THEME.border,
    },
    searchInput: { flex: 1, color: THEME.text, fontSize: 15, paddingVertical: 11 },

    filters: { flexGrow: 0, marginTop: 12 },
    filtersContent: { gap: 8, paddingHorizontal: 16 },
    filter: {
        flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: THEME.border,
        borderRadius: 100, paddingHorizontal: 12, paddingVertical: 8,
    },
    filterText: { color: THEME.text, fontSize: 12, fontWeight: '700' },

    list: { flexGrow: 1, padding: 16, gap: 10 },
    card: {
        flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14,
        backgroundColor: THEME.surface, borderRadius: 18, borderWidth: 1, borderColor: THEME.border,
    },
    cardText: { flex: 1 },
    cardTitle: { color: THEME.text, fontSize: 15, fontWeight: '700' },
    cardInfo: { color: THEME.subText, fontSize: 12, marginTop: 4 },
    flagSummary: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
    flagSummaryText: { color: THEME.primaryText, fontSize: 12, fontWeight: '700' },
    miniWave: { flexDirection: 'row', alignItems: 'center', height: 28, gap: 1 },
    miniBar: { width: 2, borderRadius: 1, backgroundColor: THEME.primary },
    momentIcon: {
        width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    },

    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 },
    emptyTitle: { color: THEME.text, fontSize: 18, fontWeight: '800' },
    emptyText: { color: THEME.subText, fontSize: 14, lineHeight: 21, textAlign: 'center' },
});
