# MAX Traversal for Android

MAX Traversal records a walk locally on Android 10 or later. Open the app and tap **Start recording**. The Android foreground service owns the sensors while another app uses the camera or the screen is off. The notification has a Stop action. A stopped or interrupted recording remains available for export.

## Phone interface

The recorder and local atlas use the dark Backup Strats palette, including launch surfaces, dialogs, fields and system-bar icons. Recording is the primary action. Optional GPS/Wi-Fi sources and path corrections expand beneath it; capture and export remain directly available. Local data removal remains behind its own section and confirmation. Both screens account for system bars, display cutouts and the keyboard. Android supplies the single input method, with numeric entry for numeric coordinates and camera fields.

This interface update retains the same recorder, private storage, `wf.phone.traversal.v1` export and parked-Comma handoff. The native app is the local on-foot recorder; the Comma's live network viewer continues to run in the browser.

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

**Export movement for MAX** saves a selected derived recording page through Android's file picker. In MAX open **World destinations → Restaurants & routing → Android walking and running**. The browser fits Plate Runner inputs, displays the path on a level surface, and reports the endpoint error. Vehicle motion and recording gaps stay separate. Live tracking takes place in the standalone Android app.

## Building a local Earth map

Open **Photos, video and local map**. Choose or capture an observation. Review its recording frame, position, camera bearing and lens geometry. A single view supplies a colored low-poly panel at an assumed depth. Two overlapping views from known positions can supply measured triangles. Review suggested matches or mark corresponding corners on both views, then build the surface. A video supplies a still frame for the same workflow. Export the resulting Workshop map for local import in the tectonic plate editor.

## Data and build

The app has no Internet permission. Its private recordings, learned places and maps use storage excluded from Android backup. Learned Wi-Fi places can retain a local keyed fingerprint associated with geographic coordinates for recognition across sessions. Movement exports carry relative path data and, when attached, a Comma join. Map exports carry Workshop geometry. Android's file picker controls the destination for each explicit export.

For a debug APK, build with JDK 17, Android SDK 35 and Gradle 8.9 from this directory using `gradle :app:assembleDebug`. The Android build workflow also runs lint and model checks, verifies the package signature and permissions, and publishes the APK.

### Retained signing identity

Version 0.2 starts the retained signing identity authorized for a clean install of the December 4 preview. Later updates must retain `com.backupstrats.telemetry`, use that same key, and increase `versionCode`. The public certificate SHA-256 is recorded in `signing-certificate.sha256`; the private key stays outside the repository.

For a local signed build, set `MAX_ANDROID_KEYSTORE_PATH`, `MAX_ANDROID_KEYSTORE_PASSWORD`, `MAX_ANDROID_KEY_ALIAS`, and `MAX_ANDROID_KEY_PASSWORD` in the build environment. CI can restore the key from the protected `MAX_ANDROID_KEYSTORE_BASE64` secret with the same password and alias secrets. A missing identity produces a review artifact only. Public preview publication requires the actual signer to match the pinned certificate; a fresh disposable debug signature is never a replacement release.

The focused Android 15 interface check captures both screens, dialogs and numeric entry with Android set to light mode, at normal and enlarged text sizes. The resulting screenshots are attached to the workflow run for visual review.
