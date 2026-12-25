# TOTAL LOSS CLUB on your iPhone: guide v0.2

For someone who has never used Xcode. Do the parts in order. After each step you will find **You should see**, so you know it worked.

| Part | What you get |
|---|---|
| 1 | A Mac that can build iPhone apps |
| 2 | The game project on your Mac |
| 3 | Your own name for the app |
| 4 | TOTAL LOSS CLUB running on your iPhone (free) |
| 5 | How to put a newer version on the phone |
| 6 | TestFlight, so friends can try it (paid Apple membership) |
| 7 | Common errors and fixes |
| 8 | How the app is set up, and why |

**Honest note:** this project was made on a Linux machine without Xcode. The files were checked as far as possible there, but nobody has pressed Run yet. You will be the first. If a step fails in a way part 7 does not cover, copy the red error text and send it back.

---

## Part 1: Prepare the Mac (once)

You need: a Mac that can run **macOS Tahoe 26.6 or newer**, an iPhone with **iOS 16.4 or newer**, a cable, an Apple Account (the one you use for the App Store), and plenty of free disk space, because Xcode is very large.

1. **Update macOS.** Apple menu > System Settings > General > Software Update. Install everything offered.
   *You should see:* "Your Mac is up to date". Xcode 27 needs macOS 26.6 or newer [1].
2. **Install Xcode.** Open the App Store on the Mac, search **Xcode** (made by Apple), click Get, then Install. It is free. This is a big download.
   *You should see:* an Open button when it is finished. You need Xcode **27 or newer**, because Capacitor 9, the tool that wraps the game, requires it [2].
3. **Open Xcode once.** Accept the licence. When it asks which platforms to install, tick **iOS** and continue.
   *You should see:* a small welcome window. You can close it.
4. **Install the command line tools.** Open the **Terminal** app (press Cmd + Space, type `terminal`, press Return). Type this line and press Return:
   ```
   xcode-select --install
   ```
   *You should see:* a window asking to install, or a message that they are already installed. Both are fine.
5. **Install Node.** Go to https://nodejs.org, download the **LTS** installer for macOS, open it and click through.
6. **Check Node.** Close Terminal, open it again, and type:
   ```
   node --version
   ```
   *You should see:* `v24.` something, or a higher number. **24 is the minimum** for Capacitor 9 [2][3]. With an older one you get "The Capacitor CLI requires NodeJS >=24.0.0".

---

## Part 2: Get the project (once)

1. In Terminal, go to the folder where you want the project, for example your home folder:
   ```
   cd ~
   ```
2. Download it. Replace the address with the one shown under the green **Code** button on your GitHub page:
   ```
   git clone https://github.com/YOUR-NAME/Side_Projects.git
   ```
   *You should see:* lines ending in "done". If it asks you to log in, use GitHub's own help or the GitHub Desktop app instead.
3. Go into the game folder:
   ```
   cd ~/Side_Projects/wreckline
   ```
4. Fetch the parts the game is built from:
   ```
   npm install
   ```
   *You should see:* "added ... packages". Yellow warnings are normal.
5. Build the game:
   ```
   npm run build
   ```
   *You should see:* a list of files and "built in ...".
6. Copy the game into the iPhone project:
   ```
   npx cap sync ios
   ```
   *You should see:* green ticks and "Sync finished".
   **Always do steps 4, 5 and 6 before the first build.** Step 6 also repairs a file inside `node_modules` that Xcode needs, so it must come after every `npm install`.

---

## Part 3: Choose your bundle id (once, before anything is uploaded)

The bundle id is the app's unique name inside Apple's system. Ours is a placeholder: **`com.overkillandsons.totallossclub`**. Two apps in the world can never share one, and **you cannot change it after your first upload** [4]. So pick your own now, for example `com.yourname.wreckline`: small letters, dots, no spaces.

Change it in **two places**, exactly the same in both:

