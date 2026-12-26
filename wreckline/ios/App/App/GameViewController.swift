import AVFoundation
import Capacitor
import UIKit
import WebKit

/// Everything Total Loss Club adds to the standard Capacitor web view. Settings that are plain switches live in
/// capacitor.config.ts (no bounce, no zoom, background colour) and in Info.plist (landscape, 120 Hz, texts).
final class GameViewController: CAPBridgeViewController {

    // MARK: - Web view set-up

    override func webViewConfiguration(for instanceConfiguration: InstanceConfiguration) -> WKWebViewConfiguration {
        let config = super.webViewConfiguration(for: instanceConfiguration)
        // No text selection, magnifier or copy/paste bubble when a thumb rests on the screen.
        config.preferences.isTextInteractionEnabled = false
        config.allowsAirPlayForMediaPlayback = false
        config.allowsPictureInPictureMediaPlayback = false
        return config
    }

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        setUpSound()
        blockNetwork()
        pauseWhenCovered()
        bridge?.registerPluginInstance(WrecklineHostPlugin())
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        // Tilt steering and gamepads never touch the screen, so iOS would dim and lock it in the middle of a race.
        // On from the start; the game can hand control back in menus with WrecklineHost.setPlaying (see below).
        UIApplication.shared.isIdleTimerDisabled = true
    }

    // MARK: - Pause

    /// Control Centre, a call banner or the app switcher cover the game without hiding the page, so the page would drive on.
    /// The game pauses on the window event "blur" (src/game.ts).
    private func pauseWhenCovered() {
        NotificationCenter.default.addObserver(forName: UIScene.willDeactivateNotification, object: nil, queue: .main) { [weak self] _ in
            self?.webView?.evaluateJavaScript("window.dispatchEvent(new Event('blur'))", completionHandler: nil)
        }
    }

    // MARK: - Sound

    /// "Ambient": the Ring/Silent switch and the lock button silence the game, and the player's own music keeps playing.
    /// The web view plays its sound through WebKit, which chooses its own session, so the same wish is stated twice:
    /// once for this app, and once inside the page with the web Audio Session API (skipped where it does not exist).
    private func setUpSound() {
        try? AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default)
        let script = "try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}"
        webView?.configuration.userContentController.addUserScript(
            WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    // MARK: - Offline

    /// The game makes no network requests. This makes that a rule: anything that is not a file inside the app is refused.
    /// Skipped when running from a development server (npx cap run ios --url ...).
    private func blockNetwork() {
        guard let config = bridge?.config, config.serverURL.scheme == config.localURL.scheme else { return }
        let rules = #"[{"trigger":{"url-filter":"^https?:"},"action":{"type":"block"}},{"trigger":{"url-filter":"^wss?:"},"action":{"type":"block"}}]"#
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "offline", encodedContentRuleList: rules) { [weak self] list, _ in
            guard let list else { return }
            self?.webView?.configuration.userContentController.add(list)
        }
    }
}

/// Lets the game tell the phone whether a run is going on. From TypeScript:
///     window.Capacitor?.Plugins?.WrecklineHost?.setPlaying({ on: true })    // race running: keep the screen awake
///     window.Capacitor?.Plugins?.WrecklineHost?.setPlaying({ on: false })   // menu or pause: normal auto-lock
@objc(WrecklineHostPlugin)
final class WrecklineHostPlugin: CAPInstancePlugin, CAPBridgedPlugin {
    let identifier = "WrecklineHostPlugin"
    let jsName = "WrecklineHost"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setPlaying", returnType: CAPPluginReturnPromise)
    ]

    @objc func setPlaying(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? true
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = on
            call.resolve()
        }
    }
}
