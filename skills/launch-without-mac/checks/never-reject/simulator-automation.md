# Simulator automation

Codex runs locally with shell access, so it can drive the real iOS Simulator
instead of asking the user to test by hand. This is the difference that matters
for App Store approval: guideline 2.1 accounts for over 40% of unresolved
issues, and it is only detectable by *running* the app.

There is no emulator inside the ChatGPT app. The capability comes from Xcode's
`simctl` on the local machine, optionally wrapped by an MCP server. Everything
below assumes macOS with Xcode installed.

## Requirements

Check access before doing anything else — this needs no build and takes a
second:

```bash
python3 $SKILL_DIR/scripts/simulator_review.py --check-env
```

## The sandbox blocks simctl — read this first

This is the most common failure, and the error message is misleading:

```
CoreSimulatorService connection became invalid. Simulator services will no longer be available.
Error opening log file (~/Library/Logs/CoreSimulator/...): Operation not permitted
Unable to locate device set
```

**Xcode is fine.** Codex's default `workspace-write` sandbox uses Apple
seatbelt, which denies the Mach lookup to
`com.apple.CoreSimulator.CoreSimulatorService`. `simctl` is only a thin client
for that service, so it cannot function inside the sandbox at all.

Two things that look like fixes and are not, both verified: booting the
simulator or opening Simulator.app beforehand does not help, because the
sandboxed process still cannot connect to an already-running service; and
adding `~/Library/Developer/CoreSimulator` to `writable_roots` does not help,
because the denial is on the Mach lookup, not on a file write. The log-file
"Operation not permitted" line is a symptom, not the cause.

The simulation must run outside the sandbox. In order of preference:

1. **Approve the escalation** when Codex prompts. Narrowest scope, per command.
2. **Start the session unsandboxed** for simulator work:
   `codex --sandbox danger-full-access`
3. **Set it per project** in `.codex/config.toml`, so the gate works every time
   in this repo:

```toml
sandbox_mode = "danger-full-access"
```

Prefer 1 or 2. Scope 3 to a single trusted project rather than putting it in
`~/.codex/config.toml`, since it disables sandboxing for everything.

Note that a managed machine may enforce `requirements.toml` that forbids
`danger-full-access`. If so, the simulation cannot run there: say so, mark App
Completeness `unverified`, and hand the user the manual checklist from
[reviewer-simulation.md](reviewer-simulation.md) rather than reporting a pass.

If `--check-env` reports no devices rather than a sandbox denial, install an
iOS runtime in Xcode under Settings > Components.

## The fast path

```bash
S=$SKILL_DIR/scripts
python3 $S/simulator_review.py --app path/to/MyApp.app \
    --device "iPhone 17" --ipad "iPad Pro 11" \
    --out ./review-artifacts --emit-attestation ./attest.json
```

This performs, in order: built-bundle inspection, fresh install, cold launch
with crash detection, relaunch with all twelve revocable permissions denied,
dark mode, largest accessibility Dynamic Type, relaunch stability, iPad
compatibility, and a crash-report scan. It writes a numbered screenshot per
state and exits 1 if anything failed.

**Look at the screenshots.** The script proves the process stayed alive; it
cannot see that the screen is blank, the copy says "Lorem ipsum", or the text is
clipped at accessibility sizes. All three still fail 2.1. Read the PNGs before
reporting a pass.

`--emit-attestation` writes a `confidence_score.py` attestation containing only
what was actually measured. That is the point of running on Codex: App
Completeness becomes a measured `pass` rather than a user's promise, and the
confidence score stops being capped at 70 for unverified completeness.

## Getting a .app to test

The script needs a built simulator bundle, not a project.

```bash
xcodebuild -scheme MyApp -configuration Debug \
    -destination 'platform=iOS Simulator,name=iPhone 17' \
    -derivedDataPath ./dd build
# bundle lands at ./dd/Build/Products/Debug-iphonesimulator/MyApp.app
```

React Native and Expo: `npx expo run:ios` or the `ios/` workspace with the same
`xcodebuild` invocation. Flutter: `flutter build ios --simulator`, which leaves
the bundle in `build/ios/iphonesimulator/Runner.app`.

Building for the simulator is also the cheapest way to catch the
generated-project bug where purpose strings or `PrivacyInfo.xcprivacy` exist in
config but never reach the bundle. The script checks the built artifact
precisely because that is what Apple validates.

## Useful simctl commands beyond the script

```bash
xcrun simctl boot "iPhone 17"; open -a Simulator
xcrun simctl install booted MyApp.app
xcrun simctl launch --console booted com.example.app     # stream stdout
xcrun simctl privacy booted revoke location com.example.app
xcrun simctl privacy booted reset all com.example.app
xcrun simctl ui booted appearance dark
xcrun simctl ui booted content_size accessibility-extra-extra-extra-large
xcrun simctl io booted screenshot shot.png
xcrun simctl io booted recordVideo demo.mov            # for review notes
xcrun simctl openurl booted "myapp://deep/link"        # deep links
xcrun simctl push booted com.example.app payload.json  # notifications
xcrun simctl addmedia booted photo.jpg                 # seed the photo library
xcrun simctl location booted set 37.33,-122.03
xcrun simctl spawn booted log stream --level debug     # live logs
```

`recordVideo` is underused. A short screen recording of a hard-to-reach feature
attached to the review notes converts a likely rejection into an approval.

## Optional: XcodeBuildMCP

For UI-level automation — tapping, swiping, reading the view hierarchy —
register the XcodeBuildMCP server, which exposes build, test, screenshot,
`snapshot_ui`, and gesture tools:

```bash
codex mcp add XcodeBuildMCP -- npx -y xcodebuildmcp@latest mcp
```

Or in `~/.codex/config.toml`:

```toml
[mcp_servers.XcodeBuildMCP]
command = "npx"
args = ["-y", "xcodebuildmcp@latest", "mcp"]
```

Use it when a check needs interaction the script cannot do: completing a signup
flow, walking a paywall, exercising reporting and blocking, or reaching account
deletion. `snapshot_ui` returns element coordinates, which also surfaces
unlabeled controls that get cited under 4.0.

Plain `simctl` is enough for everything `simulator_review.py` does; MCP is only
needed for driving the UI.

## What the simulator cannot tell you

Be honest about these rather than marking them passed. Each stays `unverified`
in the emitted attestation.

| Not testable on the simulator | How to cover it |
|---|---|
| **IPv6-only network** — Apple reviews on one, and hardcoded IPv4 fails there | Create an IPv6-only NAT64 hotspot in Internet Sharing and run on a device |
| **Real offline behaviour** — the simulator shares the host network | Use Network Link Conditioner, or run on a device in airplane mode |
| **Camera denial** — `simctl privacy` has no camera service | Deny on a real device |
| **StoreKit purchases and restore** | StoreKit Configuration file locally, then a sandbox account on a device |
| **Push notification permission flow** end to end | Real device with a real APNs token |
| **Demo-account sign-in against production** | Sign in yourself with the exact credentials in App Store Connect, on a fresh install |
| **Performance, thermals, battery** | Real device, ideally an older one |
| **Metadata, screenshots, App Privacy answers** | App Store Connect, by hand |

A simulator pass plus these outstanding is a genuinely strong position — it is
far more than most submissions get — but it is not the same as a device pass.
Say which is which.
