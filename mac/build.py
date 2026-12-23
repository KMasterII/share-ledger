"""Package the self-contained front end and native host. Never launch the app."""

from pathlib import Path
import platform
import plistlib
import re
import shutil
import subprocess
import tempfile

APP = "拼车账本.app"
ID = "io.github.kmasterii.ShareLedger"
TARGET = f"{platform.machine()}-apple-macos13.0"
DESTINATION = Path("build") / APP


def make_page():
    # No code, images or CSS are fetched from the network.
    policy = ("default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; "
              "script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:")
    meta = f'<meta http-equiv="Content-Security-Policy" content="{policy}">'
    meta += '<meta name="ledger-host" content="macOS">'
    html = Path("dist/index.html")
    if not html.is_file():
        raise SystemExit("请先在项目目录执行 npm run build")
    page = html.read_text(encoding="utf-8")
    match = re.search(r"<head\b[^>]*>", page, re.I)
    if not match:
        raise SystemExit("缺少 HTML head 标签")
    return page[:match.end()] + meta + page[match.end():]


def build(app, page):
    contents = app / "Contents"
    resources = contents / "Resources"
    resources.mkdir(parents=True)
    (contents / "MacOS").mkdir()
    (resources / "index.html").write_text(page, encoding="utf-8")
    info = dict(CFBundleDevelopmentRegion="zh_CN", CFBundleName="拼车账本",
                CFBundleDisplayName="拼车账本", CFBundleExecutable="ShareLedger",
                CFBundleIdentifier=ID, CFBundleInfoDictionaryVersion="6.0",
                CFBundlePackageType="APPL", CFBundleShortVersionString="1.2.0", CFBundleVersion="3",
                LSMinimumSystemVersion="13.0", LSApplicationCategoryType="public.app-category.productivity",
                NSHighResolutionCapable=True, NSPrincipalClass="NSApplication")
    if Path("AppIcon.icns").is_file():
        shutil.copyfile("AppIcon.icns", resources / "AppIcon.icns")
        info["CFBundleIconFile"] = "AppIcon.icns"
    (contents / "Info.plist").write_bytes(plistlib.dumps(info))
    subprocess.run(["xcrun", "swiftc", "-O", "-target", TARGET, "mac/Application.swift", "mac/LedgerStore.swift",
                    "-o", contents / "MacOS" / "ShareLedger"], check=True)
    subprocess.run(["plutil", "-lint", contents / "Info.plist"], check=True)
    subprocess.run(["codesign", "--force", "--sign", "-", "--options", "runtime", "--timestamp=none", app], check=True)
    subprocess.run(["codesign", "--verify", "--strict", app], check=True)


def main():
    page = make_page()
    DESTINATION.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".ShareLedger-", dir=DESTINATION.parent) as temp:
        stage = Path(temp)
        app = stage / APP
        build(app, page)
        previous = stage / "previous.app"
        if DESTINATION.exists():
            config = DESTINATION / "Contents" / "Info.plist"
            if DESTINATION.is_symlink() or not config.exists() or plistlib.loads(config.read_bytes()).get('CFBundleIdentifier') != ID:
                raise SystemExit("构建目标已有其他内容，未覆盖。")
            DESTINATION.rename(previous)
        try:
            app.rename(DESTINATION)
        except OSError:
            if previous.exists():
                previous.rename(DESTINATION)
            raise
    print(DESTINATION.resolve())


if __name__ == "__main__":
    main()
