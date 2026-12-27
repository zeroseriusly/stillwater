import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.stillwater.app',
  appName: 'Stillwater',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#F6F3EC',
    allowMixedContent: false,
  },
};

export default config;
