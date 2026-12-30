#!/bin/bash
# Tries the app on an iPhone and an iPad simulator. Runs on the cloud Mac: bash .launch/try-ios.sh <folder with the .app>
# A cloud Mac's simulator can have a bad start, so a failed try is repeated once on a fresh simulator.
APP=$(find "$1" -maxdepth 1 -name '*.app' | head -1)
[ -n "$APP" ] || { echo "No app was built for the simulator"; exit 1; }
xcodebuild -version | tr '\n' ' '; echo
ID=$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$APP/Info.plist")
mkdir -p review
BUILT=$(/usr/libexec/PlistBuddy -c 'Print DTPlatformVersion' "$APP/Info.plist" 2>/dev/null)
NEWEST=$(xcrun simctl list runtimes | grep -oE '^iOS [0-9.]+' | sort -V | tail -1)

try() { python3 .launch/simulator_review.py --app "$APP" --out review > review/report.txt 2>&1; }

try; CODE=$?
# Only a failed start is worth a second try. A finding in the app's own files stays the same.
if grep '^\[FAIL\]' review/report.txt | grep -qv 'bundle:'; then
  cp review/report.txt review/first-try.txt
  # Why? Start the app once more with its own output, and keep what the simulator wrote about it.
  xcrun simctl launch --console-pty --terminate-running-process booted "$ID" > review/app-output.txt 2>&1 & P=$!
  sleep 20; kill $P 2>/dev/null
  xcrun simctl spawn booted log show --last 3m --style compact --predicate "eventMessage CONTAINS '$ID' OR process == '$(basename "$APP" .app)'" 2>&1 | tail -400 > review/simulator-log.txt & P=$!
  for _ in $(seq 60); do kill -0 $P 2>/dev/null || break; sleep 1; done; kill $P 2>/dev/null
  find ~/Library/Logs/DiagnosticReports -name '*.ips' -mmin -30 -exec cp {} review/ \; 2>/dev/null
  echo "First try failed, trying once more on a fresh simulator."
  xcrun simctl shutdown all; sleep 5
  try; CODE=$?
  find ~/Library/Logs/DiagnosticReports -name "$(basename "$APP" .app)*.ips" -mmin -30 -exec cp {} review/ \; 2>/dev/null
  [ $CODE = 0 ] && echo "The second try passed. Read first-try.txt and simulator-log.txt before you blame the simulator: it can be the app." || { echo "--- what the app wrote ---"; tail -30 review/app-output.txt; }
fi
echo "[INFO] tested on $NEWEST, built with the iOS $BUILT kit. Other iOS versions were not tested." >> review/report.txt
cat review/report.txt
exit $CODE
