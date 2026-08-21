# Harness Desktop

[English](README.md) | **简体中文**

[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的非官方桌面客户端，支持 Windows 和 macOS。

Harness Desktop 内置 Node.js、pnpm 和 DeepSeek Harness。普通用户只需安装一个桌面应用，无需另外安装 Node.js、npm 或 pnpm。Harness Web UI 仅运行在随机的本机回环地址（`127.0.0.1`）。

内置 DeepSeek 服务商已将 `deepseek-v4-flash-vision-exp` 声明为支持文本和图片输入。图片优先通过 DeepSeek Files API 上传，并由 Harness 提供内联图片回退。

> 本项目为社区非官方项目，与 DeepSeek 无隶属或背书关系。客户端使用原创图标，不包含 DeepSeek 品牌素材。

## 下载

编译后的安装包应放在 [GitHub Releases](../../releases)，GitHub 仓库主体则保存源代码和可复现的构建配置。

| 平台 | 安装文件 | 架构 | 状态 |
| --- | --- | --- | --- |
| Windows 10/11 | NSIS `.exe` 安装包 | x64 | 已支持 |
| macOS | `.dmg` 磁盘映像 | Apple Silicon（`arm64`） | 已配置构建，等待 CI 实机验证 |
| macOS | `.dmg` 磁盘映像 | Intel（`x64`） | 已配置构建，等待 CI 实机验证 |

目前的预览版本没有数字签名。Windows SmartScreen 和 macOS Gatekeeper 可能提示未知开发者。正式公开发布时建议为 Windows 和 macOS 版本签名，并对 macOS 应用进行 Apple 公证。

## 使用要求

- 涉及 Git 的功能仍需要用户安装 Git，并保证 Git 位于 `PATH` 中。
- 普通用户不需要另外安装 Node.js、npm 或 pnpm。
- 首次启动时，内置本地后端可能需要数秒才能就绪。

## 内置版本

- DeepSeek Harness `0.1.1-rc.2`
- Node.js `24.19.0` LTS
- pnpm `11.7.0`
- Electron `43.4.0`

## 从源码构建

内置运行时与操作系统及 CPU 架构相关，必须在与目标安装包相同的平台和架构上准备依赖并构建。

### Windows x64

```powershell
npm ci
npm run prepare:runtime
npm run build:win
npm run smoke:packaged
```

安装包输出到 `dist/Harness-Desktop-<version>-x64-Setup.exe`。

### macOS Apple Silicon

```bash
npm ci
npm run prepare:runtime
npm run icon:mac
npm run build:mac:arm64
npm run smoke:packaged
```

### macOS Intel

需要在 Intel Mac 上执行相同流程，并将构建命令替换为：

```bash
npm run build:mac:x64
```

DMG 输出到 `dist/Harness-Desktop-<version>-macOS-<arch>.dmg`。

## 发布到 GitHub

GitHub 仓库应包含桌面包装层源代码、构建脚本、图标源文件、许可证说明和工作流文件。`node_modules/`、`vendor/` 和 `dist/` 等生成目录不会提交到 Git。

项目内置的 GitHub Actions 会分别构建并验证 Windows x64、macOS arm64 和 macOS x64 安装包。推送 `v*` 标签后，工作流会公开发布 GitHub Release 并上传全部安装文件。

## 数据与隐私

- 本地后端仅监听 `127.0.0.1` 的随机可用端口。
- 应用数据保存在 Electron 的当前用户应用数据目录中。
- 如果检测到早期预览版的 `harness-desktop-test` 数据目录，客户端会自动继续使用原数据。

## 开源协议

Harness Desktop 使用 [MIT License](LICENSE) 开源。

DeepSeek Harness 本身使用其独立的 MIT License。其版权声明和第三方依赖声明保留在 `resources/licenses/` 中，并会随安装包一起分发。
