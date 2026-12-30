// app/paywall.jsx
//
// Pro subscription paywall — presented whenever a user hits a free-tier limit.
// Designed to feel premium, not pushy. Shows a clear feature comparison and
// highlights the annual plan as the best value.
//
// REVENUE IMPACT NOTES:
//   - Annual plan toggle is shown first (higher LTV, lower churn)
//   - "7-day free trial" copy shown if RevenueCat offering has a trial
//   - "Restore Purchase" is required by App Store guidelines (§3.1.1)

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    StyleSheet, Text, View, Pressable,
    ScrollView, Animated, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { FEATURES } from '../src/constants/features';
import { THEME } from '../src/constants/theme';
import { purchaseService, PRODUCTS } from '../src/services/PurchaseService';
import { useEntitlementStore } from '../src/store/useEntitlementStore';
import { analytics } from '../src/services/AnalyticsService';

// ── Pro feature list ──────────────────────────────────────────────────────────
const PRO_FEATURES = [
    { icon: 'infinite',         label: 'Unlimited sessions',               free: '5 sessions' },
    { icon: 'sparkles',         label: 'AI Transcription (Whisper)',        free: '—' },
    { icon: 'cloud-upload',     label: 'Cloud Backup & Sync',               free: '—' },
    { icon: 'share',            label: 'Export MP3 / WAV / FLAC',           free: 'M4A only' },
    { icon: 'flag',             label: 'Unlimited markers per session',     free: '3 markers' },
    { icon: 'radio',            label: '192kHz high-quality recording',     free: '96kHz' },
];

// ── Feature row ───────────────────────────────────────────────────────────────
const FeatureRow = ({ icon, label, free }) => (
    <View style={styles.featureRow}>
        <View style={styles.featureIconWrap}>
            <Ionicons name={icon} size={16} color={THEME.primary} />
        </View>
        <Text style={styles.featureLabel}>{label}</Text>
        <Text style={styles.featureFree}>{free}</Text>
        <Ionicons name="checkmark-circle" size={20} color={THEME.primary} style={styles.featureCheck} />
    </View>
);

// ── Plan toggle button ─────────────────────────────────────────────────────────
const PlanButton = ({ label, price, badge, selected, onPress }) => (
    <Pressable
        style={[styles.planButton, selected && styles.planButtonSelected]}
        onPress={onPress}
    >
        {badge ? <View style={styles.planBadge}><Text style={styles.planBadgeText}>{badge}</Text></View> : null}
        <Text style={[styles.planLabel, selected && styles.planLabelSelected]}>{label}</Text>
        <Text style={[styles.planPrice, selected && styles.planPriceSelected]}>{price}</Text>
    </Pressable>
);

// ── Main paywall ──────────────────────────────────────────────────────────────
export default function PaywallRoute() {
    // Reachable by deep link, so the route itself has to refuse to show.
    return FEATURES.monetization ? <PaywallScreen /> : <Redirect href="/(tabs)" />;
}

