import SwiftUI
import Capacitor

/// The app's front door. It opens one window and puts the game's web view in it.
@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            CapacitorView()
                // Draw under the notch and to every edge. The game keeps its own buttons clear with CSS safe areas.
                .ignoresSafeArea()
                .statusBarHidden(true)
                // Thumbs steer right at the screen edges. This makes the first swipe from any edge belong to the game;
                // a second swipe is needed to go Home, or to open Control Centre or notifications.
                // Deliberately NOT combined with .persistentSystemOverlays(.hidden): hiding the Home indicator is reported
                // to switch the "swipe twice" protection off, and the protection matters more. iOS dims the bar instead.
                .defersSystemGestures(on: .all)
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}
