#!/usr/bin/env bash
set -euo pipefail

if [[ -x /usr/libexec/java_home ]]; then
  compatible_java_home=$(/usr/libexec/java_home -v 21 2>/dev/null || true)
  if [[ -n "$compatible_java_home" ]]; then
    export JAVA_HOME="$compatible_java_home"
    export PATH="$JAVA_HOME/bin:$PATH"
  fi
fi

if [[ -z "${JAVA_HOME:-}" ]]; then
  echo "Android builds need JDK 21. Install JDK 21 or set JAVA_HOME to a supported JDK." >&2
  exit 1
fi

if [[ -z "${ANDROID_HOME:-}" ]]; then
  for sdk_candidate in "$HOME/Library/Android/sdk" "$HOME/Android/Sdk"; do
    if [[ -d "$sdk_candidate" ]]; then
      export ANDROID_HOME="$sdk_candidate"
      break
    fi
  done
fi

if [[ -n "${ANDROID_HOME:-}" ]]; then
  export ANDROID_SDK_ROOT="$ANDROID_HOME"
fi

if [[ -z "${ANDROID_HOME:-}" || ! -d "$ANDROID_HOME" ]]; then
  echo "Android SDK not found. Set ANDROID_HOME to your Android SDK folder." >&2
  exit 1
fi

cd android
exec ./gradlew "$@"
