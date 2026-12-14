# Bramble Keep

A cozy 3D tower defense game (Three.js + TypeScript + Vite), wrapped as an iPhone and iPad app with Capacitor.

## Folders

| Folder | What's in it |
|---|---|
| `src/` | The game. `src/sim` is the game rules, `src/render` the 3D look, `src/main.ts` the menus and screens, `src/native.ts` the phone-only extras |
| `ios/` | The Xcode project for iPhone and iPad (Swift Package Manager, no CocoaPods) |
| `store/` | App Store page text and ASO (`app-store-listing.md`), privacy policy, icon, screenshot tool |
| `tools/` | Test scripts (`smoke.mjs`, `bot.ts`) and the screenshot framer |
| `codemagic.yaml` | Cloud build that makes the iOS app and sends it to TestFlight |

## Run it on your computer

Needs Node.js 24 or newer (the Capacitor tools require it).

```bash
npm install
npm run dev        # opens the game in your browser
npm run build      # makes the web build in dist/
```

## Build the iPhone app with Codemagic (no Mac needed)

1. **Bundle ID.** `com.bramblekeep.game` is already set in `capacitor.config.ts`, `codemagic.yaml`, and the Xcode project. Register that same ID in the Apple Developer account.
2. **iCloud.** On that bundle ID, turn on iCloud with Key-value storage. This is required for signing. See "Cloud save" below.
3. **App Store Connect.** Create the app with the name "Bramble Keep: Tower Defense" and the same bundle ID. Copy the app's Apple ID number into `APP_STORE_APPLE_ID` in `codemagic.yaml`. Paste the store text from `store/app-store-listing.md`.
4. **Codemagic.** The workflow uses the App Store Connect API key named `codemagic` (Teams › Integrations), the same key as the other games. Connect this GitHub repo.
5. **Start "Bramble Keep iOS (TestFlight)".** It builds the game, signs it, and uploads to TestFlight. It does not submit for review.

## Cloud save (iCloud)

The game already saves on the phone in two places (web storage and the app's own storage), so iOS clearing web data doesn't lose progress. It also copies the save to the player's own iCloud, so progress comes back after a reinstall or on a new iPhone. We never see that copy. The Xcode project already points at `ios/App/App/App.entitlements`.

One switch is still required, once, or the Codemagic signing step fails:

1. In the Apple Developer account, open the bundle ID › Capabilities and turn on **iCloud**, with **Key-value storage** checked. A CloudKit container is not required.
2. Then start the Codemagic workflow. The provisioning profile has to include that capability.

Until iCloud is on, a build that includes the entitlement will not sign. The game itself still plays offline with no iCloud account.

## Phone extras (src/native.ts)

- Rating prompt: after a 3-star campaign win, once the player has two 3-star maps, at most once a month. Never after a loss. iOS shows it at most 3 times a year.
- Vibration on building, losing a heart, boss waves, wins and losses (can be turned off in Settings).
- Pauses the game and the sound when the app goes to the background.
- Full screen, no status bar. Fonts are built in, so the game works offline.

## Checks

```bash
npx tsc --noEmit
node tools/build-smoke.mjs && W=390 H=844 node tools/smoke.mjs     # plays the game headless
npx esbuild tools/bot.ts --bundle --platform=node --outfile=/tmp/bot.cjs && node /tmp/bot.cjs "0,1,2" normal good
```

## Store screenshots

Put plain screenshots in `store/raw/1.png` … `8.png` (see `store/app-store-listing.md` for what each should show), then run `npm run store:shots`.
