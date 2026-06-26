// src/components/MarkerTimeline.jsx
//
// Horizontal timeline strip that appears below the waveform stage during
// active recording. Each newly-dropped marker slides in with a native spring
// physics effect courtesy of LayoutAnimation — zero JavaScript math required.
//
// The FlatList is `inverted` so the most-recently dropped marker always
// appears on the left edge, pushing older markers rightward.

import React, { useEffect } from 'react';
import {
    StyleSheet,
    Text,
    View,
    FlatList,
    Platform,
    UIManager,
    LayoutAnimation,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { THEME } from '../constants/theme';

// Android requires an explicit opt-in to enable LayoutAnimation.
// This is a module-level side-effect that only runs once.
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

const formatTime = (millis) => {
    const totalSeconds = Math.floor(millis / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
};

const MarkerPill = React.memo(({ item }) => (
    <View style={styles.markerPill}>
        <View style={styles.iconCircle}>
            <Ionicons name="flag" size={14} color={THEME.bg} />
        </View>
        <View style={styles.textContainer}>
            <Text style={styles.timeText}>{formatTime(item.time)}</Text>
            <Text style={styles.labelText}>Highlight</Text>
        </View>
    </View>
));
MarkerPill.displayName = 'MarkerPill';

const keyExtractor = (item) => item.id;
const renderItem = ({ item }) => <MarkerPill item={item} />;

export const MarkerTimeline = ({ markers }) => {
    // Every time a new marker is added, trigger a native spring animation
    // for ALL subsequent layout changes in this render cycle.
    useEffect(() => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.spring);
    }, [markers.length]);

    if (markers.length === 0) {
        return (
            <View style={styles.emptyContainer}>
                <Ionicons name="flag-outline" size={20} color={THEME.subText} />
                <Text style={styles.emptyText}>Double-tap stage to drop a marker</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <FlatList
                data={markers}
                keyExtractor={keyExtractor}
                renderItem={renderItem}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
                // Inverted so newest markers appear on the left
                inverted
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        height: 80,
        width: '100%',
        justifyContent: 'center',
        borderTopWidth: 1,
        borderTopColor: '#2A2A35',
        backgroundColor: 'rgba(26, 26, 36, 0.5)',
    },
    scrollContent: {
        paddingHorizontal: 20,
        alignItems: 'center',
    },
    emptyContainer: {
        height: 80,
        width: '100%',
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        borderTopWidth: 1,
        borderTopColor: '#2A2A35',
        gap: 8,
    },
    emptyText: {
        color: THEME.subText,
        fontSize: 13,
        fontWeight: '500',
    },
    markerPill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: THEME.surface,
        padding: 6,
        paddingRight: 16,
        borderRadius: 100,
        marginLeft: 12, // Left margin because the list is inverted
        borderWidth: 1,
        borderColor: '#3A3A4A',
    },
    iconCircle: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: THEME.primary,
        justifyContent: 'center',
        alignItems: 'center',
    },
    textContainer: {
        marginLeft: 10,
    },
    timeText: {
        color: THEME.text,
        fontWeight: 'bold',
        fontSize: 14,
        fontVariant: ['tabular-nums'],
    },
    labelText: {
        color: THEME.subText,
        fontSize: 10,
        textTransform: 'uppercase',
        fontWeight: '600',
        letterSpacing: 0.5,
    },
});
