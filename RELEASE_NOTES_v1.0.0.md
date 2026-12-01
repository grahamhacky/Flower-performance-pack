# Flower Performance Pack 1.0.0

Released 1 December 2026.

The first release of Flower's Windows performance layer: a reversible optimizer and a native WireGuard control surface in one desktop app.

## Patch notes — liquid-glass interface

- Rebuilt the app shell around clear liquid glass: floating titlebar, rounded sidebar, brighter rim light, inner specular edges and a pointer-following highlight.
- Added a live ASCII wave field, two slowly moving ASCII blooms and drifting glyphs behind the interface.
- Added ASCII details to the hero, core monitor, sidebar and status ticker, plus terminal chrome around the live CPU core.
- Enlarged the editorial serif hierarchy and reworked the dashboard layout so the optimizer, core monitor and activity feed feel like one surface instead of stacked cards.
- Added colored glass washes, glossy primary buttons, an explicit red destructive-action state and a sharper active navigation rail.
- Added motion for the ASCII scene, blooms, gauge, ticker and button sheen. The in-app motion setting stops the canvas animation.
- Fixed the ASCII canvas keeping a stale buffer after a viewport resize, and fixed destructive buttons rendering as blank white pills.

## Downloads

| Asset | Purpose |
| --- | --- |
| `Flower-Performance-Pack-1.0.0-win-x64-Setup.exe` | Per-machine NSIS installer. Recommended. |
| `Flower-Performance-Pack-1.0.0-win-x64.zip` | Portable build. Extract and run. |
| `SHA256SUMS.txt` | SHA-256 checksums for both assets. |

The build is unsigned. Verify the checksum before running it; SmartScreen will ask you to confirm the publisher.

## Highlights

- **Reversible optimizer with ten real Windows tweaks.** Power plan, hardware GPU scheduling, power throttling, Game Mode, Game DVR, visual effects, pointer acceleration, multimedia network throttling, Nagle delays and low-latency IPv4 DNS.
- **Three tuning profiles.** Balanced, Competitive and Maximum. Profiles skip tweaks that are already active.
- **Exact restore points.** Every registry value, power scheme and DNS list is recorded before it changes. Restore one tweak or everything.
- **Native WireGuard workflow.** Detect the official client, import `.conf` files, create tunnels with a locally generated X25519 keypair, connect and disconnect the Windows tunnel service, and chart route latency.
- **Process control with guard rails.** See the top CPU consumers, adjust priority, or end a process after confirmation. Critical Windows processes are protected.
- **Local activity log.** Every change is written to a local audit trail with filters and relative timestamps.
- **No account, no telemetry, no analytics.** The only background network probe is a latency ping to `1.1.1.1` while the Network page is open.
- **Flower's visual language.** Clear liquid glass, a live ASCII scene, Instrument Serif display type, JetBrains Mono instrumentation and a pink/mint/sky palette based on the voracheez.xyz design system.

## Install

1. Download and verify the installer against `SHA256SUMS.txt`.
2. Run the installer and accept the Windows administrator prompt.
3. Launch Flower Performance Pack. For VPN features, install [WireGuard for Windows](https://www.wireguard.com/install/) first.

The optimizer writes protected Windows settings and the app manifest requests administrator rights by design.

## Requirements

- Windows 10 22H2 or Windows 11, x64.
- Administrator rights.
- WireGuard for Windows for VPN features.
- Your own WireGuard configuration or server. Flower does not provide VPN servers or subscriptions.

## Known limitations

- **Unsigned build.** Windows SmartScreen will warn about an unknown publisher. A code-signing certificate is required for a fully trusted public release.
- **Bring your own VPN.** There is no bundled server, subscription, kill switch or traffic inspection.
- **Restore before uninstalling.** The uninstaller removes the application but leaves Windows tweaks and local data in place. Use **Restore everything** first.
- **Windows-only backend.** The browser preview uses a mock bridge; live metrics, registry changes and WireGuard operations require Windows.
- Some hardware-dependent readings (HAGS availability, GPU name, per-process CPU) can vary by machine.
- Ultimate Performance is used when Windows exposes it; otherwise the power-plan tweak falls back to High Performance and reports that in the result.

## Verification

- `npm run typecheck` and `npm run build` pass.
- The browser preview was exercised at 1440 × 900: navigation, tweak apply/restore modal, profile boost, restart notice, tunnel connect, tunnel creation, process priority/kill, settings and modal stacking.
- Windows x64 installer and portable ZIP were cross-built with electron-builder 26.18.0.
- The packaged executable has a PE32+ x64 GUI manifest with `requestedExecutionLevel=requireAdministrator`; the ASAR contains only runtime files.
- The Windows binaries were not launched on physical Windows hardware in the build environment. Complete a Windows smoke test before publishing.

## Uninstall

Use **Restore everything** in the Optimizer, then uninstall Flower Performance Pack from Windows Settings → Apps. Local settings, activity history and tunnel configurations remain in `%APPDATA%\flower-performance-pack` and can be removed manually.
