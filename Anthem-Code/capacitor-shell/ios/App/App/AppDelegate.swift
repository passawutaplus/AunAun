import UIKit
import Capacitor
import UserNotifications

@main
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Chat pushes get a Reply field; the delegate must be set before launch ends so a reply typed while
        // the app is closed still reaches us (NotificationReplyRouter below).
        NotificationReplyRouter.shared.install()
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // The number on the icon counts unread notifications; opening the app clears it (the next push sets it again).
        application.applicationIconBadgeNumber = 0
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }

    // Push notifications: hand the APNs device token (or the failure) to @capacitor/push-notifications,
    // which passes it to the page (src/lib/pushNotifications.ts saves it with save_apns_token).
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }
}

/// Answers the "ตอบ / Reply" field on chat notifications without opening the app, the way LINE does.
/// send-push marks chat pushes with category CHAT_MESSAGE and a signed `reply_token`; the typed text goes to the
/// push-reply edge function, which posts it as this user in that chat. Everything else (taps, Open chat) is
/// passed on to Capacitor's notification router, which hands it to the page (src/lib/nativePush.ts).
final class NotificationReplyRouter: NSObject, UNUserNotificationCenterDelegate {
    static let shared = NotificationReplyRouter()

    private static let category = "CHAT_MESSAGE"
    private static let replyAction = "REPLY"
    private static let openAction = "OPEN_CHAT"
    private static let muteAction = "MUTE_CHAT"
    private static let endpoint = URL(string: "https://zkflkpbmbozrchqncpzi.supabase.co/functions/v1/push-reply")!

    /// Capacitor's router once the bridge has loaded; strong, because the notification centre holds its delegate weakly.
    private var next: UNUserNotificationCenterDelegate?
    /// Taps that arrive before the bridge exists (cold start), handed over when it does.
    private var pending: [(UNNotificationResponse, () -> Void)] = []

    private var thai: Bool { Locale.preferredLanguages.first?.hasPrefix("th") ?? false }

    func install() {
        let center = UNUserNotificationCenter.current()
        let reply = UNTextInputNotificationAction(
            identifier: Self.replyAction,
            title: thai ? "ตอบ" : "Reply",
            options: [],
            textInputButtonTitle: thai ? "ส่ง" : "Send",
            textInputPlaceholder: thai ? "พิมพ์ข้อความ" : "Message"
        )
        let open = UNNotificationAction(
            identifier: Self.openAction,
            title: thai ? "เปิดแชท" : "Open chat",
            options: [.foreground]
        )
        let mute = UNNotificationAction(
            identifier: Self.muteAction,
            title: thai ? "ปิดแจ้งเตือนแชทนี้" : "Mute this chat",
            options: [.destructive]
        )
        center.setNotificationCategories([
            UNNotificationCategory(
                identifier: Self.category,
                actions: [reply, open, mute],
                intentIdentifiers: ["INSendMessageIntent"],
                options: []
            )
        ])
        center.delegate = self
    }

    /// Call after the Capacitor bridge loads: it makes its router the delegate, so put ourselves in front of it.
    func adoptCapacitorRouter() {
        let center = UNUserNotificationCenter.current()
        if let current = center.delegate, current !== self { next = current }
        center.delegate = self
        let queued = pending
        pending = []
        queued.forEach { response, done in forward(response, done) }
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        if let next, next.responds(to: #selector(userNotificationCenter(_:willPresent:withCompletionHandler:))) {
            next.userNotificationCenter?(center, willPresent: notification, withCompletionHandler: completionHandler)
        } else {
            completionHandler([.banner, .list, .sound, .badge])
        }
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        if response.actionIdentifier == Self.replyAction, let text = response as? UNTextInputNotificationResponse {
            sendReply(text, done: completionHandler)
            return
        }
        if response.actionIdentifier == Self.muteAction {
            muteChat(response, done: completionHandler)
            return
        }
        if next == nil {
            pending.append((response, completionHandler))
            return
        }
        forward(response, completionHandler)
    }

    private func forward(_ response: UNNotificationResponse, _ done: @escaping () -> Void) {
        if let next,
           next.responds(to: #selector(userNotificationCenter(_:didReceive:withCompletionHandler:))) {
            next.userNotificationCenter?(UNUserNotificationCenter.current(), didReceive: response, withCompletionHandler: done)
        } else {
            done()
        }
    }

    private func sendReply(_ response: UNTextInputNotificationResponse, done: @escaping () -> Void) {
        let text = response.userText.trimmingCharacters(in: .whitespacesAndNewlines)
        let info = response.notification.request.content.userInfo
        guard !text.isEmpty, let token = info["reply_token"] as? String else {
            done()
            return
        }
        var task = UIBackgroundTaskIdentifier.invalid
        task = UIApplication.shared.beginBackgroundTask { UIApplication.shared.endBackgroundTask(task) }

        var request = URLRequest(url: Self.endpoint, timeoutInterval: 20)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONSerialization.data(withJSONObject: ["token": token, "text": text])
        URLSession.shared.dataTask(with: request) { [weak self] _, http, error in
            let ok = error == nil && ((http as? HTTPURLResponse).map { (200..<300).contains($0.statusCode) } ?? false)
            if !ok { self?.notifyFailed(text: text, info: info) }
            DispatchQueue.main.async {
                done()
                UIApplication.shared.endBackgroundTask(task)
            }
        }.resume()
    }

    /// "ปิดแจ้งเตือนแชทนี้": push-reply turns off pushes for this one chat (it can be turned back on in the chat).
    private func muteChat(_ response: UNNotificationResponse, done: @escaping () -> Void) {
        let info = response.notification.request.content.userInfo
        guard let token = info["reply_token"] as? String else {
            done()
            return
        }
        var task = UIBackgroundTaskIdentifier.invalid
        task = UIApplication.shared.beginBackgroundTask { UIApplication.shared.endBackgroundTask(task) }
        var request = URLRequest(url: Self.endpoint, timeoutInterval: 20)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONSerialization.data(withJSONObject: ["token": token, "action": "mute"])
        URLSession.shared.dataTask(with: request) { _, _, _ in
            DispatchQueue.main.async {
                done()
                UIApplication.shared.endBackgroundTask(task)
            }
        }.resume()
    }

    /// The reply did not go through: say so, and tapping opens the chat to send it from there.
    private func notifyFailed(text: String, info: [AnyHashable: Any]) {
        let content = UNMutableNotificationContent()
        content.title = thai ? "ส่งข้อความไม่สำเร็จ" : "Message not sent"
        content.body = thai ? "แตะเพื่อเปิดแชทแล้วส่งอีกครั้ง: \(text)" : "Tap to open the chat and try again: \(text)"
        if let url = info["url"] { content.userInfo = ["url": url] }
        let request = UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil)
        UNUserNotificationCenter.current().add(request)
    }
}
