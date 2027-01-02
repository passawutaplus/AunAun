import Intents
import UIKit
import UserNotifications

/// Rich SAMECOR notifications. The server sets `mutable-content: 1` when a push has something to add,
/// and iOS runs this extension for up to ~30 seconds before showing it:
/// - `image` (https URL): the work's cover or the collage, shown small on the lock screen and large on long press.
/// - `sender_name` / `sender_avatar` / `conversation_id` (chat messages): shown as a message from that person,
///   with their photo in place of the app icon (a Communication Notification, like LINE or Messages).
/// Any failure falls back to the plain notification, so a push is never lost.
final class NotificationService: UNNotificationServiceExtension {
    private var contentHandler: ((UNNotificationContent) -> Void)?
    private var bestAttempt: UNMutableNotificationContent?
    private var tasks: [URLSessionDataTask] = []
    private let lock = NSLock()

    override func didReceive(
        _ request: UNNotificationRequest,
        withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
    ) {
        self.contentHandler = contentHandler
        let content = (request.content.mutableCopy() as? UNMutableNotificationContent) ?? UNMutableNotificationContent()
        bestAttempt = content
        let info = request.content.userInfo
        if let key = info["sound_key"] as? String, !Self.takeSoundTurn(key) { content.sound = nil }

        let imageURL = Self.httpsURL(info["image"])
        let avatarURL = Self.httpsURL(info["sender_avatar"])
        let senderName = (info["sender_name"] as? String)?.trimmingCharacters(in: .whitespaces) ?? ""

        let group = DispatchGroup()
        var imageData: Data?
        var avatarData: Data?
        if let imageURL {
            group.enter()
            fetch(imageURL) { data in imageData = data; group.leave() }
        }
        if let avatarURL, !senderName.isEmpty {
            group.enter()
            fetch(avatarURL) { data in avatarData = data; group.leave() }
        }

        group.notify(queue: .main) { [weak self] in
            guard let self else { return }
            if let imageData, let attachment = Self.attachment(from: imageData) {
                content.attachments = [attachment]
            }
            if !senderName.isEmpty,
               let message = Self.messageContent(
                   content,
                   senderName: senderName,
                   avatar: avatarData.flatMap(Self.png),
                   conversationId: info["conversation_id"] as? String
               ) {
                self.finish(with: message)
            } else {
                self.finish(with: content)
            }
        }
    }

    /// One sound, then quiet for 30 s with the same key (per chat; other notifications share "general").
    /// The server leaves `sound_key` out for jobs and money, which always sound. Same rule as Android's takeSoundTurn.
    private static let soundGap: TimeInterval = 30
    private static let soundLock = NSLock()
    private static func takeSoundTurn(_ key: String) -> Bool {
        soundLock.lock()
        defer { soundLock.unlock() }
        let store = UserDefaults.standard
        let now = Date().timeIntervalSince1970
        var last = (store.dictionary(forKey: "samecor_last_sound") as? [String: Double]) ?? [:]
        last = last.filter { now >= $0.value && now - $0.value < soundGap }
        if last[key] != nil { return false }
        last[key] = now
        store.set(last, forKey: "samecor_last_sound")
        return true
    }

    override func serviceExtensionTimeWillExpire() {
        lock.lock()
        let running = tasks
        lock.unlock()
        running.forEach { $0.cancel() }
        if let content = bestAttempt { finish(with: content) }
    }

    private func finish(with content: UNNotificationContent) {
        lock.lock()
        let handler = contentHandler
        contentHandler = nil
        lock.unlock()
        handler?(content)
    }

    private func fetch(_ url: URL, done: @escaping (Data?) -> Void) {
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 15
        let task = URLSession(configuration: config).dataTask(with: url) { data, response, _ in
            if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
                done(nil)
            } else {
                done(data)
            }
        }
        lock.lock()
        tasks.append(task)
        lock.unlock()
        task.resume()
    }

    private static func httpsURL(_ value: Any?) -> URL? {
        guard let raw = value as? String, let url = URL(string: raw), url.scheme == "https" else { return nil }
        return url
    }

    /// Notification attachments take JPEG, PNG or GIF, but most covers are WebP: re-encode anything else as JPEG.
    private static func attachment(from data: Data) -> UNNotificationAttachment? {
        let ext: String
        let bytes: Data
        if data.starts(with: [0xFF, 0xD8]) {
            ext = "jpg"; bytes = data
        } else if data.starts(with: [0x89, 0x50, 0x4E, 0x47]) {
            ext = "png"; bytes = data
        } else if data.starts(with: [0x47, 0x49, 0x46]) {
            ext = "gif"; bytes = data
        } else if let jpeg = UIImage(data: data)?.jpegData(compressionQuality: 0.85) {
            ext = "jpg"; bytes = jpeg
        } else {
            return nil
        }
        let file = FileManager.default.temporaryDirectory
            .appendingPathComponent(UUID().uuidString)
            .appendingPathExtension(ext)
        do {
            try bytes.write(to: file)
            return try UNNotificationAttachment(identifier: "image", url: file, options: nil)
        } catch {
            return nil
        }
    }

    private static func png(_ data: Data) -> Data? {
        if data.starts(with: [0x89, 0x50, 0x4E, 0x47]) || data.starts(with: [0xFF, 0xD8]) { return data }
        return UIImage(data: data)?.pngData()
    }

    /// Turns the notification into a message from the sender (their name and photo instead of the app icon).
    /// Needs the Communication Notifications capability on the app; without it iOS keeps the plain look.
    private static func messageContent(
        _ content: UNMutableNotificationContent,
        senderName: String,
        avatar: Data?,
        conversationId: String?
    ) -> UNNotificationContent? {
        let image = avatar.map { INImage(imageData: $0) }
        let sender = INPerson(
            personHandle: INPersonHandle(value: senderName, type: .unknown),
            nameComponents: nil,
            displayName: senderName,
            image: image,
            contactIdentifier: nil,
            customIdentifier: nil
        )
        let intent = INSendMessageIntent(
            recipients: nil,
            outgoingMessageType: .outgoingMessageText,
            content: content.body,
            speakableGroupName: nil,
            conversationIdentifier: conversationId,
            serviceName: nil,
            sender: sender,
            attachments: nil
        )
        if let image { intent.setImage(image, forParameterNamed: \.sender) }
        let interaction = INInteraction(intent: intent, response: nil)
        interaction.direction = .incoming
        interaction.donate(completion: nil)
        return try? content.updating(from: intent)
    }
}