1. Open `capacitor.config.ts` in the `wreckline` folder with TextEdit. Change the text after `appId:`, keep the quotes, save.
2. In Terminal, open the project in Xcode:
   ```
   npx cap open ios
   ```
   *You should see:* Xcode with a blue **App** icon at the top of the left column. (You can also double-click `ios/App/App.xcodeproj`.)
3. Click the blue **App** icon. In the middle, under **TARGETS**, click **App**, then the tab **Signing & Capabilities**.
4. Change **Bundle Identifier** to the same text as in step 1.
5. Back in Terminal, run `npx cap sync ios` once more, then `node tools/store/check.mjs`.
   *You should see:* the line "bundle id is the same in Xcode and capacitor.config.ts".

If Xcode offers "Update to recommended settings", you can ignore it.

---

## Part 4: Run it on your own iPhone (free Apple Account is enough)

1. **Sign in.** In Xcode: menu **Xcode > Settings > Apple Accounts**. Click +, choose Apple Account, sign in.
   *You should see:* your name, with "(Personal Team)" if you have no paid membership.
2. **Choose the team.** Click the blue App icon > TARGETS **App** > **Signing & Capabilities**. Tick **Automatically manage signing** and pick your name under **Team**. In newer versions a **Set Up Signing** button may do both in one window [5].
   *You should see:* no red text in that section. (A complaint about devices goes away after step 5.)
3. **Connect the iPhone** with the cable and unlock it. Tap **Trust** on the phone and type your passcode.
4. **Pair it.** At the top of the Xcode window is a pop-up with a device name. Click it and choose **Manage Devices…** This opens **Device Hub**. Click your iPhone on the left, and click **Pair** if that button appears [6].
   *You should see:* your iPhone listed as available.
5. **Turn on Developer Mode on the iPhone.** Settings > Privacy & Security > scroll down > **Developer Mode** > on > **Restart**. After the restart, unlock, tap **Enable**, type your passcode [7].
   The Developer Mode line only exists after step 4.
6. In the pop-up at the top of Xcode choose **your iPhone** (not a simulator).
7. Press the round **Run** button (▶) at the top left. The first build is slow, because Capacitor itself is built too.
   *You should see:* "Build Succeeded", then the app installing.
   If the Mac asks for a password for "codesign", type your Mac password and choose **Always Allow**.
8. **First time only:** the phone may say **Untrusted Developer**. On the iPhone: Settings > General > **VPN & Device Management** > your name > **Trust**. Then press Run again.
   *You should see:* a dark launch screen with a glowing TOTAL LOSS CLUB, then the game. From now on the icon is on your Home Screen and works without the cable.

### Try these by hand, the computer could not
Write down anything that is wrong.

- [ ] Launch screen, then boot screen: no white flash, the title does not jump
- [ ] It stays landscape, both ways up, and never turns upright
- [ ] No clock or battery at the top
- [ ] Steer with your thumb **right at the bottom and side edges**. The first swipe must not leave the game. Two swipes up should
- [ ] Rest a thumb on the screen: no magnifier, no copy bubble. Pinch and double tap: nothing zooms. Drag: nothing bounces
- [ ] Flick the silent switch (or the Action Button): the game goes quiet and comes back
- [ ] Play music in another app, then start the game: both play together
- [ ] Tilt steering: turn it on in Settings and it steers. No permission question is expected, because the wrapper answers it for you
- [ ] Steer by tilt for longer than your auto-lock time without touching the screen: it does not go dark
- [ ] Crashes buzz in your hand
- [ ] Take a phone call or open Control Centre in a race: the game pauses, and sound works afterwards
- [ ] Switch on Airplane Mode and restart the game: everything still works
- [ ] Take a photo (pause > PHOTO, white button), choose **Save Image**, tap **Allow** when the phone asks, then look in the Photos app: the picture is there, sharp, with the name of the game in the corner. The game must still be in photo mode, not on the pause screen
- [ ] Watch a replay after a crash and open Control Centre in the middle: the replay stands still and goes on with the play button
- [ ] Settings > **Performance meter**: write down the frames per second and your phone model. **Low Power Mode off**, it slows the picture down on purpose

---

