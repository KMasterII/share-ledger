# 拼车账本 · Share Ledger

在 Mac 上管理多人分摊的订阅费，按月核对谁已付款、每人应付多少和可报销金额。

**[下载 v1.2.0 · Apple 芯片版](https://github.com/KMasterII/share-ledger/releases/download/v1.2.0/Share-Ledger-1.2.0-macOS-arm64.zip)**　·　[版本说明与 SHA-256 校验文件](https://github.com/KMasterII/share-ledger/releases/latest)

适用于 Apple 芯片 Mac，macOS 13 或更高版本。使用本地临时签名，未经 Apple Developer ID 签名和公证。macOS 可能会拦截首次打开，亦可从源码构建。

下载后解压，将 `拼车账本.app` 拖入「应用程序」。如需校验，请把压缩包和同版本的 `SHA256SUMS.txt` 放在同一目录，运行 `shasum -a 256 -c SHA256SUMS.txt`。

## 记第一笔账

1. 新建账号，填写一个方便识别的名称和月费。账号栏可以用昵称，无需提供密码。
2. 添加参与人，分别安排拼车名单和报销名单。既可以平均分摊，也可以手动填写金额。
3. 切换月份核对付款情况。修改前可在「数据与备份」中导出副本。

## 数据保存在哪里

桌面版从空账本开始。账本和历史备份保存在本机 `~/Library/Application Support/ShareLedger/`，应用无需联网，也不会登录第三方账号。账本和导出的 JSON 均为明文。请妥善保管备份，分享截图前遮盖账号和人员信息。

## 开发

前端使用 React 和 TypeScript，桌面端用 Swift 和 WebKit。需 Node.js 22.20 或更高版本。构建时由 npm 获取依赖，安装包包含离线网页及其依赖声明。`dist/index.html` 只用于前端预览，与桌面版使用不同存储。

## 从源码构建

需要安装 Xcode 及对应的 macOS SDK。在项目根目录执行以下命令。

```sh
npm ci
npm test
bash mac/test.sh
npm run app
```

完成后可在 `build/拼车账本.app` 找到应用。
