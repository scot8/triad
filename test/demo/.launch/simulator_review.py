#!/usr/bin/env python3
"""Automated App Review reviewer simulation on the iOS Simulator.

Reproduces what an App Review engineer does to a build, without a human:
fresh install, cold launch, every permission denied, dark mode, largest
Dynamic Type, iPad compatibility, relaunch stability, and crash-report
scanning. Also inspects the *built* .app bundle, which catches purpose
strings and privacy manifests that never made it into the binary — the usual
failure mode for React Native, Expo, Flutter and Capacitor projects.

This turns guideline 2.1 (over 40% of unresolved issues) from something a user
promises they checked into something measured.

Usage:
    python3 simulator_review.py --app build/MyApp.app
    python3 simulator_review.py --app MyApp.app --device "iPhone 17" \
        --ipad "iPad Pro 11-inch (M4)" --out ./review-artifacts
    python3 simulator_review.py --app MyApp.app --emit-attestation attest.json

Exit codes: 0 = no failures, 1 = at least one check failed, 2 = bad usage.
"""

from __future__ import annotations

import argparse
import json
import os
import plistlib
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

PASS, FAIL, SKIP, WARN = "pass", "fail", "skip", "warn"

# simctl privacy services. Camera is deliberately absent: simctl cannot revoke
# it, so camera denial stays a manual check and is reported as such.
PRIVACY_SERVICES = [
    "location", "location-always", "contacts", "contacts-limited", "calendar",
    "reminders", "photos", "photos-add", "media-library", "microphone",
    "motion", "siri",
]

SANDBOX_HELP = (
    "simctl cannot reach CoreSimulatorService — this is an agent sandbox "
    "denial, NOT a broken Xcode. The sandbox blocks the Mach lookup to "
    "com.apple.CoreSimulator.CoreSimulatorService, so booting the simulator "
    "first or widening writable_roots does not help. Run this script outside "
    "the sandbox: approve the escalation when prompted, start Codex with "
    "'codex --sandbox danger-full-access', or set sandbox_mode = "
    "\"danger-full-access\" in .codex/config.toml for this project. Verify "
    "with: xcrun simctl list devices available"
)

PLACEHOLDER_PURPOSE = re.compile(
    r"^\s*$|^.{0,14}$|TODO|FIXME|XXX|lorem|placeholder|test|asdf|"
    r"^required\.?$|^needed\.?$|^to use this (?:app|feature)\.?$",
    re.IGNORECASE)


def sh(args, timeout=180):
    try:
        p = subprocess.run(args, capture_output=True, text=True, timeout=timeout)
        return p.returncode, p.stdout.strip(), p.stderr.strip()
    except subprocess.TimeoutExpired:
        return 124, "", f"timed out after {timeout}s"
    except FileNotFoundError as e:
        return 127, "", str(e)


