# Bramble Keep: App Store page and ASO

Everything here is ready to paste into App Store Connect. Character counts are checked.
Your ASO tools can score these keywords for you; swap any weak ones for stronger ones they find.

## 1. The main listing: English (U.S.)

| Field | Text | Length |
|---|---|---|
| App name | Bramble Keep: Tower Defense | 27 / 30 |
| Subtitle | Cozy Offline Strategy Game | 26 / 30 |
| Keywords | td,castle,kingdom,hero,fortress,tactic,defence,3d,cute,no wifi,medieval,cannon,boss,wave,knight,map | 99 / 100 |
| Primary category | Games › Strategy | |
| Secondary category | Games › Casual | |
| Age rating | Most likely 9+ (answer "Cartoon or Fantasy Violence: Infrequent/Mild") | |
| Price | Free | |

Why these choices:
- "Tower Defense" is in the name because the name is the strongest search signal, and it tells people what the game is in one look.
- "Offline" and "Strategy" are in the subtitle because "offline games" and "strategy games" are big searches, and Kingdom Rush uses the same idea ("Epic Strategy Offline TD Game").
- The keyword field never repeats a word from the name or subtitle (Apple already counts those), uses no spaces after commas, and uses no other game's brand name (Apple can reject that).
- Checked 14 December 2026 against live App Store search in the US, UK, Canada, Australia, Mexico and the Philippines. "tower defense" stays in the name (popularity about 63, difficulty about 80). "offline", "strategy" and "game" stay in the subtitle ("offline games" popularity about 73; "tower defense strategy game" difficulty about 53, which is the reachable phrase). Words were dropped when the top results were a different kind of game: "war" and a search for "strategy games" alone lead to 4X war games, "siege" on the US store leads to a tactical shooter, "slime" to pet sims, "hedgehog" to pet games, "maze" to puzzle games, and "archer" mostly to other games. Those ideas stay in the screenshots and the description, where they help someone choose the game. "knight" stays in the keyword field, next to "hero" and "castle", because that is who Sir Prickles is. "castle", "defence", "fortress", "medieval", "tactic" and "td" are the words whose current top results actually are tower defense. Full notes are in `store/research/keyword-research.md`.

### Promotional text (170 max, can change any time without a new build)
New: Sir Prickles the hedgehog knight, a fresh Daily Challenge every day, and 12 storybook maps to defend. No forced ads, no pay-to-win. Plays offline.
(151 / 170)

### Description
Build towers. Stop the slimes. Save the Keep!

Bramble Keep is a cozy 3D tower defense game set on floating storybook islands. Place towers along the road, upgrade them, pick a special power, and watch your defense pop waves of cute but cheeky monsters. Easy to start, with real strategy underneath.

SIX TOWERS, TWO PATHS EACH
• Archer, Frost Spire, Storm Totem, Cannon, Lantern Shrine and Ballista
• Upgrade each tower to level 4 and choose one of two special powers
• Call down a Meteor or a Thunder strike when things get scary

MEET SIR PRICKLES
• A brave hedgehog knight who fights on the road
• Tap the road to send him where he's needed
• He levels up during every battle and spins into big groups

12 HAND-MADE MAPS
• Meadows, deserts, bogs, canyons, mountain peaks and more
• Roads that split and join, flying bats, armored beetles and a Stone Giant boss
• Easy, Normal and Hard, plus Endless mode for high scores

A REASON TO COME BACK
• Earn stars and spend them on permanent upgrades
• Heroic and Iron challenges on every map
• A new Daily Challenge every day, with its own twists

FAIR AND FRIENDLY
• No forced ads and no pay-to-win
• Plays offline, no Wi-Fi needed
• Your progress is backed up with iCloud

Can you hold the Keep?

### What's new (version 1.0)
Welcome to Bramble Keep! 12 maps, 6 towers, a hedgehog knight, star upgrades and a new Daily Challenge every day.

