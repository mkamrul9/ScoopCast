// src/services/CrashReportingService.js
//
// Crash reporting abstraction — wraps Sentry so the rest of the codebase
// never imports Sentry directly. This way swapping providers costs one file.
//
// HOW TO ACTIVATE SENTRY:
//   1. npm install @sentry/react-native
//   2. npx @sentry/wizard@latest -i reactNative
//   3. Uncomment the Sentry import block below
//   4. Replace YOUR_SENTRY_DSN with your project DSN from sentry.io
//   5. In app/_layout.jsx, call: crashReporter.wrap(RootLayout)
//
// Until then, all methods are safe no-ops so nothing breaks.

// ─── PRODUCTION: Uncomment when @sentry/react-native is installed ────────────
// import * as Sentry from '@sentry/react-native';
// ─────────────────────────────────────────────────────────────────────────────

class CrashReportingService {
    constructor() {
        this._active = false;
    }

    /**
     * Initialize Sentry. Call this ONCE from the root _layout.jsx before
     * the navigation tree renders.
     */
    init() {
        // ─── PRODUCTION ───────────────────────────────────────────────────────
        // Sentry.init({
        //   dsn: 'YOUR_SENTRY_DSN',
        //   tracesSampleRate: 0.2,        // 20% of sessions traced for perf
        //   environment: __DEV__ ? 'development' : 'production',
        //   enabled: !__DEV__,            // Disable in dev to keep logs clean
        // });
        // this._active = true;
        // ─────────────────────────────────────────────────────────────────────
        if (__DEV__) {
            console.log('[CrashReporter] Stub mode — activate Sentry for production builds');
        }
    }

    /**
     * Wraps your root component with the Sentry error boundary.
     * Returns the component unchanged in stub mode.
     *
     * Usage in _layout.jsx:
     *   export default crashReporter.wrap(RootLayout);
     *
     * @param {React.ComponentType} RootComponent
     * @returns {React.ComponentType}
     */
    wrap(RootComponent) {
        // ─── PRODUCTION ───────────────────────────────────────────────────────
        // if (this._active) return Sentry.wrap(RootComponent);
        // ─────────────────────────────────────────────────────────────────────
        return RootComponent;
    }

    /**
     * Manually capture a caught exception with extra context.
     *
     * @param {Error} error
     * @param {Object} context - Extra key-value pairs to attach
     */
    captureException(error, context = {}) {
        if (__DEV__) {
            console.error('[CrashReporter] Captured exception:', error, context);
        }
        // ─── PRODUCTION ───────────────────────────────────────────────────────
        // if (this._active) Sentry.captureException(error, { extra: context });
        // ─────────────────────────────────────────────────────────────────────
    }

    /**
     * Log a non-fatal message (breadcrumb) to Sentry.
     *
     * @param {string} message
     * @param {'info'|'warning'|'error'} level
     */
    log(message, level = 'info') {
        if (__DEV__) {
            console.log(`[CrashReporter:${level}] ${message}`);
        }
        // ─── PRODUCTION ───────────────────────────────────────────────────────
        // if (this._active) Sentry.addBreadcrumb({ message, level });
        // ─────────────────────────────────────────────────────────────────────
    }

    /**
     * Tag the current user for crash grouping.
     * NEVER pass the user's real name or email — use only an anonymous ID.
     *
     * @param {string} anonymousId
     */
    setUser(anonymousId) {
        // ─── PRODUCTION ───────────────────────────────────────────────────────
        // if (this._active) Sentry.setUser({ id: anonymousId });
        // ─────────────────────────────────────────────────────────────────────
    }
}

export const crashReporter = new CrashReportingService();
