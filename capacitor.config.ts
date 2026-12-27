import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.janioveiga.baygym',
  appName: 'BayGym',
  webDir: 'dist',
  loggingBehavior: "none",
  android: {
    allowMixedContent: false,
    backgroundColor: '#F5F6FA',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#E63946',
    },
  },
};

export default config;
