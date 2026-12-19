#!/usr/bin/env bash
set -euo pipefail

export SECTION_INFO_SCREENSHOT_DIR
SECTION_INFO_SCREENSHOT_DIR=$(mktemp -d "$RUNNER_TEMP/section-info.XXXXXX")
mkdir "$SECTION_INFO_SCREENSHOT_DIR/demo"
test_pid=
cleanup() {
  if [[ -n "$test_pid" ]]; then
    kill "$test_pid" 2>/dev/null || true
  fi
}
trap cleanup EXIT

npm test &
test_pid=$!
for ((elapsed = 0; elapsed < 180; elapsed++)); do
  if [[ -f "$SECTION_INFO_SCREENSHOT_DIR/ready" ]]; then
    break
  fi
  if ! kill -0 "$test_pid" 2>/dev/null; then
    wait "$test_pid"
    echo "VS Code tests exited before displaying the screenshot demo." >&2
    exit 1
  fi
  sleep 1
done
if [[ ! -f "$SECTION_INFO_SCREENSHOT_DIR/ready" ]]; then
  echo "Timed out waiting for the Section Info demo." >&2
  exit 1
fi

# Give the editor renderer time to paint the selection and the pasted text.
sleep 3
import -window root -strip "PNG24:$RUNNER_TEMP/section-info-usage.png"
touch "$SECTION_INFO_SCREENSHOT_DIR/done"
wait "$test_pid"
trap - EXIT
