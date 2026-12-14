import type { CapacitorConfig } from '@capacitor/cli';

// Change appId to the bundle ID you register in your Apple Developer account
// (it must match the App Store Connect app and codemagic.yaml).
const config: CapacitorConfig = {
  appId: 'com.bramblekeep.game',
  appName: 'Bramble Keep',
  webDir: 'dist',
  backgroundColor: '#6fb8ec',
  ios: {
    contentInset: 'never',
    scrollEnabled: false,
    allowsLinkPreview: false,
    backgroundColor: '#6fb8ec',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      backgroundColor: '#6fb8ec',
      showSpinner: false,
    },
  },
};

export default config;
