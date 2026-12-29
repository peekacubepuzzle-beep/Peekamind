import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.peekaverse.peekamind',
  appName: 'Peekamind',
  webDir: 'dist',
  android: {
    backgroundColor: '#FBF5E9',
    allowMixedContent: false,
  },
};

export default config;