## Part 5: Put a newer version on the phone

Every time the game has changed, open Terminal and run:
```
cd ~/Side_Projects/wreckline
git pull
npm install
npm run build
npx cap sync ios
npx cap open ios
```
Then press Run (▶) in Xcode. Your saved progress stays, as long as you do not delete the app and do not change the bundle id.

Did the change not show up? You probably skipped `npm run build` or `npx cap sync ios`. Xcode only knows the copy that `sync` made.

---

## Free account or paid membership?

| | Free Apple Account | Apple Developer Program |
|---|---|---|
| Price | nothing | 99 USD per year, may differ by country [8] |
| Run on your own iPhone | yes | yes |
| How long the app keeps working | **7 days**, then connect and press Run again [9] | up to a year for apps installed from Xcode; TestFlight builds last 90 days [10] |
| Limits | 3 devices, 3 apps per device, 10 app ids [9] | far higher |
| TestFlight and App Store | **no** [11] | yes |

Start free. Pay when you want friends to test, or when you want to publish. After the 7 days your progress is still there, the app just refuses to open until you press Run again.

---

## Part 6: TestFlight (needs the paid membership)

**TestFlight is not the public App Store.** Only people you invite can get the game.

### 6a. Join (once)
1. Turn on two-factor authentication for your Apple Account, if it is not on.
2. Go to https://developer.apple.com/programs/enroll/ and follow the steps. Use your legal name. As an individual, that name is shown as the seller in the store.
   *You should see:* an email from Apple when the membership is active. Apple checks details first, so it may not be immediate.
3. Go to https://appstoreconnect.apple.com, sign in, open **Business** and accept the agreement if one is waiting. Without it you cannot add an app [12].
4. In Xcode, **Signing & Capabilities > Team**: choose the paid team (without "Personal Team").

### 6b. Make the app record (once)
1. In App Store Connect: **Apps > + > New App** [12].
2. Platform **iOS**. Name: the one from `docs/STORE-LISTING-v0.2.md`. Language: English. Bundle ID: pick yours from the list. SKU: any private code, for example `total-loss-club-1`. Full Access.
   *You should see:* the app page with "Prepare for Submission". This does **not** publish anything.
   Is your bundle id missing from the list? Do 6c up to step 4 first; Xcode can offer to create the record for you.

### 6c. Upload a build (every time)
1. Do part 5 first, so the newest game is inside.
2. In Xcode: blue App icon > TARGETS App > **General** > Identity. **Build** must be a higher number than every build you uploaded before (1, 2, 3...). **Version** is what people see (0.1.0, 1.0.0...).
3. In the device pop-up at the top choose **Any iOS Device (arm64)**.
4. Menu **Product > Archive** [13]. Wait.
   *You should see:* the **Organizer** window with your archive on top.
5. Click **Validate App**, keep the suggested answers. Fix anything red (part 7).
6. Click **Distribute App**. Choose **TestFlight Internal Only** for yourself and your team, or **App Store Connect** if you also want outside testers or a later release [14]. Click Distribute.
   *You should see:* "Upload successful". Then an email from Apple when the build is processed.

Uploading does not publish. The game only goes public if you press **Add for Review** and **Submit** in App Store Connect yourself.

### 6d. Invite testers
1. App Store Connect > your app > **TestFlight**.
2. **Internal testers** (up to 100, people on your App Store Connect team, including you): click + next to Internal Testing, make a group, add people and the build. No review needed.
3. **External testers** (up to 10,000, anyone with an email address): make an External group. Apple reviews the first build before they can play [10].
4. Paste the "What to Test" text from `docs/STORE-LISTING-v0.2.md`.
5. On the iPhone: install the **TestFlight** app from the App Store, open the invitation email, tap Accept and Install.

A TestFlight build stops working after 90 days. Upload a new one before that.

For the real release, use `docs/SUBMISSION-CHECKLIST-v0.2.md`.

---

## Part 7: Common errors and fixes

