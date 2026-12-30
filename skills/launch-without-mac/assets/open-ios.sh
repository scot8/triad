#!/bin/bash
# Opens the app on one iOS version and looks whether it stays open: bash .launch/open-ios.sh <the .app> <18, 26 or 27>
APP=$1; WANT=$2; mkdir -p review
ID=$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$APP/Info.plist"); NAME=$(basename "$APP" .app)
MIN=$(/usr/libexec/PlistBuddy -c 'Print MinimumOSVersion' "$APP/Info.plist"); BUILT=$(/usr/libexec/PlistBuddy -c 'Print DTPlatformVersion' "$APP/Info.plist")
if [ "${MIN%%.*}" -gt "$WANT" ]; then echo "[SKIP] iOS $WANT: this app needs iOS $MIN or newer" | tee review/result.txt; exit 0; fi
# The newest iOS of that number, on a normal iPhone.
read -r D OS < <(xcrun simctl list devices available -j | python3 -c '
import json, re, sys
found = []
for runtime, devices in json.load(sys.stdin)["devices"].items():
    v = re.search(r"\.iOS-(\d+)-(\d+)", runtime)
    if v and v[1] == sys.argv[1]:
        found += [((int(v[1]), int(v[2])), d["udid"]) for d in devices if re.match(r"iPhone \d+e?$", d["name"])]
if found: v, udid = max(found); print(udid, "%d.%d" % v)' "$WANT")
if [ -z "$D" ]; then echo "[SKIP] iOS $WANT: this Mac has no such iPhone simulator, so it was NOT tested" | tee review/result.txt; exit 0; fi

xcrun simctl boot "$D"; xcrun simctl bootstatus "$D" > /dev/null
open_it() {
  xcrun simctl uninstall "$D" "$ID" 2>/dev/null; xcrun simctl install "$D" "$APP" || return 1
  P=$(xcrun simctl launch "$D" "$ID"); P=${P##*: }; sleep 40; kill -0 "$P" 2>/dev/null
}
if open_it || { sleep 20; open_it; }; then CODE=0; echo "[PASS] iOS $OS: opens and stays open (built with the iOS $BUILT kit)" > review/result.txt
else CODE=1; echo "[FAIL] iOS $OS: the app closes by itself (built with the iOS $BUILT kit)" > review/result.txt; fi
xcrun simctl io "$D" screenshot "review/iOS-$OS.png" > /dev/null 2>&1
if [ $CODE = 1 ]; then sleep 20
  find ~/Library/Logs/DiagnosticReports -name "$NAME*.ips" -mmin -30 -exec cp {} review/ \; 2>/dev/null
  for f in review/*.ips; do [ -f "$f" ] && python3 -c '
import json, sys
d = json.loads(open(sys.argv[1]).read().split("\n", 1)[1]); images = d.get("usedImages", [])
print("why:", d.get("exception", {}).get("signal"), json.dumps(d.get("asi") or ""))
for x in d["threads"][d.get("faultingThread", 0)]["frames"][:8]: print("  ", images[x["imageIndex"]].get("name"), x.get("symbol") or "")' "$f" >> review/result.txt && break; done
fi
cat review/result.txt; exit $CODE