function PaywallScreen() {
    const router = useRouter();
    const isPro = useEntitlementStore((state) => state.isPro);
    const [selectedPlan, setSelectedPlan] = useState(PRODUCTS.PRO_ANNUAL);
    const [offerings, setOfferings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [purchasing, setPurchasing] = useState(false);
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(40)).current;

    // Redirect if already Pro
    useEffect(() => {
        if (isPro) router.back();
    }, [isPro, router]);

    // Fetch offerings and animate in
    useEffect(() => {
        purchaseService.getOfferings().then((pkgs) => {
            setOfferings(pkgs);
            setLoading(false);
            Animated.parallel([
                Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
                Animated.spring(slideAnim, { toValue: 0, tension: 80, friction: 14, useNativeDriver: true }),
            ]).start();
        });
    }, [fadeAnim, slideAnim]);

    // ── Subscribe ───────────────────────────────────────────────────────────────
    const handleSubscribe = useCallback(async () => {
        const pkg = offerings.find((p) => p.identifier === selectedPlan);
        if (!pkg) return;

        setPurchasing(true);
        const { success, userCancelled } = await purchaseService.purchase(pkg);
        setPurchasing(false);

        if (success) {
            router.back();
        } else if (!userCancelled) {
            Alert.alert('Purchase Failed', 'Something went wrong. Please try again or contact support.');
        }
        // userCancelled: silent — they just tapped "Cancel" in the OS dialog
    }, [offerings, selectedPlan, router]);

    // ── Restore ─────────────────────────────────────────────────────────────────
    const handleRestore = useCallback(async () => {
        setPurchasing(true);
        const restored = await purchaseService.restorePurchases();
        setPurchasing(false);
        if (restored) {
            Alert.alert('Restored!', 'Your Pro subscription has been restored.');
            router.back();
        } else {
            Alert.alert('Nothing to Restore', 'No previous Pro purchases found for this account.');
        }
    }, [router]);

    // ── Dismiss ─────────────────────────────────────────────────────────────────
    const handleDismiss = useCallback(() => {
        analytics.paywallDismissed({ trigger: 'close_button' });
        router.back();
    }, [router]);

    return (
        <SafeAreaView style={styles.container}>
            {/* Close button */}
            <Pressable style={styles.closeButton} onPress={handleDismiss} hitSlop={12}>
                <Ionicons name="close" size={22} color={THEME.subText} />
            </Pressable>

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scroll}
            >
                <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
                    {/* Hero */}
                    <View style={styles.hero}>
                        <View style={styles.heroBadge}>
                            <Ionicons name="sparkles" size={14} color={THEME.bg} />
                            <Text style={styles.heroBadgeText}>ScoopCast Pro</Text>
                        </View>
                        <Text style={styles.heroTitle}>Unlock Your{'\n'}Full ScoopCast Studio</Text>
                        <Text style={styles.heroSubtitle}>
                            AI transcription, unlimited recordings, cloud backup — everything a serious field recorder needs.
                        </Text>
                    </View>

                    {/* Feature comparison */}
                    <View style={styles.featureCard}>
                        <View style={styles.featureHeader}>
                            <Text style={styles.featureHeaderLabel}>Feature</Text>
                            <Text style={styles.featureHeaderFree}>Free</Text>
                            <Text style={styles.featureHeaderPro}>Pro</Text>
                        </View>
                        <View style={styles.featureDivider} />
                        {PRO_FEATURES.map((f) => (
                            <FeatureRow key={f.label} {...f} />
                        ))}
                    </View>

                    {/* Plan selector */}
                    <Text style={styles.planSectionTitle}>Choose your plan</Text>
                    {loading ? (
                        <ActivityIndicator color={THEME.primary} style={{ marginVertical: 24 }} />
                    ) : (
                        <View style={styles.planRow}>
                            <PlanButton
                                label="Annual"
                                price={`${offerings.find((p) => p.identifier === PRODUCTS.PRO_ANNUAL)?.product?.priceString ?? '$34.99'} / yr`}
                                badge="BEST VALUE"
                                selected={selectedPlan === PRODUCTS.PRO_ANNUAL}
                                onPress={() => setSelectedPlan(PRODUCTS.PRO_ANNUAL)}
                            />
                            <PlanButton
                                label="Monthly"
                                price={`${offerings.find((p) => p.identifier === PRODUCTS.PRO_MONTHLY)?.product?.priceString ?? '$4.99'} / mo`}
                                selected={selectedPlan === PRODUCTS.PRO_MONTHLY}
                                onPress={() => setSelectedPlan(PRODUCTS.PRO_MONTHLY)}
                            />
                        </View>
                    )}

                    {selectedPlan === PRODUCTS.PRO_ANNUAL && (
                        <Text style={styles.savingsNote}>
                            💰 Save $24.89 vs monthly — just $2.92/month
                        </Text>
                    )}

                    {/* CTA */}
                    <Pressable
                        style={[styles.ctaButton, purchasing && styles.ctaButtonDisabled]}
                        onPress={handleSubscribe}
                        disabled={purchasing || loading}
                    >
                        {purchasing ? (
                            <ActivityIndicator color={THEME.bg} />
                        ) : (
                            <>
                                <Ionicons name="lock-open" size={18} color={THEME.bg} />
                                <Text style={styles.ctaText}>Start Pro Now</Text>
                            </>
                        )}
                    </Pressable>

                    {/* Legal */}
                    <Text style={styles.legal}>
                        Subscription auto-renews. Cancel anytime in App Store / Google Play settings.
                    </Text>

                    {/* Restore link */}
                    <Pressable onPress={handleRestore} style={styles.restoreButton}>
                        <Text style={styles.restoreText}>Restore Purchase</Text>
                    </Pressable>
                </Animated.View>
            </ScrollView>
        </SafeAreaView>
    );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: THEME.bg },
    closeButton: {
        alignSelf: 'flex-end',
        padding: 16,
    },
    scroll: {
        paddingHorizontal: 24,
        paddingBottom: 48,
    },

    // Hero
    hero: { alignItems: 'center', marginBottom: 32 },
    heroBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: THEME.primary,
        borderRadius: 100,
        paddingHorizontal: 14,
        paddingVertical: 6,
        gap: 6,
        marginBottom: 20,
    },
    heroBadgeText: { color: THEME.bg, fontWeight: '800', fontSize: 12, letterSpacing: 1 },
    heroTitle: {
        fontSize: 32,
        fontWeight: '900',
        color: THEME.text,
        textAlign: 'center',
        lineHeight: 40,
        marginBottom: 12,
    },
    heroSubtitle: {
        fontSize: 15,
        color: THEME.subText,
        textAlign: 'center',
        lineHeight: 22,
    },

    // Feature card
    featureCard: {
        backgroundColor: THEME.surface,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#2A2A35',
        padding: 16,
        marginBottom: 28,
    },
    featureHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingBottom: 10,
    },
    featureHeaderLabel: { flex: 1, color: THEME.subText, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
    featureHeaderFree: { width: 60, textAlign: 'center', color: THEME.subText, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
    featureHeaderPro: { width: 40, textAlign: 'center', color: THEME.primary, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
    featureDivider: { height: 1, backgroundColor: '#2A2A35', marginBottom: 10 },
    featureRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        gap: 10,
    },
    featureIconWrap: {
        width: 28,
        height: 28,
        borderRadius: 8,
        backgroundColor: THEME.primary + '18',
        justifyContent: 'center',
        alignItems: 'center',
    },
    featureLabel: { flex: 1, color: THEME.text, fontSize: 13, fontWeight: '500' },
    featureFree: { width: 60, textAlign: 'center', color: THEME.subText, fontSize: 12 },
    featureCheck: { width: 40, textAlign: 'center' },

    // Plans
    planSectionTitle: {
        color: THEME.subText,
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 1.5,
        marginBottom: 12,
    },
    planRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
    planButton: {
        flex: 1,
        backgroundColor: THEME.surface,
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: '#2A2A35',
        padding: 16,
        alignItems: 'center',
        overflow: 'hidden',
        position: 'relative',
    },
    planButtonSelected: {
        borderColor: THEME.primary,
        backgroundColor: THEME.primary + '12',
    },
    planBadge: {
        position: 'absolute',
        top: 0,
        right: 0,
        backgroundColor: THEME.primary,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderBottomLeftRadius: 10,
    },
    planBadgeText: { color: THEME.bg, fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
    planLabel: { color: THEME.subText, fontSize: 12, fontWeight: '700', marginTop: 8 },
    planLabelSelected: { color: THEME.primary },
    planPrice: { color: THEME.text, fontSize: 17, fontWeight: '800', marginTop: 4 },
    planPriceSelected: { color: THEME.text },
    savingsNote: {
        textAlign: 'center',
        color: THEME.primary,
        fontSize: 13,
        fontWeight: '600',
        marginBottom: 24,
    },

    // CTA
    ctaButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: THEME.primary,
        borderRadius: 100,
        height: 60,
        gap: 10,
        marginBottom: 14,
        shadowColor: THEME.primary,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.35,
        shadowRadius: 20,
        elevation: 10,
    },
    ctaButtonDisabled: { opacity: 0.6 },
    ctaText: { color: THEME.bg, fontSize: 18, fontWeight: '800' },

    // Legal
    legal: {
        color: THEME.subText,
        fontSize: 11,
        textAlign: 'center',
        lineHeight: 16,
        marginBottom: 16,
    },
    restoreButton: { alignItems: 'center', paddingVertical: 8 },
    restoreText: { color: THEME.subText, fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
});
