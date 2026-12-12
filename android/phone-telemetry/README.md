# MAX for Android

## In-game controls

On Android 10 or later, install the signed MAX APK over MAX Traversal 0.2. Preserve the installed app and private recordings during the update. Open MAX and select **Menu → Vector Traversal → Android walking and running**.

The nested QWERTY keyboard controls recording, corrections, media, map construction, export and confirmed local erasure. The MAX scene displays the walking trail and captured triangles as geometry. Text and camera images use world-space billboards. Android supplies permission requests, document pickers, the camera and the foreground recording service. Recording can continue during camera use or with the screen off. The notification includes **Stop**.

## Movement and corrections

Steps alone move the strawman. Without a travel bearing the first direction is provisional. **Set walking direction**, a qualified GPS course, or a later observation can correct the path. The estimated speed and walk/run classification use step timing. GPS speed is a separate observation when available. GPS and Wi-Fi are independent, optional choices at session start. The recorder learns local Wi-Fi fingerprints near reference observations. A later unambiguous match can reposition the estimate. The GPS quality display summarizes reported fix radii in the current 25 m cell.

**Confirm position** accepts a person's east/north position in the current recording. **Copy recording reference** provides the frame identifier and observation time for a Patrol report. **Apply a Patrol report** opens a local file. The recorder hashes the exact input bytes and keeps the resulting correction and receipt. The original file remains under the control of the application that supplied it.

A position report uses the active session identifier, Android elapsed-realtime milliseconds, and metres in the session frame. The values below illustrate the format.

```json
{
  "schema": "wf.patrol.position.v1",
  "sessionId": "replace-with-recording-reference",
  "observedElapsedMs": 123400,
  "xMetres": 3.2,
  "zMetres": -2.7
}
```

A barrier report records an observed occupied rectangle and the side on which the person walked. If a recent continuous stride intersects that rectangle, the recorder shifts the provisional path onto the specified side. A gap or an earlier confirmed position limits the correction. The side is one of `north`, `south`, `east` or `west`. Both report formats accept an optional text field named `note`.

```json
{
  "schema": "wf.patrol.barrier.v1",
  "sessionId": "replace-with-recording-reference",
  "observedElapsedMs": 123400,
  "westM": 0, "eastM": 1, "southM": -1, "northM": 1,
  "accessibleSide": "north"
}
```

## Car and browser

On a compatible MAX driving screen, a fresh stationary Comma observation enables **Continue on foot with Android recorder**. Confirm **Attach parked Comma endpoint** in the active recording. The join records the trip, segment, car sample time and phone observation time. Each source retains its own axes and clock.

**Export movement for MAX** saves a selected derived recording page through Android's file picker. In MAX open **World destinations → Restaurants & routing → Android walking and running**. The browser fits Plate Runner inputs, displays the path on a level surface, and reports the endpoint error. Vehicle motion and recording gaps stay separate. Live walking capture runs inside MAX for Android.

## Building a local Earth map

Open **Photos, video and local map**. Choose or capture an observation. Review its recording frame, position, camera bearing and lens geometry. A single view supplies a colored low-poly panel at an assumed depth. Two overlapping views from known positions can supply measured triangles. Review suggested matches or mark corresponding corners on both views, then build the surface. A video supplies a still frame for the same workflow. Export the resulting Workshop map for local import in the tectonic plate editor.

## Data and build

Private recordings, learned places and maps use storage excluded from Android backup. Learned Wi-Fi places can retain a local keyed fingerprint associated with geographic coordinates for recognition across sessions. Movement exports carry relative path data and, when attached, a Comma join. Map exports carry Workshop geometry. Android's file picker controls the destination for each explicit export.

## Game refreshes

The APK includes the browser release from `map-stream-manifest.json`. A validated internet connection during app use triggers a check for newer MAX releases on GitHub. The release check sends no recordings or media. The loader checks the published digest, package, signing certificate, native version, release number and game asset hashes before an atomic replacement. The next cold launch reads the verified game assets. Open sessions retain the same archive until exit. Failed downloads leave the active archive untouched. New native functionality requires an Android package installation. A game refresh never installs downloaded Android code or changes the Comma.

## Build and signing

Use JDK 17, Android SDK and build tools 35, and Gradle 8.9. Run `node tools/build-map-stream.mjs --check` from the repository root and `gradle :app:assembleDebug :app:lintDebug` from `android/phone-telemetry`. The emulator check uses a debug build with WebView inspection enabled. Public artifacts use the release build with WebView inspection disabled.

Keep package ID `com.backupstrats.telemetry` and the certificate pinned in `signing-certificate.sha256`. Increase versionCode for changes to native behavior. Game-only publication retains the native code number. The existing release workflow restores the signing identity on the trusted production branch. Release filenames include the native code and GitHub workflow run number. Local release signing uses `MAX_ANDROID_KEYSTORE_PATH`, `MAX_ANDROID_KEYSTORE_PASSWORD`, `MAX_ANDROID_KEY_ALIAS` and `MAX_ANDROID_KEY_PASSWORD`. Keep private keys outside the repository.