### Other fields
- Support URL and Privacy Policy URL (same link, once the GitHub repo is public): `https://cdn.jsdelivr.net/gh/Rahman-dev-ML/bramble-keep@main/privacy.html`
- Copyright: © 2026 Callisto Solutions
- App Privacy ("nutrition label"): choose **Data Not Collected**. The game has no accounts, no analytics and no ads. The iCloud save goes to the player's own iCloud. We cannot read it, so it is not data collected by us. Do not tick Gameplay Content, User ID, or Device ID.
- Age rating: Cartoon or Fantasy Violence = Infrequent/Mild. Everything else (realistic violence, horror, profanity, gambling, web access, unrestricted chat) = None. That comes out as **9+**. Do not put the app in Made for Kids.
- Category: Games › Strategy (primary), Games › Casual (secondary).
- Price: Free. No in-app purchases.
- Export compliance: already answered in the app (`ITSAppUsesNonExemptEncryption` = false), so App Store Connect will not ask on each build.
- Cloud save is not a review problem once iCloud Key-value storage is turned on for `com.bramblekeep.game`. The game still plays with no network and no iCloud account. Details are in the README.

## 2. Extra listings for more keywords

App Store Connect lets you add more languages for free. Each one has its own name, subtitle and keyword field, so it gives you more words to rank for. Add these two:

### English (U.K.) and English (Australia)
Same subtitle on both, so the keyword field can be the same. "defence" is the spelling people type in the UK and Australia. The name stays "Defense" so the brand does not split. "rush", "clash" and "royal" were removed: they point at other games' names, and Apple can reject that.

| Field | Text | Length |
|---|---|---|
| App name | Bramble Keep: Tower Defense | 27 / 30 |
| Subtitle | Defend Your Castle With Heroes | 30 / 30 |
| Keywords | defence,offline,strategy,game,td,siege,fortress,knight,archer,cannon,cute,boss,3d,cozy,medieval,wave | 100 / 100 |
Description and screenshots: same as the U.S.

### English (Canada)
Canadians search both spellings. The subtitle matches the U.S. The keyword field uses "defence" and "upgrade" instead of "kingdom", so this storefront is not a copy of the U.S. field.

| Field | Text | Length |
|---|---|---|
| App name | Bramble Keep: Tower Defense | 27 / 30 |
| Subtitle | Cozy Offline Strategy Game | 26 / 30 |
| Keywords | td,castle,upgrade,hero,fortress,tactic,defence,3d,cute,no wifi,medieval,cannon,boss,wave,knight,map | 99 / 100 |
Description and screenshots: same as the U.S.

### Philippines
There is no separate English (Philippines) listing. The Philippines store uses the U.S. English name, subtitle, keywords and screenshots.

### Spanish (Mexico)
Words already in the Spanish name or subtitle (defensa, torres, estrategia, offline) are not repeated. "juego", "sin internet" and "sin wifi" are how people actually search there. "guerra" was removed for the same reason as "war" in English.

| Field | Text | Length |
|---|---|---|
| App name | Bramble Keep: Defensa Torres | 28 / 30 |
| Subtitle | Estrategia acogedora offline | 28 / 30 |
| Keywords | castillo,reino,juego,sin internet,heroe,caballero,asedio,fortaleza,jefe,mejora,td,sin wifi,monstruo | 99 / 100 |

Spanish description:
¡Construye torres, detén a los slimes y salva el castillo! Bramble Keep es un juego de defensa de torres en 3D, tranquilo y lleno de color, en islas de cuento flotantes. Mejora 6 torres, elige poderes especiales y guía a Sir Prickles, un erizo caballero. 12 mapas, desafíos diarios, mejoras permanentes con estrellas, sin anuncios forzados y sin pagar para ganar. Juega sin internet.

Later, when you translate the screenshot captions too, good next languages are German, French, Portuguese (Brazil) and Japanese.

