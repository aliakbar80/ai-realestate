/**
 * Videos are only played inside the Spotplayer app (Windows, Mac, Android, web).
 * The site never embeds a player: it hands the student the license key and the app.
 */
export const SPOTPLAYER = {
  site: "https://spotplayer.ir",
  web: "https://app.spotplayer.ir/",
  windows: "https://app.spotplayer.ir/assets/bin/spotplayer/setup.exe",
  mac: "https://app.spotplayer.ir/assets/bin/spotplayer/setup.dmg",
  android: "https://app.spotplayer.ir/assets/bin/spotplayer/setup.apk",
} as const;
