import UserNotifications

/// Shows the work's cover (or the 3-work collage) inside SAMECOR notifications.
/// The server sets `mutable-content: 1` and a top-level `image` (https URL) when a push has a picture;
/// iOS then runs this extension for up to ~30 seconds before showing the notification.
/// Any failure falls back to the text-only notification, so a push is never lost.
final class NotificationService: UNNotificationServiceExtension {
    private var contentHandler: ((UNNotificationContent) -> Void)?
    private var bestAttempt: UNMutableNotificationContent?
    private var task: URLSessionDownloadTask?

    override func didReceive(
        _ request: UNNotificationRequest,
        withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
    ) {
        self.contentHandler = contentHandler
        let content = (request.content.mutableCopy() as? UNMutableNotificationContent) ?? UNMutableNotificationContent()
        bestAttempt = content

        guard let raw = request.content.userInfo["image"] as? String,
              let url = URL(string: raw), url.scheme == "https" else {
            contentHandler(content)
            return
        }

        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 20
        task = URLSession(configuration: config).downloadTask(with: url) { [weak self] location, response, _ in
            guard let self else { return }
            if let location, let attachment = Self.attachment(from: location, response: response) {
                content.attachments = [attachment]
            }
            self.finish()
        }
        task?.resume()
    }

    override func serviceExtensionTimeWillExpire() {
        task?.cancel()
        finish()
    }

    private func finish() {
        guard let handler = contentHandler, let content = bestAttempt else { return }
        contentHandler = nil
        handler(content)
    }

    /// iOS picks the attachment type from the file extension, so name the file after the MIME type.
    private static func attachment(from location: URL, response: URLResponse?) -> UNNotificationAttachment? {
        if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) { return nil }
        let ext: String
        switch response?.mimeType ?? "" {
        case "image/png": ext = "png"
        case "image/gif": ext = "gif"
        case "image/webp": ext = "webp"
        default: ext = "jpg"
        }
        let file = FileManager.default.temporaryDirectory
            .appendingPathComponent(UUID().uuidString)
            .appendingPathExtension(ext)
        do {
            try FileManager.default.moveItem(at: location, to: file)
            return try UNNotificationAttachment(identifier: "image", url: file, options: nil)
        } catch {
            return nil
        }
    }
}
