import type { CapacitorConfig } from '@capacitor/cli';

/**
 * iOS wrapper settings. After changing anything here run: npx cap sync ios
 *
 * appId is a PLACEHOLDER chosen by us. It must be unique in the whole App Store, and it can never change after the
 * first upload. docs/IOS-GUIDE-v0.1.md, part "Choose your bundle id", says exactly where to change it (two places).
 */
const config: CapacitorConfig = {
  appId: 'com.overkillandsons.totallossclub',
  appName: 'Total Loss Club',
  webDir: 'dist',
  // Same colour as the boot screen, so there is never a white flash between the launch screen and the game.
  backgroundColor: '#0c0e12',
  // No `server` block on purpose: everything is served from inside the app. Never commit a server.url here.
  ios: {
    contentInset: 'never',
    scrollEnabled: false,
    zoomEnabled: false,
    allowsLinkPreview: false,
    // 'debug' = logs only when run from Xcode, silent in TestFlight and the App Store.
    loggingBehavior: 'debug',
    // WebGL needs no "desktop site" tricks on iPad, and touch events must stay on.
    preferredContentMode: 'mobile',
    // Only what the game uses. Haptics is the one plugin.
    includePlugins: ['@capacitor/haptics', '@capacitor/preferences'],
  },
  plugins: {
    // All three are built into Capacitor. The game uses none of them:
    // no network, no cookies, and the status bar is hidden natively (App.swift).
    CapacitorHttp: { enabled: false, disabled: true },
    CapacitorCookies: { enabled: false, disabled: true },
    SystemBars: { disabled: true },
  },
};

export default config;
