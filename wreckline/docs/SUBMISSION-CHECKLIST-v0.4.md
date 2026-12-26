# TOTAL LOSS CLUB: App Store submission checklist v0.4

Tick from top to bottom. **[L]** = the lead (developer), **[O]** = the owner (you). Nothing in this project submits anything by itself; the last button is always yours.
Pages were read on 21 December 2026. Apple changes them, so look again if months have passed.

## 1. The game is ready [L]
Done and checked on a computer (proof: `docs/PROOF-v0.4.md`):
- [x] Every claim in `docs/STORE-LISTING-v0.4.md` and `store/scenes.json` was checked in the running game, no tags are left
- [x] The debug API (`window.__wl`) and the performance meter do no harm: they send nothing anywhere and change nothing until somebody calls them
- [x] Credits with the licence notices are in the game (Settings > Licences): three.js (MIT), Rapier (Apache 2.0), Capacitor (MIT), Archivo and Inter (OFL), and every row of `docs/CREDITS-v0.2.md`
- [x] The game loads nothing from the internet (`node tools/store/check.mjs`), also from an empty save
- [x] Looks right at 844x390, 667x375, 1024x768 and 951x669 points (iPhone, small iPhone, iPad, iPhone Duo inner screen): tested with every button
- [x] **Saves are safe:** a second copy is kept in the phone's own preferences (`src/core/native.ts`), because iOS may clear web storage when space is low. The privacy manifest says so (UserDefaults, reason CA92.1)
- [x] The game pauses when a call or Control Centre covers it, and the sound is woken up again (tested in a browser only)

Only possible with a real iPhone:
- [ ] New pictures for the store with the buttons of v0.4
- [ ] Every mode played from start to finish on it
- [ ] Airplane Mode, from a fresh install
- [ ] Sound comes back after a phone call and after Control Centre
- [ ] Photo mode: take a photo, Save Image, Allow, and the picture is in Photos (`NSPhotoLibraryAddUsageDescription` is in `Info.plist`, but only a phone can prove it)
- [ ] Speed: at least 60 pictures a second with Low Power Mode off (Settings > Performance meter)
- [ ] `node tools/store/check.mjs --release` ends with 0 problems and 0 things left (now: 0 problems, 2 left, both are your own name and addresses)

## 2. The build [O, with docs/IOS-GUIDE-v0.3.md]
- [ ] Final bundle id chosen (it can never change after the first upload)
- [ ] Built with Xcode 27 or newer. From April 2027 Apple requires the iOS 27 SDK ([Submitting](https://developer.apple.com/app-store/submitting/)); Capacitor 9 needs Xcode 27 anyway
- [ ] Version set to **1.0.0** for the public release, Build number raised
- [ ] Everything in "Try these by hand" (guide, part 4) is ticked
- [ ] Archive > **Validate App** shows no errors
- [ ] Uploaded, processed, and tested through **TestFlight** by at least a few other people
- [ ] No crash reports in Xcode > Window > Organizer

## 3. Account and legal [O]
- [ ] Apple Developer Program membership active, agreements accepted under **Business**
- [ ] The name TOTAL LOSS CLUB is free: searched in the App Store, and in the trademark registers of the countries you care about
- [ ] **EU trader status** answered (App Store Connect asks). A free hobby game with no income is often "not a trader", but only you can decide. A trader's address, phone and email are shown publicly ([Apple's page](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/))
- [ ] Countries: leave out **mainland China** (games need a government approval number) and **Vietnam** (games need a licence) unless you have those papers ([Apple's page](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information/))
- [ ] Privacy policy (`docs/PRIVACY-v0.3.1.md`, part 1) is online at a public address, placeholders filled in
- [ ] Support page is online with a real way to reach you

## 4. App Store Connect, app level [O]
- [ ] Name, subtitle, category **Games** with Racing and Action
- [ ] Content rights: contains third-party content, and I have the rights
- [ ] Age rating questionnaire filled in from the table in the listing document. Result should be **13+** (the weapons, see the listing). If the owner wants 9+, tell the lead first: the rockets then have to become rare finds
- [ ] Not "Made for Kids"
- [ ] Digital Goods and Services questionnaire, if it appears: *nobody can consume digital goods for money in this app* ([Apple's page](https://developer.apple.com/help/app-store-connect/manage-app-information/complete-the-digital-goods-and-services-questionnaire/))
- [ ] App Privacy: privacy policy address, "No, we do not collect data from this app", **Publish**
- [ ] Price: free. No in-app purchases
- [ ] Availability on **Macs with Apple silicon** and **Apple Vision Pro**: switch both **off** until somebody has tried the game there. They are offered automatically
- [ ] Accessibility labels: optional. Only claim what was really tested

## 5. App Store Connect, version page [O]
- [ ] Screenshots uploaded (made by the lead with `tools/store/screenshots.mjs`):

| Set | Exact size | Needed? |
|---|---|---|
| iPhone, Dynamic Island, large (6.9 inch) | 2868 x 1320 | Yes |
| iPhone, Dynamic Island, medium (6.3 inch) | 2622 x 1206 | Yes: Apple's page names this one as the required iPhone set |
| iPad 13 inch | 2752 x 2064 | Yes, because the app runs on iPad |
| iPhone Duo inner / outer | 2853 x 2007 / 2034 x 1398 | From **April 2027** for apps built with the iOS 27.1 SDK or newer |

  Up to 10 per set, no transparency ([Apple's sizes](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/))
- [ ] Every screenshot shows the real game in use, no mock-ups
- [ ] Promotional text, description, keywords pasted without tags
- [ ] Support address, copyright line ("2026 YOUR LEGAL NAME")
- [ ] The right build is selected
- [ ] App Review information: your name, phone with country code, email; "Sign-in required" is **off**; notes pasted
- [ ] Release option: **Manually release this version**, so you choose the moment

## 6. The last look, then the button [O]
- [ ] Read the whole page once more, on the preview if offered
- [ ] **Add for Review**, then **Submit for Review**
- [ ] If Apple rejects it: read the message calmly, it names the rule. Most first rejections are small. Answer in App Store Connect or fix and upload a new build
- [ ] After approval: **Release this version**
- [ ] Install it from the store on a phone that never had it, and play one full race

## 7. After release
- [ ] Commit and tag the exact released version [L]
- [ ] Watch crashes and reviews in the first days
- [ ] Next update needs a higher Version **and** "What's New" text
- [ ] Before each new yearly iOS: read Apple's [upcoming requirements](https://developer.apple.com/news/upcoming-requirements/) and test on the beta
