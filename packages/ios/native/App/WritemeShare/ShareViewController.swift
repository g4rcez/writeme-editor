import UIKit
import UniformTypeIdentifiers

/// "Writeme" in the share sheet of other apps. It opens the app with the shared link as `writeme://share` and closes.
/// Nothing is saved here: the app asks for the rest first.
final class ShareViewController: UIViewController {
    private var started = false

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !started else { return }
        started = true
        Task { @MainActor in
            if let link = await shareLink() { open(link) }
            extensionContext?.completeRequest(returningItems: nil)
        }
    }

    private func shareLink() async -> URL? {
        let items = extensionContext?.inputItems.compactMap { $0 as? NSExtensionItem } ?? []
        var texts: [String] = []
        for provider in items.flatMap({ $0.attachments ?? [] }) {
            if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
                if let url = try? await provider.loadItem(forTypeIdentifier: UTType.url.identifier) as? URL {
                    texts.append(url.absoluteString)
                }
            } else if let text = try? await provider.loadItem(forTypeIdentifier: UTType.plainText.identifier) as? String {
                texts.append(text)
            }
        }
        guard !texts.isEmpty else { return nil }
        // A page shared from a browser carries its title here and the address as an attachment.
        let subject = items.compactMap { $0.attributedContentText?.string }.first { !$0.isEmpty } ?? ""
        return URL(string: "writeme://share?text=\(encode(texts.joined(separator: "\n")))&subject=\(encode(subject))")
    }

    /// Encodes everything reserved, `+` included, which the app would otherwise read as a space.
    private func encode(_ value: String) -> String {
        let unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
        return String(value.prefix(4_000)).addingPercentEncoding(withAllowedCharacters: unreserved) ?? ""
    }

    /// An extension has no `UIApplication.shared`; the one that hosts it is found up the responder chain.
    private func open(_ url: URL) {
        var responder: UIResponder? = self
        while let current = responder {
            if let application = current as? UIApplication {
                application.open(url, options: [:], completionHandler: nil)
                return
            }
            responder = current.next
        }
    }
}
