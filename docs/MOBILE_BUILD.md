# Mechanicus mobile and web builds

Both targets use the same TypeScript simulation and 384×216 framebuffer. Android
embeds the production web build through the pinned Capacitor 7 bridge; this is
a packaged Android WebView application, not a native C++ renderer.

## Downloads

Open [Mechanicus Web and Android CI](https://github.com/Skalagrimmo/Mechanicus/actions/workflows/web-android.yml),
select a successful run and download the relevant artifact:

- **mechanicus-web** — extract the ZIP and serve its directory over HTTP, e.g.
  `python -m http.server 3000`. Do not open index.html as a file.
- **mechanicus-android-debug** — extract `mechanicus-debug.apk`, install as a
  test APK, no Termux or additional asset download required. Debug signing uses
  a cached per-project key; cache eviction can require uninstalling a previous
  test APK. This is not a Play Store release.

Android minimum API is 23 (Android 6); Chromium 111+ Android System WebView is
required for the modern CSS stack. Actual compatibility with a particular old
device must be tested. Native application opens in sensor landscape and hides
system bars; swipe from an edge reveals transient bars. Android Back dismisses
menus or toggles pause; from the title it exits. Backgrounding pauses the game.

## Build locally

Use Node 24, JDK 21 and Android SDK platform 35/build-tools 35.0.0.

```sh
npm ci --legacy-peer-deps
npm run lint
node --import tsx --test $(find src -name '*.test.ts' | sort)
npm run build
npm run android:prepare
cd android
./gradlew :app:assembleDebug
```

The native project is generated from the pinned Capacitor template. Do not edit
generated `android/` files as a source of truth; put native changes in
`android-support/`. The APK is in
`android/app/build/outputs/apk/debug/app-debug.apk`.

## Mobile controls and layout

The visible viewport is observed directly, including Chrome's toolbar
resize. The shell respects safe-area insets. Canvas backing dimensions track
its container with ResizeObserver. Touch controls appear on coarse pointers
in either orientation, independently of screen width. E is interaction;
P is parry; Y/X/A/B are EMP/dash/light/heavy. Touch release is pointer-captured
and cancel-safe. Menus scroll and controls are hidden while modal overlays
are open. Portrait web play remains possible with letterboxing; landscape
is recommended for a larger game viewport.

Local verification: unit tests, TypeScript and production build; generated
Android shell synced; Chromium viewport checks at 360×640, 640×280, 640×360
and 960×540. Android device/emulator and APK assembly are separate CI/device
checks.

## 0.2.2: performance diagnostics

The native-resolution canvas is now 384×216 on all displays; CSS maintains the
aspect ratio and scales it without a second full-screen canvas raster. The ART
renderer caches one sector's visible tiles, refreshing only newly visible cells,
animated liquid phases, or tiles changed by elemental reactions. PIX remains the
procedural comparison mode. Lighting uses two pre-rasterized radial stamps.

Android displays the FPS readout by default. Toggle it with **FPS** in the HUD
(or open the web build with `?perf=1`). Each approximately one-second gameplay
window reports callback FPS, P95 and maximum wall-clock frame interval, count of
frames over 33.4 ms, and average update (**U**) / Canvas submission (**D**) CPU
wall times. These timings exclude GPU completion and are not device benchmarks.
Pause, title, and status screens are excluded. The simulation delta clamp and
combat rules have not changed.

For a useful device report, capture the HUD in the same sector once while
standing, once while moving, and once in combat. Compare ART/PIX and CRT on/off.
Keep the handset cool and use the same performance mode for comparisons.
