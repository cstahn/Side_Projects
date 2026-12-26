# TOTAL LOSS CLUB: Privacy v0.3.1

*New in v0.3: the photo mode paragraph. New in v0.3.1: the note after the phone has closed the game.*

Two parts: the policy text for your website, and the answers for App Store Connect.

## Part 1: Privacy policy (put this text on a public web page)

> **TO DO by owner before publishing:** replace the three CAPITAL placeholders. This is a plain-language text, not legal advice.

---

**Privacy policy for TOTAL LOSS CLUB**

*Last updated: DATE*

**The short version:** TOTAL LOSS CLUB collects nothing about you.

**What we collect.** Nothing. The game has no accounts, no ads, no analytics, no tracking and no in-app purchases. It does not connect to the internet.

**What stays on your device.** Your progress, settings and records are saved on your own phone or tablet so the game can remember them. If the phone closes the game by itself, a short note stays there too (when it happened and what the game was doing), so that the game can start lighter next time. If your device backup is on, Apple may include them in that backup. We never receive them. Deleting the app deletes them.

**Motion sensor.** If you turn on tilt steering, the game reads how your device is tilted, only while you play, only to steer the car. The readings are not stored and never leave your device.

**Pictures.** Photo mode makes a picture of your car. It leaves the game only when you tap the shutter and choose where it goes, for example your Photos. The game asks for permission to add pictures. It cannot see the pictures you already have.

**Vibration and sound.** The game can vibrate your phone and play sound. Neither needs any information about you.

**Children.** The game is suitable for children and collects no information from anyone, including children.

**Apple.** If you download the game from the App Store or test it through TestFlight, Apple handles your information under [Apple's own privacy policy](https://www.apple.com/legal/privacy/). Apple may share anonymous totals with us, such as the number of downloads, and crash reports from people who agreed to share them with developers.

**If you write to us,** we use your email address only to answer you.

**Changes.** If this ever changes, we will update this page first and change the date at the top.

**Contact:** YOUR NAME, YOUR EMAIL ADDRESS

---

## Part 2: App Privacy answers in App Store Connect
Where: your app > **App Privacy** > Get Started ([Apple's help page](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/)).

1. **Privacy Policy URL:** the address of the page above. *(TO DO by owner)*
2. **"Do you or your third-party partners collect data from this app?"** Answer: **No, we do not collect data from this app.**
3. Click **Publish**. The store page then shows **Data Not Collected**.

Why "No" is correct: Apple says "collect" means sending data off the device in a way that lets you or a partner keep it ([source](https://developer.apple.com/app-store/app-privacy-details/)). The game sends nothing. Apple's own download counts and crash reports do not need to be declared by us.

## Part 3: What is inside the app to back this up
| Item | Where | What it says |
|---|---|---|
| Privacy manifest | `ios/App/App/PrivacyInfo.xcprivacy` | No tracking, no collected data, no "required-reason" system calls |
| Network block | `GameViewController.swift` | Refuses every http, https and web-socket request in the shipped app |
| Encryption | `Info.plist` | `ITSAppUsesNonExemptEncryption` = NO, because the game uses none |
| Motion text | `Info.plist` | Explains tilt steering |

**About the "required-reason" list.** Apple wants a reason for calls such as UserDefaults. We searched our Swift code, Capacitor 9.2 and the Haptics plugin: none of them uses one, so the list is empty. Saves use the web view's own storage. `node tools/store/check.mjs` repeats that search; run it after adding any plugin.

**If any of this changes** (analytics, online scores, ads, a crash reporter), this page, the manifest and the App Store Connect answers must all change *before* that build goes out.
