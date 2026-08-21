# Harness Desktop

**English** | [简体中文](README.zh-CN.md)

An unofficial desktop wrapper for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), available for Windows and macOS.

Harness Desktop bundles its own Node.js runtime, pnpm, and DeepSeek Harness. End users install one desktop application and do not need to install Node.js or npm separately. The Harness Web UI is served only on a random loopback address (`127.0.0.1`).

The bundled DeepSeek provider advertises `deepseek-v4-flash-vision-exp` with text and image input support. Images are uploaded through the DeepSeek Files API, with an inline-image fallback provided by Harness.

> This community project is not endorsed by or affiliated with DeepSeek. It uses an original application icon and does not use DeepSeek brand assets.

## Downloads

Compiled installers belong in [GitHub Releases](../../releases), while this repository contains the source code and reproducible build configuration.

| Platform | Download | Architecture | Status |
| --- | --- | --- | --- |
| Windows 10/11 | NSIS `.exe` installer | x64 | Supported |
| macOS | `.dmg` disk image | Apple Silicon (`arm64`) | Build configured; CI verification required |
| macOS | `.dmg` disk image | Intel (`x64`) | Build configured; CI verification required |

Current preview builds are unsigned. Windows SmartScreen and macOS Gatekeeper may display an unknown-developer warning. Public releases should eventually be code-signed; macOS releases should also be notarized by Apple.

## Requirements

- Git must be installed and available on `PATH` for workflows that use Git.
- No separate Node.js, npm, or pnpm installation is required for end users.
- The first launch can take several seconds while the bundled local backend starts.

## Included versions

- DeepSeek Harness `0.1.1-rc.2`
- Node.js `24.19.0` LTS
- pnpm `11.7.0`
- Electron `43.4.0`

## Build from source

The runtime is platform- and architecture-specific. Prepare and build it on the same operating system and CPU architecture as the target package.

### Windows x64

```powershell
npm ci
npm run prepare:runtime
npm run build:win
npm run smoke:packaged
```

The installer is written to `dist/Harness-Desktop-<version>-x64-Setup.exe`.

### macOS Apple Silicon

```bash
npm ci
npm run prepare:runtime
npm run icon:mac
npm run build:mac:arm64
npm run smoke:packaged
```

### macOS Intel

Run the equivalent commands on an Intel Mac and replace the build command with:

```bash
npm run build:mac:x64
```

The DMG is written to `dist/Harness-Desktop-<version>-macOS-<arch>.dmg`.

## GitHub publishing

The repository should contain the wrapper source, scripts, icon sources, license notices, and workflow files. Generated directories such as `node_modules/`, `vendor/`, and `dist/` are intentionally excluded from Git.

The included GitHub Actions workflow builds and smoke-tests Windows x64, macOS arm64, and macOS x64 packages. A `v*` tag publishes a GitHub Release and attaches all compiled installers.

## Data and privacy

- The backend listens only on `127.0.0.1` using an available random port.
- Application data is stored in Electron's per-user application-data directory.
- Existing preview data under `harness-desktop-test` is reused automatically when detected.

## License

Harness Desktop is released under the [MIT License](LICENSE).

DeepSeek Harness is separately distributed under its own MIT license. Its copyright notice and third-party notices are retained under `resources/licenses/` and included in packaged applications.
