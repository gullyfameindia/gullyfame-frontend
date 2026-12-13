#!/bin/bash
# Release check for the Gully Fame mobile app: run before an App Store / Play Store build.
#   bash scripts/verify-production-ready.sh            (from apps/gully-fame-mobile)
#   SKIP_SLOW=1 bash scripts/verify-production-ready.sh   skips typecheck, lint and tests
# Exit code 0 = no failures (warnings are allowed), 1 = at least one failure.

cd "$(dirname "$0")/.." || exit 1

GREEN='\033[0;32m'; RED='\033[0;31m'; YELLOW='\033[1;33m'; NC='\033[0m'
PASSED=0; FAILED=0; WARNINGS=0
pass() { echo -e "${GREEN}✓ PASS${NC}  $1"; PASSED=$((PASSED + 1)); }
fail() { echo -e "${RED}✗ FAIL${NC}  $1"; FAILED=$((FAILED + 1)); }
warn() { echo -e "${YELLOW}⚠ WARN${NC}  $1"; WARNINGS=$((WARNINGS + 1)); }
json() { node -e "const v=(function(){return $1})();process.stdout.write(v===undefined?'':String(v))" 2>/dev/null; }

echo "Gully Fame mobile: release check"
echo "================================"

echo; echo "1. Local files EAS builds need (not in git)"
if [ -f google-services.json ]; then
  pkg=$(json "require('./google-services.json').client.map(c=>c.client_info.android_client_info.package_name).join(',')")
  app_pkg=$(json "require('./app.json').expo.android.package")
  case ",$pkg," in *",$app_pkg,"*) pass "google-services.json has a client for $app_pkg" ;;
    *) fail "google-services.json has no client for $app_pkg (found: $pkg)" ;; esac
else
  fail "google-services.json missing (download it from Firebase for the Android app)"
fi
XCF=$(ls -d vendor/ffmpeg-kit-ios-https/*.xcframework 2>/dev/null | wc -l | tr -d ' ')
if [ "$XCF" -ge 8 ]; then pass "FFmpeg iOS xcframeworks present ($XCF)"
else fail "FFmpeg iOS xcframeworks missing in vendor/ffmpeg-kit-ios-https ($XCF of 8): iOS builds fail at pod install"; fi
if [ -f .env ]; then pass ".env present (local development)"
else warn ".env missing: copy .env.example to .env for local development (EAS builds use eas.json)"; fi

echo; echo "2. Nothing secret is tracked in git"
TRACKED=$(git ls-files -- . | grep -E '(^|/)(\.env(\.local)?|google-services\.json|GoogleService-Info\.plist|sentry\.properties)$|\.(keystore|jks|p8|p12|pem|key|mobileprovision)$')
if [ -z "$TRACKED" ]; then pass "no env files, keys or store credentials tracked"
else fail "tracked files that must stay local:"; echo "$TRACKED" | sed 's/^/         /'; fi

echo; echo "3. app.json"
VERSION=$(json "require('./app.json').expo.version")
[ -n "$VERSION" ] && pass "app version $VERSION (bump it for every store release)" || fail "expo.version missing"
[ "$(json "require('./app.json').expo.ios.infoPlist.ITSAppUsesNonExemptEncryption")" = "false" ] \
  && pass "export compliance declared (ITSAppUsesNonExemptEncryption=false)" \
  || warn "ITSAppUsesNonExemptEncryption not set: App Store Connect asks on every upload"
CAM=$(json "(require('./app.json').expo.plugins.find(p=>Array.isArray(p)&&p[0]==='expo-camera')||[])[1]?.cameraPermission")
MIC=$(json "(require('./app.json').expo.plugins.find(p=>Array.isArray(p)&&p[0]==='expo-camera')||[])[1]?.microphonePermission")
[ -n "$CAM" ] && [ -n "$MIC" ] && pass "camera and microphone permission texts set" || fail "camera/microphone permission text missing (expo-camera plugin)"
grep -q '"android.permission.CAMERA"' app.json && grep -q '"android.permission.RECORD_AUDIO"' app.json \
  && pass "Android camera and microphone permissions declared" || fail "Android CAMERA/RECORD_AUDIO permission missing"

echo; echo "4. eas.json"
[ -n "$(json "require('./eas.json').build.production")" ] && pass "production build profile exists" || fail "no production build profile"
API=$(json "require('./eas.json').build.production.android.env.EXPO_PUBLIC_API_BASE_URL")
case "$API" in https://*) pass "production API is HTTPS ($API)" ;; *) fail "production EXPO_PUBLIC_API_BASE_URL is not https: '$API'" ;; esac
TRACK=$(json "require('./eas.json').submit.production.android.track")
[ "$TRACK" = "production" ] && pass "Play submit track: production" || warn "Play submit track is '$TRACK' (not production)"
[ -n "$(json "require('./eas.json').submit.production.ios")" ] && pass "iOS submit settings present" \
  || warn "no submit.production.ios in eas.json: eas submit will ask for the App Store Connect app"
if [ -n "$(json "require('./eas.json').build.production.android.env.SENTRY_DISABLE_AUTO_UPLOAD")" ]; then
  warn "Sentry source-map upload is off for production: crash reports show minified code"
else
  warn "Sentry source-map upload is on: the production build needs the SENTRY_AUTH_TOKEN EAS secret (check: eas env:list)"
fi

echo; echo "5. Code"
grep -q "transform-remove-console" babel.config.js && pass "console.log stripped from production bundles" || warn "transform-remove-console not configured"
[ -f src/components/ErrorBoundary.tsx ] && pass "ErrorBoundary component present" || fail "src/components/ErrorBoundary.tsx missing"
if [ -n "$SKIP_SLOW" ]; then
  warn "typecheck, lint and tests skipped (SKIP_SLOW set)"
else
  npx tsc --noEmit -p tsconfig.typecheck.json >/dev/null 2>&1 && pass "TypeScript: no errors" || fail "TypeScript errors (run: npm run typecheck)"
  LINT=$(npx expo lint 2>&1); echo "$LINT" | grep -qE "\([1-9][0-9]* errors?," && fail "lint errors (run: npm run lint)" || pass "lint: no errors"
  npx jest --ci --silent >/dev/null 2>&1 && pass "unit tests pass" || fail "unit tests fail (run: npm test)"
fi

echo; echo "================================"
echo -e "${GREEN}Passed: $PASSED${NC}   ${YELLOW}Warnings: $WARNINGS${NC}   ${RED}Failed: $FAILED${NC}"
if [ "$FAILED" -eq 0 ]; then echo -e "${GREEN}No blocking problems.${NC} Review the warnings before submitting."; exit 0; fi
echo -e "${RED}Fix the failures before building for the stores.${NC}"; exit 1
