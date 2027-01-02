import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.janioveiga.baygym',
  appName: 'GymBay',
  webDir: 'dist',
  loggingBehavior: "none",
  android: {
    allowMixedContent: false,
    backgroundColor: '#F5F6FA',
    adjustMarginsForEdgeToEdge: 'auto',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_gymbay',
      iconColor: '#E63946',
    },
  },
};

export default config;