class SimReview:
    def __init__(self, app: Path, out: Path, device: str | None,
                 ipad: str | None, settle: float):
        self.app = app
        self.out = out
        self.device_name = device
        self.ipad_name = ipad
        self.settle = settle
        self.results = []
        self.bundle_id = None
        self.udid = None

    def add(self, check, status, detail, evidence=None):
        self.results.append({"check": check, "status": status,
                             "detail": detail, "evidence": evidence or []})
        mark = {PASS: "PASS", FAIL: "FAIL", SKIP: "SKIP", WARN: "WARN"}[status]
        print(f"[{mark}] {check}: {detail}")

    # ---------- environment ----------

    # Seatbelt denies the Mach lookup to CoreSimulatorService, so simctl fails
    # this way inside an agent sandbox even though Xcode is installed fine.
    SANDBOX_SIGNS = (
        "CoreSimulatorService connection became invalid",
        "Unable to locate device set",
        "Operation not permitted",
        "Connection invalid",
        "Connection refused",
    )

    def preflight(self) -> bool:
        if not shutil.which("xcrun"):
            self.add("environment", FAIL,
                     "xcrun not found. Install Xcode and run "
                     "'sudo xcode-select -s /Applications/Xcode.app'.")
            return False
        rc, out, err = sh(["xcrun", "simctl", "list", "devices", "available", "-j"])
        if rc != 0 or not out.strip():
            blob = f"{err}\n{out}"
            if any(s in blob for s in self.SANDBOX_SIGNS):
                self.add("environment", FAIL, SANDBOX_HELP, [
                    ln for ln in err.splitlines()
                    if any(s in ln for s in self.SANDBOX_SIGNS)][:3])
            else:
                self.add("environment", FAIL,
                         "simctl failed. Open Xcode once so it installs its "
                         "components, then retry.", err.splitlines()[:3])
            return False
        try:
            self.devices = json.loads(out)["devices"]
        except Exception as e:
            self.add("environment", FAIL, f"cannot parse simctl device list: {e}")
            return False
        if not any(d for devs in self.devices.values() for d in devs
                   if d.get("isAvailable")):
            self.add("environment", FAIL,
                     "no simulator devices available. Install an iOS runtime in "
                     "Xcode > Settings > Components, then retry.")
            return False
        return True

    def pick_device(self, name_hint: str | None, want_ipad=False) -> str | None:
        """Prefer an already-booted device, else the newest matching runtime."""
        candidates = []
        for runtime, devs in self.devices.items():
            if "iOS" not in runtime:
                continue
            for d in devs:
                if not d.get("isAvailable"):
                    continue
                nm = d["name"]
                is_ipad = nm.startswith("iPad")
                if want_ipad != is_ipad:
                    continue
                if name_hint and name_hint.lower() not in nm.lower():
                    continue
                candidates.append((runtime, d))
        if not candidates:
            return None
        booted = [c for c in candidates if c[1]["state"] == "Booted"]
        pool = booted or candidates
        pool.sort(key=lambda c: c[0])  # newest runtime string sorts last
        return pool[-1][1]["udid"]

    def boot(self, udid: str) -> bool:
        rc, out, _ = sh(["xcrun", "simctl", "list", "devices", "-j"])
        state = None
        try:
            for devs in json.loads(out)["devices"].values():
                for d in devs:
                    if d["udid"] == udid:
                        state = d["state"]
        except Exception:
            pass
        if state == "Booted":
            return True
        rc, _, err = sh(["xcrun", "simctl", "boot", udid], timeout=240)
        if rc != 0 and "Booted" not in err:
            self.add("boot simulator", FAIL, f"could not boot {udid}: {err}")
            return False
        # Wait for the device to finish booting before installing.
        for _ in range(60):
            rc, out, _ = sh(["xcrun", "simctl", "bootstatus", udid], timeout=20)
            if rc == 0:
                return True
            time.sleep(2)
        return True

    # ---------- checks ----------

    def check_bundle(self):
        """Inspect the built .app — the artifact Apple actually validates."""
        info_path = self.app / "Info.plist"
        if not info_path.exists():
            self.add("bundle: Info.plist", FAIL,
                     f"no Info.plist in {self.app}. Is this a built .app bundle?")
            return False
        try:
            info = plistlib.loads(info_path.read_bytes())
        except Exception as e:
            self.add("bundle: Info.plist", FAIL, f"unreadable: {e}")
            return False

        self.bundle_id = info.get("CFBundleIdentifier")
        self.add("bundle: identity", PASS,
                 f"{self.bundle_id} v{info.get('CFBundleShortVersionString')} "
                 f"build {info.get('CFBundleVersion')}, "
                 f"min iOS {info.get('MinimumOSVersion')}")

        # Purpose strings must exist in the shipped binary, not just in source.
        purposes = {k: v for k, v in info.items()
                    if k.startswith("NS") and k.endswith("UsageDescription")}
        bad = [k for k, v in purposes.items()
               if not isinstance(v, str) or PLACEHOLDER_PURPOSE.match(v.strip())]
        if bad:
            self.add("bundle: purpose strings", FAIL,
                     "vague, empty or placeholder purpose strings in the built "
                     "app (5.1.1(ii)): " + ", ".join(sorted(bad)),
                     [f"{k} = {purposes[k]!r}" for k in sorted(bad)])
        elif purposes:
            self.add("bundle: purpose strings", PASS,
                     f"{len(purposes)} declared, all substantive")
        else:
            self.add("bundle: purpose strings", SKIP,
                     "no permission usage descriptions declared")

        # PrivacyInfo.xcprivacy must be present in the app and each framework
        # that needs one. Generated projects routinely drop it.
        app_manifest = (self.app / "PrivacyInfo.xcprivacy").exists()
        fw_dir = self.app / "Frameworks"
        frameworks = sorted(p.name for p in fw_dir.glob("*.framework")) if \
            fw_dir.exists() else []
        fw_without = [p.name for p in fw_dir.glob("*.framework")
                      if not (p / "PrivacyInfo.xcprivacy").exists()] if \
            fw_dir.exists() else []
        if app_manifest:
            self.add("bundle: privacy manifest", PASS,
                     "PrivacyInfo.xcprivacy present in the app bundle")
        else:
            self.add("bundle: privacy manifest", WARN,
                     "no PrivacyInfo.xcprivacy in the built app. Required if the "
                     "app uses required-reason APIs or collects data; its "
                     "absence from the *bundle* is a common generated-project "
                     "bug even when the source file exists.")
        if fw_without:
            self.add("bundle: SDK manifests", WARN,
                     f"{len(fw_without)} of {len(frameworks)} embedded "
                     "frameworks ship no privacy manifest. SDKs on Apple's list "
                     "must provide one and be signed, or upload fails with "
                     "ITMS-91125.", fw_without[:10])

        modes = info.get("UIBackgroundModes") or []
        if modes:
            self.add("bundle: background modes", WARN,
                     f"declares {', '.join(modes)} — each must be genuinely "
                     "implemented or App Review rejects under 2.5.4")

        if info.get("ITSAppUsesNonExemptEncryption") is None:
            self.add("bundle: export compliance", WARN,
                     "ITSAppUsesNonExemptEncryption not set; App Store Connect "
                     "will hold the build for the encryption question")
        return True

    def install_and_launch(self, udid: str, label: str) -> tuple[bool, int | None]:
        sh(["xcrun", "simctl", "terminate", udid, self.bundle_id], timeout=30)
        sh(["xcrun", "simctl", "uninstall", udid, self.bundle_id], timeout=60)
        rc, _, err = sh(["xcrun", "simctl", "install", udid, str(self.app)],
                        timeout=300)
        if rc != 0:
            self.add(f"{label}: install", FAIL, f"install failed: {err}")
            return False, None
        rc, out, err = sh(["xcrun", "simctl", "launch", udid, self.bundle_id],
                          timeout=120)
        if rc != 0:
            self.add(f"{label}: launch", FAIL,
                     f"app failed to launch: {err or out}")
            return False, None
        m = re.search(r":\s*(\d+)", out)
        pid = int(m.group(1)) if m else None
        return True, pid

    def alive(self, pid: int | None) -> bool:
        if not pid:
            return False
        time.sleep(self.settle)
        rc, _, _ = sh(["ps", "-p", str(pid)], timeout=20)
        return rc == 0

    def shot(self, udid: str, name: str) -> str | None:
        self.out.mkdir(parents=True, exist_ok=True)
        path = self.out / f"{name}.png"
        rc, _, _ = sh(["xcrun", "simctl", "io", udid, "screenshot", str(path)],
                      timeout=60)
        return str(path) if rc == 0 and path.exists() else None

    def check_cold_launch(self, udid: str):
        ok, pid = self.install_and_launch(udid, "cold launch")
        if not ok:
            return
        if self.alive(pid):
            s = self.shot(udid, "01-cold-launch")
            self.add("cold launch (fresh install)", PASS,
                     f"still running {self.settle:.0f}s after launch",
                     [s] if s else [])
        else:
            self.shot(udid, "01-cold-launch-CRASHED")
            self.add("cold launch (fresh install)", FAIL,
                     "app exited within "
                     f"{self.settle:.0f}s of launch on a clean install. This is "
                     "the single most common rejection (2.1).")

    def check_permission_denial(self, udid: str):
        sh(["xcrun", "simctl", "privacy", udid, "reset", "all", self.bundle_id])
        revoked = []
        for svc in PRIVACY_SERVICES:
            rc, _, _ = sh(["xcrun", "simctl", "privacy", udid, "revoke", svc,
                           self.bundle_id], timeout=30)
            if rc == 0:
                revoked.append(svc)
        sh(["xcrun", "simctl", "terminate", udid, self.bundle_id], timeout=30)
        rc, out, err = sh(["xcrun", "simctl", "launch", udid, self.bundle_id],
                          timeout=120)
        m = re.search(r":\s*(\d+)", out)
        pid = int(m.group(1)) if m else None
        if rc == 0 and self.alive(pid):
            s = self.shot(udid, "02-permissions-denied")
            self.add("all permissions denied", PASS,
                     f"survives with {len(revoked)} services revoked",
                     [s] if s else [])
        else:
            self.shot(udid, "02-permissions-denied-CRASHED")
            self.add("all permissions denied", FAIL,
                     "app crashed or would not launch with permissions denied. "
                     "Reviewers routinely decline prompts; the app must degrade "
                     "gracefully (2.1).")
        self.add("camera denial", SKIP,
                 "simctl cannot revoke camera access — test this by hand")
        sh(["xcrun", "simctl", "privacy", udid, "reset", "all", self.bundle_id])

    def ensure_foreground(self, udid: str) -> int | None:
        """Launch the app and confirm it is running.

        Several simctl operations — notably 'privacy reset' — terminate the
        app. Without this, later screenshots capture the home screen while the
        check still reports success.
        """
        rc, out, _ = sh(["xcrun", "simctl", "launch", udid, self.bundle_id],
                        timeout=120)
        if rc != 0:
            return None
        m = re.search(r":\s*(\d+)", out)
        pid = int(m.group(1)) if m else None
        if not pid:
            return None
        time.sleep(2)
        rc, _, _ = sh(["ps", "-p", str(pid)], timeout=20)
        return pid if rc == 0 else None

    def check_appearance(self, udid: str):
        sh(["xcrun", "simctl", "ui", udid, "appearance", "dark"], timeout=30)
        if self.ensure_foreground(udid):
            time.sleep(2)
            s = self.shot(udid, "03-dark-mode")
            self.add("dark mode", PASS if s else WARN,
                     "screenshot captured with the app in the foreground" if s
                     else "could not capture screenshot", [s] if s else [])
        else:
            self.add("dark mode", WARN,
                     "could not bring the app to the foreground; skipping the "
                     "screenshot rather than capturing the home screen")
        sh(["xcrun", "simctl", "ui", udid, "appearance", "light"], timeout=30)

        big = "accessibility-extra-extra-extra-large"
        rc, _, _ = sh(["xcrun", "simctl", "ui", udid, "content_size", big],
                      timeout=30)
        if rc != 0:
            self.add("largest Dynamic Type", SKIP, "content_size unsupported")
            return
        if self.ensure_foreground(udid):
            time.sleep(2)
            s = self.shot(udid, "04-dynamic-type-largest")
            self.add("largest Dynamic Type", PASS if s else WARN,
                     "screenshot captured — inspect for clipped or overlapping "
                     "text (4.0 design)", [s] if s else [])
        else:
            self.add("largest Dynamic Type", WARN,
                     "could not bring the app to the foreground; skipping the "
                     "screenshot rather than capturing the home screen")
        sh(["xcrun", "simctl", "ui", udid, "content_size", "large"])

    def check_relaunch(self, udid: str):
        sh(["xcrun", "simctl", "terminate", udid, self.bundle_id], timeout=30)
        time.sleep(1)
        rc, out, _ = sh(["xcrun", "simctl", "launch", udid, self.bundle_id],
                        timeout=120)
        m = re.search(r":\s*(\d+)", out)
        if rc == 0 and self.alive(int(m.group(1)) if m else None):
            s = self.shot(udid, "05-relaunch")
            self.add("relaunch stability", PASS,
                     "second launch survives (state restoration is sane)",
                     [s] if s else [])
        else:
            self.add("relaunch stability", FAIL,
                     "app failed on relaunch — often corrupt persisted state")

    def check_ipad(self):
        udid = self.pick_device(self.ipad_name, want_ipad=True)
        if not udid:
            self.add("iPad compatibility", SKIP,
                     "no iPad simulator available. An iPhone-only app must still "
                     "run correctly on iPad; install an iPad runtime and retry.")
            return
        if not self.boot(udid):
            return
        ok, pid = self.install_and_launch(udid, "iPad")
        if not ok:
            return
        if self.alive(pid):
            s = self.shot(udid, "06-ipad")
            self.add("iPad compatibility", PASS,
                     "launches on iPad — inspect the screenshot for a stretched "
                     "or broken layout, which is an explicit rejection cause",
                     [s] if s else [])
        else:
            self.add("iPad compatibility", FAIL,
                     "app crashed on iPad; iPhone apps must still work there")
        sh(["xcrun", "simctl", "shutdown", udid], timeout=60)

    def check_crash_reports(self):
        d = Path.home() / "Library/Logs/DiagnosticReports"
        if not d.exists():
            return
        cutoff = time.time() - 1800
        name = self.app.stem
        hits = [p.name for p in d.glob("*.ips")
                if p.stat().st_mtime > cutoff and name.lower() in p.name.lower()]
        if hits:
            self.add("crash reports", FAIL,
                     f"{len(hits)} crash report(s) generated during this run",
                     hits[:5])
        else:
            self.add("crash reports", PASS, "none generated during this run")

    # ---------- orchestration ----------

    def run(self) -> int:
        if not self.preflight():
            return 2
        if not self.check_bundle() or not self.bundle_id:
            return 2
        udid = self.pick_device(self.device_name, want_ipad=False)
        if not udid:
            self.add("environment", FAIL,
                     f"no iPhone simulator matching {self.device_name!r}")
            return 2
        if not self.boot(udid):
            return 2
        self.udid = udid
        self.check_cold_launch(udid)
        if any(r["check"].startswith("cold launch") and r["status"] == FAIL
               for r in self.results):
            self.add("remaining runtime checks", SKIP,
                     "skipped because the app does not survive a cold launch")
            self.check_crash_reports()
            return 1
        self.check_permission_denial(udid)
        self.check_appearance(udid)
        self.check_relaunch(udid)
        self.check_ipad()
        self.check_crash_reports()
        return 1 if any(r["status"] == FAIL for r in self.results) else 0