| What you see | What to do |
|---|---|
| `The Capacitor CLI requires NodeJS >=24.0.0` | Install the LTS version from nodejs.org, close and reopen Terminal |
| `command not found: npm` or `npx` | Node is not installed, or Terminal was open while you installed it. Reopen Terminal |
| `Could not find the web assets directory: ./dist` | Run `npm run build` first |
| `npm run build` stops with "error TS..." | A mistake in the game code, not in your setup. Send the text to the developer |
| Xcode: **Missing package product 'CapApp-SPM'**, or packages cannot be resolved | Close Xcode. In Terminal: `npm install`, then `npx cap sync ios`. Open again. Still there: File > Packages > **Reset Package Caches** |
| **Signing for "App" requires a development team** | Part 4, step 2 |
| **Failed to register bundle identifier** / "not available" | Somebody already uses that id. Part 3: choose another one |
| **Developer Mode disabled** | Part 4, step 5 |
| **Untrusted Developer** on the phone | Part 4, step 8 |
| The iPhone does not appear | Unlock it, unplug and replug, tap Trust. Try another cable, some only charge. Restart both |
| "iOS 27.x is not installed" or a **Get** button beside the device | Click **Get** and wait for the download |
| "The maximum number of apps for free development profiles has been reached" | Delete another test app from the phone. Free accounts allow 3 |
| The app opened last week, now it says it is no longer available | Free account: 7 days are over. Connect and press Run |
| App closes at once, log says **Unable to load ... public/index.html** | The game was never copied in: `npm run build`, `npx cap sync ios` |
| Black screen, title appears, then nothing | In Safari on the Mac: Settings > Advanced > show features for web developers. Then Develop > your iPhone > TOTAL LOSS CLUB > Console. Copy the red lines |
| No sound | Silent switch or Action Button. The game respects it on purpose |
| About 30 FPS | Low Power Mode is on, or the phone is hot |
| Upload: **Redundant Binary Upload** / build number already used | Raise **Build** by 1, archive again |
| Upload: **ITMS-90474**, iPad orientations | `UIRequiresFullScreen` is missing from Info.plist. Run `node tools/store/check.mjs` |
| Upload: **ITMS-90870**, missing launch screen | `UILaunchStoryboardName` is missing from Info.plist. Run the same check |
| **Archive** is grey | Choose "Any iOS Device (arm64)", not a simulator |

---

## Part 8: How the app is set up, and why (for the curious and for developers)

| Wish | How | File |
|---|---|---|
| Web game in an app | Capacitor 9.2, Swift Package Manager (its default since version 8 [3]) | `capacitor.config.ts`, `ios/App/CapApp-SPM` (generated, do not edit) |
| Landscape only | Both landscape directions for iPhone and iPad, plus `UIRequiresFullScreen` | `Info.plist` |
| No status bar | `.statusBarHidden(true)`. Capacitor's own SystemBars plugin is switched off, because it would turn the bar back on when it loads | `App.swift`, `capacitor.config.ts` |
| Thumbs do not trigger system swipes | `.defersSystemGestures(on: .all)` [15]. Under SwiftUI the web view is a child controller that iOS does not ask [2], so it must be set here and not in the view controller | `App.swift` |
| Home bar | Dimmed, not hidden. Developers report that hiding it switches off the "swipe twice" protection. Protection wins. To try the other way, add `.persistentSystemOverlays(.hidden)` in `App.swift` | `App.swift` |
| No bounce, zoom or selection | Scrolling and zoom off, text interaction off | `capacitor.config.ts`, `GameViewController.swift` |
| Screen stays on | `isIdleTimerDisabled`, which Apple allows for games [16]. On while the app is open; the game can switch it with `Capacitor.Plugins.WrecklineHost.setPlaying({ on: false })` in menus | `GameViewController.swift` |
| Sound | Category **ambient**: silent switch and lock silence the game, and it mixes with the player's own music [17] | `GameViewController.swift` |
| Smoothness | `CADisableMinimumFrameDurationOnPhone` allows 120 Hz [18]. **But** WebKit normally limits web content to about 60 frames per second and we found no public switch for apps. Expect 60 | `Info.plist` |
| Game Mode | `LSSupportsGameMode` (the older `GCSupportsGameMode` is deprecated) [19] | `Info.plist` |
| Saving a photo | `NSPhotoLibraryAddUsageDescription`: "Save Image" in the share sheet needs this text, without it iOS ends the app. It allows adding only, the game never sees other pictures | `Info.plist` |
| Offline | No server address, network plugins off, and a rule that refuses every web request | `capacitor.config.ts`, `GameViewController.swift` |
| Privacy | Manifest: collects nothing, no required-reason calls | `PrivacyInfo.xcprivacy` |

