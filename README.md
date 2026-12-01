<p align="center">
  <img src="build/icon.png" width="96" height="96" alt="Flower Performance Pack icon">
</p>

<h1 align="center">Flower Performance Pack</h1>

<p align="center"><strong>A quieter Windows, a faster frame, a private route.</strong></p>

<p align="center">Windows 10 / 11 · x64 · v1.0.0</p>

---

Flower Performance Pack is a Windows desktop app for people who care about frame time, input feel, and the route their game traffic takes. It combines a reversible Windows optimizer with a native control surface for WireGuard.

It is built for Flower and shares the visual language of [voracheez.xyz](https://voracheez.xyz): deep navy glass, Instrument Serif headlines, JetBrains Mono instrumentation, and a restrained pink / mint / sky palette.

The screenshots below were captured from the browser preview at 1440 × 900. The Windows app renders the same interface with live system data.

![Flower Performance Pack dashboard](docs/screenshot-dashboard.png)

## What is in the box

- **Dashboard** — live CPU, memory, network and uptime readings, a 60-sample CPU history, active tweak count, one-click Competitive boost, DNS flush, latency probe and session log.
- **Optimizer** — ten named, individually reversible tweaks across power/GPU, Windows/input and the network stack; three profiles; exact previous-value backups; one-click restore.
- **Network** — detects WireGuard for Windows, imports `.conf` files, creates client tunnels with a locally generated X25519 keypair, connects and disconnects the official WireGuard service, and charts route latency.
- **Processes** — live CPU and memory usage with priority controls and a guarded process-end action. Critical Windows processes are protected.
- **Activity** — a local audit trail of every tweak, tunnel and system action, with filters and restore points.
- **Settings** — sample rate, ambient motion, launch at sign-in, elevation status, local data controls and release links.

| Optimizer | Network |
| --- | --- |
| ![Optimizer](docs/screenshot-optimizer.png) | ![Network](docs/screenshot-network.png) |

| Processes | Activity |
| --- | --- |
| ![Processes](docs/screenshot-processes.png) | ![Activity](docs/screenshot-activity.png) |

![Settings](docs/screenshot-settings.png)

## Install

### Installer (recommended)

1. Download `Flower-Performance-Pack-1.0.0-win-x64-Setup.exe` from [Releases](https://github.com/grahamhacky/Flower-performance-pack/releases).
2. Run it and accept the Windows administrator prompt. The installer is per-machine and installs to `Program Files`.
3. Launch **Flower Performance Pack** from the Start menu or desktop shortcut.

The installer is **not code-signed**. Windows SmartScreen will show an unknown-publisher warning. Verify the SHA-256 checksum in `SHA256SUMS.txt` before running it, then choose **More info → Run anyway**.

### Portable

Download `Flower-Performance-Pack-1.0.0-win-x64.zip`, extract it anywhere, and run `Flower Performance Pack.exe`. The executable still requests administrator rights because the optimizer writes protected Windows settings.

### Requirements

- Windows 10 22H2 or Windows 11, x64.
- Administrator rights. The executable manifest requests elevation.
- [WireGuard for Windows](https://www.wireguard.com/install/) for the VPN pages. The optimizer works without it.
- A WireGuard configuration or your own WireGuard server for VPN features. **Flower does not sell, bundle or operate VPN servers.**

## The optimizer

Every tweak follows the same contract: Flower records the existing registry value, power scheme or DNS list before it writes anything. Restoring a tweak returns the recorded value. Restoring everything walks the backup records in reverse order.

| Group | Tweak | What Flower changes |
| --- | --- | --- |
| Power & GPU | Ultimate performance power plan | Creates or activates the Ultimate Performance plan and records the previously active scheme. If Windows does not expose Ultimate, Flower falls back to High Performance and reports it. |
| Power & GPU | Hardware GPU scheduling | Enables HAGS in the graphics driver registry key. Requires a restart. |
| Power & GPU | Power throttling | Disables Windows power throttling for background work. Requires a restart. |
| Windows & input | Windows Game Mode | Enables Game Mode for the current user. |
| Windows & input | Game DVR background capture | Disables background game recording and capture. |
| Windows & input | Best-performance visuals | Switches Windows visual effects to the performance preset. |
| Windows & input | Pointer acceleration | Disables Windows pointer acceleration and its two thresholds. |
| Network stack | Multimedia network throttle | Removes the Windows multimedia network throttling index. Requires a restart. |
| Network stack | Nagle delay | Sets `TcpAckFrequency` and `TCPNoDelay` on active IP interfaces. Requires a restart. |
| Network stack | Low-latency DNS | Points active adapters' IPv4 DNS at Cloudflare (`1.1.1.1`, `1.0.0.1`), records the old servers, then flushes the resolver cache. IPv6 DNS is left untouched. |

### Profiles

- **Balanced** — five low-risk tweaks for everyday play. No restart.
- **Competitive** — seven tweaks, adding pointer precision and the network throttle removal. Restart.
- **Maximum** — all ten tweaks. Restart.

Profiles never stack or duplicate work: applying one only adds the tweaks that are not already active. The per-tweak toggles remain the source of truth.

## The VPN

Flower is a control surface, not a VPN provider.

1. Install the official WireGuard client for Windows.
2. Import an existing `.conf` file or create a tunnel in Flower using your server's public key, endpoint, interface address and AllowedIPs.
3. For a tunnel created in Flower, copy the generated public key into your server's peer list. The private key is generated locally and is only written to the tunnel file.
4. Connect from the Network page. Flower installs or removes the `WireGuardTunnel$…` service through the official `wireguard.exe`.

Tunnel configuration files live under `%APPDATA%\flower-performance-pack\tunnels`. They are never written to the activity log, and Flower does not upload them anywhere.

There is **no kill switch**. WireGuard routes traffic according to each peer's `AllowedIPs`; if you need leak protection, configure Windows Firewall or your WireGuard peer policy accordingly.

## Privacy and safety

- **No account, no telemetry, no analytics, no cloud sync.** The optimizer and activity log are local.
- **One background network probe.** While the Network page is open, and when you press **Measure latency**, Flower pings `1.1.1.1` to display route latency. WireGuard carries whatever traffic your tunnel configuration allows.
- **Admin by design.** Registry work under `HKLM`, power schemes and adapter DNS require elevation. The packaged executable requests it at launch.
- **No remote code.** The renderer runs from the packaged bundle with context isolation and a narrow preload API.
- **Uninstall does not revert Windows tweaks.** Use **Restore everything** in Optimizer before uninstalling. The uninstaller leaves local data and tunnel files in place by design; remove `%APPDATA%\flower-performance-pack` manually if you want a clean wipe.

## Build from source

Requires Node.js 20 or newer and npm.

```bash
npm install
npm run dev            # browser preview with the mock bridge
npm run dev:electron   # real Electron window (Windows for full backend behaviour)
npm run typecheck
npm run build
npm run dist:win       # Windows x64 NSIS installer + portable ZIP
```

`npm run dev` is a UI preview: it injects a mock bridge when `window.flower` is absent, so no Windows APIs are touched. Use `npm run dev:electron` on Windows to exercise the real main process.

`npm run dist:win` produces:

- `release/Flower-Performance-Pack-1.0.0-win-x64-Setup.exe` — per-machine NSIS installer.
- `release/Flower-Performance-Pack-1.0.0-win-x64.zip` — portable build.

Cross-building the NSIS installer from Linux needs Wine (the tested build used Wine 11.23). Building on Windows or a Windows CI runner is the recommended release path.

## Verification

The following checks were run in the build environment:

```text
npm run typecheck   passed (renderer + Electron main/preload)
npm run build       passed (Vite production bundle)
```

The Windows x64 installer and portable ZIP were built with electron-builder 26.18.0. The packaged executable is a PE32+ x64 GUI binary whose embedded manifest requests `requireAdministrator`. The ASAR contains only the compiled renderer, main process, preload and runtime dependencies; source, docs and dev files are excluded.

The UI was exercised at 1440 × 900 in the browser preview: page routing, tweak confirmation and apply, profile boost, restart notice, tunnel connect, tunnel creation, process priority and kill confirmation, ambient-motion setting, and modal behavior.

**Not verified in this environment:** the Windows binaries have not been launched on a physical Windows machine. The optimizer's registry scripts, WireGuard service operations and Windows process APIs were type-checked and reviewed but require a real Windows smoke test before a public release. Treat this repository's CI/release pipeline as the final gate.

## Project layout

```text
src/
  electron/          Electron main process, preload and Windows services
    services/        tweaks, WireGuard, system metrics, store, settings
  renderer/          React application
    components/      shell, charts, modal, controls, terminal log
    pages/           Dashboard, Optimizer, Network, Processes, Activity, Settings
    lib/             bridge, mock preview bridge, formatting, navigation
  shared/            shared types and tweak/process catalogs
build/               icon source, generated PNG/ICO
scripts/             icon generation
docs/                README screenshots
```

## Scope and limitations

- Windows only. The UI preview runs elsewhere; the real optimizer and VPN backend are Windows-specific.
- The installer is unsigned. A code-signing certificate is the next step for public distribution.
- VPN functionality is bring-your-own WireGuard. No servers, subscriptions, kill switch or traffic inspection are included.
- Some readings depend on drivers and hardware support: HAGS availability, GPU name, per-process CPU accuracy and adapter names can vary by machine.
- The app keeps its own local backups. It is not a system restore point and does not replace one.

## License and credits

© 2026 Flower. All rights reserved. Third-party components retain their respective licenses.

Built with Electron, React, Vite, TypeScript and `systeminformation`.

Interface design language inspired by [voracheez.xyz](https://voracheez.xyz). Typography: Instrument Serif, Inter and JetBrains Mono, served locally via Fontsource under the SIL Open Font License.

WireGuard is a registered trademark of Jason A. Donenfeld. Flower uses the official WireGuard for Windows client; it is not affiliated with the WireGuard project.
