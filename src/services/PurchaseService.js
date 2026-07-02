// src/services/PurchaseService.js
//
// RevenueCat integration — the single file that owns all in-app purchase logic.
// Every other component calls methods here; none import react-native-purchases directly.
//
// SETUP (run these once):
//   1. npm install react-native-purchases
//   2. Add to app.json plugins: ["react-native-purchases"]
//   3. Set REVENUECAT_APPLE_KEY and REVENUECAT_GOOGLE_KEY in your EAS secrets:
//      eas secret:create --name REVENUECAT_APPLE_KEY --value "appl_xxxxxxxxx"
//      eas secret:create --name REVENUECAT_GOOGLE_KEY --value "goog_xxxxxxxxx"
//   4. Uncomment the Purchases import block below
//
// SANDBOX TESTING:
//   - iOS: Use a Sandbox Apple ID in Settings > App Store > Sandbox Account
//   - Android: Use a test account in Google Play Console
//   - RevenueCat dashboard shows sandbox purchases in real time

// ─── PRODUCTION: Uncomment when react-native-purchases is installed ───────────
// import Purchases, { LOG_LEVEL } from 'react-native-purchases';
// import { Platform } from 'react-native';
// ─────────────────────────────────────────────────────────────────────────────

import { useEntitlementStore } from '../store/useEntitlementStore';
import { analytics } from './AnalyticsService';
import { crashReporter } from './CrashReportingService';

// ── Product IDs — must match exactly what you create in App Store Connect / Play Console
export const PRODUCTS = {
    PRO_MONTHLY: 'scoopcast_pro_monthly',   // $4.99/month
    PRO_ANNUAL: 'scoopcast_pro_annual',      // $34.99/year (~$2.92/month)
};

class PurchaseService {
    constructor() {
        this._initialized = false;
    }

    /**
     * Initialize RevenueCat. Call once from app/_layout.jsx on boot.
     * Safe to call multiple times — guarded by _initialized flag.
     */
    async init() {
        if (this._initialized) return;

        try {
            // ─── PRODUCTION ───────────────────────────────────────────────────
            // if (__DEV__) Purchases.setLogLevel(LOG_LEVEL.DEBUG);
            //
            // const apiKey = Platform.select({
            //   ios: process.env.EXPO_PUBLIC_REVENUECAT_APPLE_KEY,
            //   android: process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_KEY,
            // });
            //
            // Purchases.configure({ apiKey });
            //
            // // Listen for real-time entitlement changes (e.g. subscription expires)
            // Purchases.addCustomerInfoUpdateListener((customerInfo) => {
            //   this._syncEntitlements(customerInfo);
            // });
            // ─────────────────────────────────────────────────────────────────

            this._initialized = true;
            crashReporter.log('PurchaseService initialized');

            // Hydrate entitlements from the last known state
            await this.syncEntitlements();
        } catch (error) {
            crashReporter.captureException(error, { source: 'PurchaseService.init' });
            // Mark as loaded even on error so paywall/gates don't spin forever
            useEntitlementStore.getState().setLoaded();
        }
    }

    /**
     * Fetch the latest CustomerInfo from RevenueCat and update the store.
     * Call this on app foreground as well, to catch expired subs.
     */
    async syncEntitlements() {
        try {
            // ─── PRODUCTION ───────────────────────────────────────────────────
            // const customerInfo = await Purchases.getCustomerInfo();
            // this._syncEntitlements(customerInfo);
            // ─────────────────────────────────────────────────────────────────

            // Stub: default to free tier until real SDK is installed
            useEntitlementStore.getState().setEntitlement({
                isPro: false,
                activeProductId: null,
                expirationDate: null,
            });
        } catch (error) {
            crashReporter.captureException(error, { source: 'PurchaseService.syncEntitlements' });
            useEntitlementStore.getState().setLoaded();
        }
    }

    /**
     * Fetch available packages from RevenueCat for display on the paywall.
     *
     * @returns {Promise<Array>} Array of RevenueCat Package objects (or stubs)
     */
    async getOfferings() {
        try {
            // ─── PRODUCTION ───────────────────────────────────────────────────
            // const offerings = await Purchases.getOfferings();
            // return offerings.current?.availablePackages ?? [];
            // ─────────────────────────────────────────────────────────────────

            // Stub offerings for UI development
            return [
                { identifier: PRODUCTS.PRO_MONTHLY, product: { priceString: '$4.99', title: 'Pro Monthly' } },
                { identifier: PRODUCTS.PRO_ANNUAL,  product: { priceString: '$34.99', title: 'Pro Annual' } },
            ];
        } catch (error) {
            crashReporter.captureException(error, { source: 'PurchaseService.getOfferings' });
            return [];
        }
    }

    /**
     * Purchase a RevenueCat package (shown on paywall).
     *
     * @param {Object} pkg - A RevenueCat Package object from getOfferings()
     * @returns {Promise<{ success: boolean, userCancelled: boolean }>}
     */
    async purchase(pkg) {
        analytics.purchaseStarted({ plan: pkg.identifier });

        try {
            // ─── PRODUCTION ───────────────────────────────────────────────────
            // const { customerInfo } = await Purchases.purchasePackage(pkg);
            // this._syncEntitlements(customerInfo);
            // analytics.purchaseCompleted({ plan: pkg.identifier, revenueUsd: pkg.product.price });
            // return { success: true, userCancelled: false };
            // ─────────────────────────────────────────────────────────────────

            return { success: false, userCancelled: false }; // Stub
        } catch (error) {
            if (!error.userCancelled) {
                crashReporter.captureException(error, { source: 'PurchaseService.purchase' });
            }
            return { success: false, userCancelled: error.userCancelled ?? false };
        }
    }

    /**
     * Restore previous purchases (required by App Store guidelines).
     *
     * @returns {Promise<boolean>} true if Pro entitlement was restored
     */
    async restorePurchases() {
        try {
            // ─── PRODUCTION ───────────────────────────────────────────────────
            // const customerInfo = await Purchases.restorePurchases();
            // this._syncEntitlements(customerInfo);
            // const isPro = this._isPro(customerInfo);
            // return isPro;
            // ─────────────────────────────────────────────────────────────────

            return false; // Stub
        } catch (error) {
            crashReporter.captureException(error, { source: 'PurchaseService.restorePurchases' });
            return false;
        }
    }

    // ── Internal helpers ──────────────────────────────────────────────────────

    _syncEntitlements(customerInfo) {
        const isPro = this._isPro(customerInfo);
        const proEntitlement = customerInfo.entitlements.active['pro'];
        useEntitlementStore.getState().setEntitlement({
            isPro,
            activeProductId: proEntitlement?.productIdentifier ?? null,
            expirationDate: proEntitlement?.expirationDate ?? null,
        });
    }

    _isPro(customerInfo) {
        return 'pro' in (customerInfo?.entitlements?.active ?? {});
    }
}

export const purchaseService = new PurchaseService();