**Why "ambient" for sound.** Games people play in bed or on a bus should obey the silent switch. The other common choice, "playback", ignores the switch and stops the player's music. The web view plays its sound through WebKit, not through the app, so we ask twice: once for the app, and once inside the page with `navigator.audioSession.type = 'ambient'`. WebKit already treats Web Audio as ambient by default; stating it protects us if that changes.

**Landscape on iPad and foldable iPhones: read this before each yearly update.** Since the iOS 27 SDK, `UIRequiresFullScreen` no longer means "always full screen". Apple still honours it for games in a softer way: the window changes size in steps and respects our landscape setting [20][21]. In windows on an iPad, in iPhone Mirroring on a Mac and on iPhone Duo, **the game can be given almost any shape, even a tall one**. So the game must lay itself out for the size it gets and never assume a wide screen. Apple has said the key will be ignored completely one day.

**Regenerating things**
- Launch pictures (after changing the boot screen): `node tools/store/launch.mjs`
- App icon: see the top of `tools/store/icon.py`
- Check everything: `node tools/store/check.mjs`
- Never delete the `ios` folder to "start fresh": it contains our own files.

### Sources (read on 21 December 2026)
1. Xcode versions and macOS: https://developer.apple.com/xcode/system-requirements/
2. Capacitor 9 update guide (Xcode 27, Node 24, SwiftUI start-up): https://capacitorjs.com/docs/updating/9-0 *(read from its source on GitHub, `ionic-team/capacitor-docs`)*
3. Capacitor environment setup: https://capacitorjs.com/docs/getting-started/environment-setup *(same)*
4. Bundle id cannot change: https://developer.apple.com/help/app-store-connect/reference/app-information/app-information/
5. Running on a device, signing: https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices
6. Device Hub: https://developer.apple.com/documentation/xcode/managing-your-simulated-and-physical-devices-in-device-hub
7. Developer Mode: https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device
8. Membership price: https://developer.apple.com/programs/enroll/
9. Free account limits: https://developer.apple.com/support/compare-memberships/
10. TestFlight: https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/
11. TestFlight needs the program: https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases
12. New app record: https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app/
13. Archive: https://developer.apple.com/documentation/xcode/creating-an-archive-of-your-app
14. Distribution choices: same page as 11
15. Deferring system gestures: https://developer.apple.com/documentation/swiftui/view/deferssystemgestures(on:)
16. Idle timer: https://developer.apple.com/documentation/uikit/uiapplication/isidletimerdisabled
17. Ambient audio: https://developer.apple.com/documentation/avfaudio/avaudiosession/category-swift.struct/ambient
18. 120 Hz key: https://developer.apple.com/documentation/bundleresources/information-property-list/cadisableminimumframedurationonphone
19. Game Mode key: https://developer.apple.com/documentation/bundleresources/information-property-list/lssupportsgamemode
20. Full screen key and resizing: https://developer.apple.com/documentation/technotes/tn3192-migrating-your-app-from-the-deprecated-uirequiresfullscreen-key
21. Games and resizing, WWDC26 session 278: https://developer.apple.com/videos/play/wwdc2026/278/

Not confirmed from an official page: the Untrusted Developer path (developer forum posts), the 60 frames limit in web views (WebKit bug reports, seen only as search summaries), the one-year life of apps installed with a paid account, and the exact wording of some Xcode buttons and error messages.
