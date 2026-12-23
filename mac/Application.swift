import AppKit
import UniformTypeIdentifiers
import WebKit

@main @MainActor
final class Application: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKScriptMessageHandlerWithReply {
    private let store = LedgerStore()
    private let title = "拼车账本"
    private let html = Bundle.main.url(forResource: "index", withExtension: "html")!
    private var window: NSWindow!
    private var webView: WKWebView!
    private var closing = false

    static func main() {
        umask(0o077)
        let app = NSApplication.shared
        let delegate = Application()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        withExtendedLifetime(delegate) { app.run() }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        installMenus()
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "ledger")
        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.allowsLinkPreview = false

        let screen = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1320, height: 860)
        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: min(screen.width, 1320), height: min(screen.height - 36, 824)),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered, defer: false
        )
        window.title = title
        window.delegate = self
        window.contentMinSize = NSSize(width: 860, height: 560)
        window.appearance = NSAppearance(named: .aqua)
        window.contentView = webView
        window.isReleasedWhenClosed = false
        window.tabbingMode = .disallowed
        window.center()
        window.setFrameAutosaveName("ShareLedgerMain")
        webView.loadFileURL(html, allowingReadAccessTo: html)
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(webView)
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        NSApp.terminate(nil)
        return false
    }

    // Each save finishes synchronously before the bridge acknowledges it.
    // A close request must also wait for messages queued by the document.
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard let webView, webView.url != nil else { return .terminateNow }
        guard !closing else { return .terminateLater }
        closing = true
        webView.callAsyncJavaScript("await globalThis.ledgerFlush?.(); return true;",
                                    arguments: [:], in: nil, in: .page) { [self] result in
            switch result {
            case .success:
                sender.reply(toApplicationShouldTerminate: true)
            case .failure:
                let warning = NSAlert()
                warning.messageText = "无法确认最近的更改是否已保存"
                warning.informativeText = "可以返回账本检查数据并导出备份。"
                warning.addButton(withTitle: "返回账本")
                warning.addButton(withTitle: "仍然退出")
                closing = false
                sender.reply(toApplicationShouldTerminate: warning.runModal() == .alertSecondButtonReturn)
            }
        }
        return .terminateLater
    }

    private func isBundledPage(_ url: URL?) -> Bool {
        guard let url, url.isFileURL else { return false }
        return url.resolvingSymlinksInPath().path == html.resolvingSymlinksInPath().path
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        let local = navigationAction.targetFrame?.isMainFrame == true && isBundledPage(navigationAction.request.url)
        decisionHandler(local ? .allow : .cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if !closing { webView.loadFileURL(html, allowingReadAccessTo: html) }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler reply: @escaping @MainActor (Any?, String?) -> Void) {
        guard message.webView === webView, message.frameInfo.isMainFrame, isBundledPage(message.frameInfo.request.url),
              let payload = message.body as? [String: Any], let action = payload["action"] as? String else {
            reply(nil, "请求无效")
            return
        }
        func input() throws -> String {
            guard let text = payload["text"] as? String else { throw LedgerError("缺少内容") }
            return text
        }
        do {
            switch action {
            case "load":
                reply(try store.load(), nil)
            case "save":
                try store.save(input())
                reply("ok", nil)
            case "copy":
                let text = try input()
                let board = NSPasteboard.general
                board.clearContents()
                guard board.setString(text, forType: .string) else { throw LedgerError("复制失败") }
                reply("ok", nil)
            case "import":
                let panel = NSOpenPanel()
                panel.allowedContentTypes = [.json]
                panel.allowsMultipleSelection = false
                panel.canChooseDirectories = false
                panel.prompt = "导入"
                panel.beginSheetModal(for: window) { response in
                    guard response == .OK, let url = panel.url else { return reply("", nil) }
                    do {
                        let data = try LedgerStore.read(url)
                        reply(String(decoding: data, as: UTF8.self), nil)
                    } catch { reply(nil, error.localizedDescription) }
                }
            case "export":
                let text = try input()
                let panel = NSSavePanel()
                panel.allowedContentTypes = [.json]
                let format = DateFormatter()
                format.locale = Locale(identifier: "en_US_POSIX")
                format.dateFormat = "yyyy-MM-dd-HHmmss"
                panel.nameFieldStringValue = "拼车账本-\(format.string(from: Date())).json"
                panel.prompt = "导出"
                panel.beginSheetModal(for: window) { [store] response in
                    guard response == .OK, let url = panel.url else { return reply("", nil) }
                    let directory = store.directory.resolvingSymlinksInPath().path
                    guard !url.resolvingSymlinksInPath().path.hasPrefix(directory + "/") else {
                        return reply(nil, "请将备份导出到账本目录之外。")
                    }
                    do {
                        try LedgerStore.export(text, to: url)
                        reply("ok", nil)
                    } catch { reply(nil, error.localizedDescription) }
                }
            default: reply(nil, "不支持的操作")
            }
        } catch { reply(nil, error.localizedDescription) }
    }

    private func installMenus() {
        let bar = NSMenu()
        func menu(_ name: String) -> NSMenu {
            let group = NSMenu(title: name)
            let item = NSMenuItem()
            bar.addItem(item)
            item.submenu = group
            return group
        }
        let app = menu(title)
        app.addItem(withTitle: "关于" + title, action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "隐藏" + title, action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: "隐藏其他", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
            .keyEquivalentModifierMask = [.command, .option]
        app.addItem(withTitle: "全部显示", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "退出" + title, action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        let edit = menu("编辑")
        edit.addItem(withTitle: "撤销", action: Selector(("undo:")), keyEquivalent: "z")
        edit.addItem(withTitle: "重做", action: Selector(("redo:")), keyEquivalent: "z")
            .keyEquivalentModifierMask = [.command, .shift]
        edit.addItem(.separator())
        edit.addItem(withTitle: "剪切", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "复制", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "粘贴", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "全选", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")

        let view = menu("显示")
        for (label, key, amount) in [("放大", "+", 1), ("放大", "=", 1), ("缩小", "-", -1), ("实际大小", "0", 0)] {
            let entry = view.addItem(withTitle: label, action: #selector(zoomPage(_:)), keyEquivalent: key)
            entry.tag = amount
            entry.target = self
            if key == "=" { entry.isHidden = true; entry.allowsKeyEquivalentWhenHidden = true }
        }
        view.addItem(.separator())
        view.addItem(withTitle: "切换全屏幕", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
            .keyEquivalentModifierMask = [.command, .control]

        let windows = menu("窗口")
        windows.addItem(withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windows.addItem(withTitle: "缩放", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windows.addItem(withTitle: "关闭窗口", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.windowsMenu = windows
        NSApp.mainMenu = bar
    }

    @objc private func zoomPage(_ item: NSMenuItem) {
        webView.pageZoom = item.tag == 0 ? 1 : min(1.8, max(0.7, webView.pageZoom + CGFloat(item.tag) / 10))
    }
}