def build_attestation(results) -> dict:
    """Map measured results onto confidence_score.py categories.

    Only states this script genuinely observed are marked pass. Everything it
    cannot see from a simulator stays unverified on purpose.
    """
    def status_of(prefix):
        rs = [r for r in results if r["check"].startswith(prefix)]
        if not rs:
            return None
        if any(r["status"] == FAIL for r in rs):
            return FAIL
        if all(r["status"] == SKIP for r in rs):
            return None
        return PASS

    runtime = [status_of(p) for p in
               ("cold launch", "all permissions denied", "relaunch",
                "iPad compatibility", "crash reports")]
    runtime = [s for s in runtime if s]
    if FAIL in runtime:
        completeness = "fail"
    elif len(runtime) >= 4:
        completeness = "pass"
    elif runtime:
        completeness = "partial"
    else:
        completeness = "unverified"

    bundle = [status_of(p) for p in
              ("bundle: purpose strings", "bundle: privacy manifest")]
    bundle = [s for s in bundle if s]
    privacy = "fail" if FAIL in bundle else (
        "partial" if bundle else "unverified")

    tech = status_of("bundle: identity")
    technical = "partial" if tech == PASS else "unverified"

    return {
        "_comment": (
            "Generated by simulator_review.py. Categories it measured are set; "
            "everything else stays unverified because a simulator run cannot "
            "observe it. Fill in the rest by hand before scoring."
        ),
        "_submission_type": "first",
        "categories": {
            "completeness": completeness,
            "reviewer_access": "unverified",
            "product_judgment": "unverified",
            "metadata": "unverified",
            "privacy": privacy,
            "payments": "unverified",
            "accounts": "unverified",
            "safety": "unverified",
            "legal": "unverified",
            "technical": technical,
        },
        "notes": {
            "completeness": "Measured on the iOS Simulator by simulator_review.py.",
            "privacy": "Built-bundle inspection only; App Privacy answers and "
                       "policy consistency still need a human.",
            "technical": "App installs and launches; SDK floor and upload "
                         "validation still need a TestFlight upload.",
        },
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--app", help="path to the built .app bundle")
    ap.add_argument("--check-env", action="store_true",
                    help="verify simulator access and exit; no build needed")
    ap.add_argument("--device", default=None, help='iPhone simulator name hint')
    ap.add_argument("--ipad", default=None, help="iPad simulator name hint")
    ap.add_argument("--out", default="./review-artifacts",
                    help="directory for screenshots")
    ap.add_argument("--settle", type=float, default=6.0,
                    help="seconds to wait before judging a launch survived")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--emit-attestation", metavar="FILE",
                    help="write a confidence_score.py attestation of what was "
                         "actually measured")
    args = ap.parse_args()

    if args.check_env:
        probe = SimReview(Path("."), Path("."), args.device, args.ipad, 0)
        ok = probe.preflight()
        if ok:
            n = sum(1 for devs in probe.devices.values() for d in devs
                    if d.get("isAvailable"))
            iphone = probe.pick_device(args.device, want_ipad=False)
            ipad = probe.pick_device(args.ipad, want_ipad=True)
            print(f"[PASS] environment: simulator access works, {n} devices "
                  f"available (iPhone: {'yes' if iphone else 'NO'}, "
                  f"iPad: {'yes' if ipad else 'NO'})")
        return 0 if ok else 2

    if not args.app:
        print("--app is required (or use --check-env)", file=sys.stderr)
        return 2
    app = Path(args.app).expanduser().resolve()
    if not app.exists() or app.suffix != ".app":
        print(f"Not a .app bundle: {app}", file=sys.stderr)
        return 2

    r = SimReview(app, Path(args.out).expanduser().resolve(), args.device,
                  args.ipad, args.settle)
    print(f"Reviewer simulation — {app.name}\n")
    rc = r.run()

    counts = {s: sum(1 for x in r.results if x["status"] == s)
              for s in (PASS, FAIL, WARN, SKIP)}
    if args.json:
        print(json.dumps({"app": str(app), "bundle_id": r.bundle_id,
                          "counts": counts, "results": r.results}, indent=2))
    else:
        print(f"\n{'=' * 66}")
        print(f"{counts[PASS]} passed, {counts[FAIL]} failed, "
              f"{counts[WARN]} warnings, {counts[SKIP]} skipped")
        print(f"Screenshots: {r.out}")
        print("=" * 66)
        print("\nLook at the screenshots before declaring this clean: a running "
              "app\nthat renders a blank screen, placeholder copy or clipped "
              "text still\nfails 2.1, and only your eyes can see that.")
        print("\nNot covered here — verify by hand: demo-account sign-in, "
              "IPv6-only\nnetwork, offline behaviour, camera denial, sandbox "
              "purchases and\nrestore, and in-app account deletion.")

    if args.emit_attestation:
        Path(args.emit_attestation).write_text(
            json.dumps(build_attestation(r.results), indent=2), encoding="utf-8")
        print(f"\nAttestation written to {args.emit_attestation}")
    return rc


if __name__ == "__main__":
    sys.exit(main())
