#!/usr/bin/env bash
set -euo pipefail

build() {
  java -jar input-cache/publisher.jar -ig ig.ini -tx "$1" 2>&1 | tee build.log
}

if [[ "$TX" == "n/a" ]]; then
  echo "terminology=disabled" >> "$GITHUB_OUTPUT"
  echo "::warning::Terminology validation was explicitly disabled."
  echo "⚠️ Terminology validation was explicitly disabled." >> "$GITHUB_STEP_SUMMARY"
  build n/a
  exit
fi

echo "terminology=enabled" >> "$GITHUB_OUTPUT"
if build "$TX"; then
  exit 0
fi

echo "Build failed; retrying with terminology validation in 30 seconds."
sleep 30
if build "$TX"; then
  exit 0
fi

# A separate probe prevents unrelated Publisher failures from silently
# triggering an unvalidated build when the terminology server is available.
http_code=$(curl --silent --show-error --location --connect-timeout 10 --max-time 20 \
  --output /dev/null --write-out '%{http_code}' "${TX%/}/metadata") || http_code=000
if [[ "$http_code" != "000" && ! "$http_code" =~ ^5[0-9][0-9]$ ]]; then
  echo "::error::Publisher failed twice while the terminology server responded (HTTP ${http_code}); not falling back."
  exit 1
fi

echo "terminology=fallback" >> "$GITHUB_OUTPUT"
echo "::warning::Terminology server unavailable; this QA build does not include terminology validation."
echo "⚠️ Terminology server unavailable: this QA build does not include terminology validation." >> "$GITHUB_STEP_SUMMARY"
build n/a
