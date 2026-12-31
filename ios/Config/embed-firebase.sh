#!/bin/sh
# Xcode の入出力は App.xcconfig でプラットフォームごとに分離する。
set -eu

if [ "$CONFIGURATION" = Local ] || [ "$PLATFORM_NAME" = iphonesimulator ]; then
    : > "$SCRIPT_OUTPUT_FILE_0"
    exit 0
fi

invalid_configuration() {
    echo 'error: 実機用の Firebase 設定と署名チームを確認してください。' >&2
    exit 1
}

[ "$PLATFORM_NAME" = iphoneos ] || invalid_configuration
[ "$PRODUCT_BUNDLE_IDENTIFIER" = io.github.poteto317.dailyroutine ] || invalid_configuration
[ "$SCRIPT_INPUT_FILE_0" = "$SRCROOT/Private/GoogleService-Info.plist" ] || invalid_configuration
[ -s "$SCRIPT_INPUT_FILE_0" ] || invalid_configuration
# 汎用 iOS 向けの署名なし検証でも、実機用設定と production entitlement は必ず照合する。
if [ "${CODE_SIGNING_ALLOWED:-YES}" != NO ]; then
    case "${DEVELOPMENT_TEAM:-}" in ''|*[!A-Z0-9]*) invalid_configuration ;; esac
fi

firebase_value() {
    /usr/bin/plutil -extract "$1" raw -expect string -o - "$SCRIPT_INPUT_FILE_0" 2>/dev/null
}

[ "$(firebase_value PROJECT_ID)" = daily-routine-app-8a832 ] || invalid_configuration
[ "$(firebase_value BUNDLE_ID)" = "$PRODUCT_BUNDLE_IDENTIFIER" ] || invalid_configuration
sender="$(firebase_value GCM_SENDER_ID)" || invalid_configuration
case "$sender" in ''|*[!0-9]*) invalid_configuration ;; esac
app_id="$(firebase_value GOOGLE_APP_ID)" || invalid_configuration
case "$app_id" in "1:$sender:ios:"?*) ;; *) invalid_configuration ;; esac
hash_part="${app_id#1:$sender:ios:}"
case "$hash_part" in ''|*[!a-fA-F0-9]*) invalid_configuration ;; esac
api_key="$(firebase_value API_KEY)" || invalid_configuration
[ "${#api_key}" -eq 39 ] || invalid_configuration
case "$api_key" in *[!a-zA-Z0-9_-]*) invalid_configuration ;; AIza*) ;; *) invalid_configuration ;; esac
attest="$(/usr/libexec/PlistBuddy -c 'Print :com.apple.developer.devicecheck.appattest-environment' "$SCRIPT_INPUT_FILE_2" 2>/dev/null)" || invalid_configuration
[ "$attest" = production ] || invalid_configuration
/bin/cp "$SCRIPT_INPUT_FILE_0" "$SCRIPT_OUTPUT_FILE_0"
