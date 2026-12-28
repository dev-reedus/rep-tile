import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "dev.reedus.reptile",
  appName: "RepTile",
  webDir:
    process.env.REPTILE_EDITION === "official"
      ? "dist-official-native"
      : "dist",
  loggingBehavior: "none",
  plugins: {
    CapacitorSQLite: {
      iosDatabaseLocation: "Library/CapacitorDatabase",
      iosIsEncryption: false,
      androidIsEncryption: false,
    },
    LocalNotifications: {
      // White-on-transparent status-bar icon (res/drawable/ic_stat_rest.xml).
      smallIcon: "ic_stat_rest",
      iconColor: "#1f8a3b",
    },
  },
};

export default config;