## 3. Icon

`store/icon/AppIcon-1024.png` (1024×1024, RGB, no transparency). It is the icon in the iOS project. Checked at 60px: the face, helmet and red plume still read. Bright blue against the green hill stands apart from the dark icons in tower defense search.
`store/icon/alternates/AppIcon-orange-1024.png` is the same character on a warm orange sky, for an icon test after launch. Do not ship it yet. Apple's product page test should try the icon first, one change at a time.

## 4. Screenshots

Apple needs at least one set at 6.9" iPhone size: **1290 × 2796** (portrait). iPad screenshots are needed too because the app runs on iPad: **2064 × 2752**.

The first 3 tell the story (most people never swipe past 3):

| # | What the picture shows | Caption on top |
|---|---|---|
| 1 | A big wave mid-battle: lots of towers firing, coins flying, a combo number | **Build towers. Stop the slimes!** |
| 2 | Tower menu open with the two level-4 powers to pick | **Upgrade and choose your power** |
| 3 | Sir Prickles spinning into a group of enemies, level-up text | **Lead a brave hedgehog knight** |
| 4 | The Stone Giant boss on a busy map | **Beat giant bosses** |
| 5 | The map select screen with several maps | **12 storybook maps** |
| 6 | The Upgrades screen with stars | **Earn stars, unlock upgrades** |
| 7 | The Daily Challenge card | **A new challenge every day** |
| 8 | Any calm map, wide view | **No forced ads. Plays offline.** |

How to make them (no Mac needed):
1. Play the game (web build or a TestFlight build) and take plain screenshots of these 8 moments. On a computer, Chrome's device toolbar set to 430 × 932 at 3x gives the right shape.
2. Put them in `store/raw/` named `1.png` … `8.png`.
3. Run `npm run store:shots`. It adds the sky background, the caption and rounded corners, and writes finished 1290 × 2796 images to `store/screenshots/iphone/` and 2064 × 2752 to `store/screenshots/ipad/`.

## 5. App preview video (15–30 seconds)

Apple allows up to 3 videos; they autoplay muted, so the first 3 seconds must work with no sound.

1. 0–3s: a huge wave already being shredded, coins and combo numbers flying (the "wow" frame, no menus).
2. 3–8s: a finger taps an empty spot, a tower drops in with its bounce, then upgrades to level 4.
3. 8–13s: Sir Prickles is sent down the road and spins into a crowd.
4. 13–19s: the Stone Giant boss stomps in; a Meteor lands on it.
5. 19–24s: "Victory!", three stars, "+3 stars" and the Upgrades screen.
6. 24–27s: fast flicks through 4 different maps.
7. Last frame: the icon and "Bramble Keep: Tower Defense".

Record on a real iPhone with screen recording (Control Center), trim in CapCut or iMovie. Apple's size for 6.9" is 886 × 1920 (portrait). The same clips work for TikTok and YouTube Shorts.

## 6. Google Play (for later)

| Field | Text | Length |
|---|---|---|
| Title | Bramble Keep: Tower Defense | 27 / 30 |
| Short description | Cozy 3D tower defense: build, upgrade and lead a hedgehog hero. Plays offline! | 78 / 80 |
| Full description | Same as the App Store description. Google reads it for search, so it's fine that "tower defense" and "strategy" appear a few times. | |
| Category | Strategy | |
| Feature graphic | 1024 × 500: Sir Prickles on the left, the logo text on the right | |

## 7. Launch plan from the research

1. TestFlight with 10–20 friends first. Fix crashes and anything confusing in the first 2 minutes.
2. Soft launch in Canada, Australia and the Philippines. Watch day-1 retention (aim for 35%+) and how many people finish map 3.
3. Then launch worldwide, post short clips on TikTok and Shorts, and run icon and first-screenshot tests.
4. Put the web build on Poki or CrazyGames for extra players and feedback.
