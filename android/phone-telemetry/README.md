# MAX for Android

## Upgrade storage

Install the signed update over the existing MAX package. Uninstallation and clearing app data erase local storage. Native recordings, Atlas files and the WebView profile stay in the original app directory.

On an upgrade from the packaged game, two detached, network-blocked WebViews use empty documents to copy supported game saves and display controls from the previous origin. The data-only helper in `app/src/main/origin-transfer.js` compiles into the native package. No game pages, web assets or loaders ship in the APK. The transfer runs before hosted navigation. Original values and existing destination values remain intact. A failed write leaves the transfer eligible for retry. Unsupported formats, private evidence, identities, account material, cookies and IndexedDB records remain in place under the previous origin.

Chromium can defer disk writes. The native completion receipt waits for a later app process to confirm the copied values or existing destination records without further writes. Interrupted copies can resume, and deletion after confirmation remains permanent in the hosted game.

The Android 15 debug companion seeds disposable storage, checks a reinstall and verifies the source, destination, conflicting preference and excluded identity across the cold and warm launches. The separate public APK check verifies the original release digest, certificate pin, package versions and an in-place release update on a fresh emulator.

## In-game controls

On Android 10 or later, an upgrade requires a later MAX APK signed by the original publisher. Preserve the installed app and private recordings. Open MAX with an internet connection for the first visit and select **Menu → Vector Traversal → Android walking and running**.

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

While parked, scan the **Join trail Wi-Fi** code on the Comma and return to MAX for Android. The second code opens the browser connection. Grant Wi-Fi access through **Allow Comma Wi-Fi** when requested. Android can also require precise location permission and enabled location services to identify the connected network.

A fresh measurement adds **View Car** to the normal title. The camera frames the car as a sphere on the World map. **Follow car** and **Cinematic car** change the shot. The resident retains movement controls and determines visibility. **Avatar view** returns to the resident. In an active Demo, **Back to Demo** restores the selected bot, pending order and camera.

**Teleport near car** moves the resident to supported ground. **Ride** attaches the in-game viewpoint to the seat. **Dismount** restores movement on foot, including during a signal gap. The controls apply only to MAX.

**Local origin** marks relative coordinates within a drive segment. The last measured pose stays fixed through a signal gap. **Stale** indicates an expired measurement. **Offline** indicates a disconnected Comma. Recordings remain on the device. The paired browser transfer can carry fresh hints alongside saved points. An ordinary public page never polls private Wi-Fi addresses.

The Android reader uses only the dedicated Wi-Fi network socket factory and the World Trails service on port 12783. On supported devices, a local-only Wi-Fi request retains a matching approved association. WebView loads the public site through Android’s normal internet connection. MAX leaves system routing unchanged. The Comma requires no internet access. No driving or monitoring commands enter the service.

Parked or passenger verification on a Samsung phone requires a fresh reading, one-tap map entry, position and heading changes, simultaneous cellular internet access, loss and recovery, and a matching public MAX build. Emulator results cover the interface with fixture data only.

On a compatible MAX driving screen, a fresh stationary Comma observation enables **Continue on foot with Android recorder**. Confirm **Attach parked Comma endpoint** in the active recording. The join records the trip, segment, car sample time and phone observation time. Each source retains its own axes and clock.

**Export movement for MAX** saves a selected derived recording page through Android's file picker. In MAX open **World destinations → Restaurants & routing → Android walking and running**. The browser fits Plate Runner inputs, displays the path on a level surface, and reports the endpoint error. Vehicle motion and recording gaps stay separate. Live walking capture runs inside MAX for Android.

## Building a local Earth map

Open **Photos, video and local map**. Choose or capture an observation. Review its recording frame, position, camera bearing and lens geometry. A single view supplies a colored low-poly panel at an assumed depth. Two overlapping views from known positions can supply measured triangles. Review suggested matches or mark corresponding corners on both views, then build the surface. A video supplies a still frame for the same workflow. Export the resulting Workshop map for local import in the tectonic plate editor.

## Data and build

Private recordings, learned places and maps use storage excluded from Android backup. Learned Wi-Fi places can retain a local keyed fingerprint associated with geographic coordinates for recognition across sessions. Movement exports carry relative path data and, when attached, a Comma join. Map exports carry Workshop geometry. Android's file picker controls the destination for each explicit export.

## Game refreshes

The Android 0.5 shell opens [the hosted MAX title](https://backupstrats.com/). The website owns the game, the hardware adapter and the verified cache. Website changes require a single web deployment. The APK contains no website or separate game updater. Only a change to the native shell requires an APK upgrade.

The native port targets only the top-level HTTPS title. Navigation closes the port. Opening the recorder or Atlas allows the corresponding view to read local display data. Leaving the view stops updates. Local Atlas previews use a private, non-cacheable WebView response. Previously saved recordings and media retain the Android package storage path. The upgrade copies supported browser saves into empty hosted slots and preserves the originals.

A failed initial title request can retry once after Android restores a validated, unblocked default connection. Recovery requires the foreground app and an initial host lookup, connection or timeout error. Successful entry, redirects, HTTP failures and TLS rejections end recovery.

## Build and signing

Use JDK 17, Android SDK and build tools 35, and Gradle 8.9. From `android/phone-telemetry`, run `gradle :app:assembleDebug :app:assembleRelease :app:lintDebug`. Run `python3 tools/check-shell.py app/build/outputs/apk/debug/*.apk app/build/outputs/apk/release/*.apk` to inspect both packages. The emulator check requires the deployed hosted bridge and a debug build with WebView inspection enabled. Public artifacts use the release build with WebView inspection disabled.

Keep package ID `com.backupstrats.telemetry` and the certificate pinned in `signing-certificate.sha256`. Increase versionCode for changes to native behavior. Game-only publication retains the native code number. The existing release workflow restores the signing identity on the trusted production branch. Release filenames include the native code and GitHub workflow run number. Local release signing uses `MAX_ANDROID_KEYSTORE_PATH`, `MAX_ANDROID_KEYSTORE_PASSWORD`, `MAX_ANDROID_KEY_ALIAS` and `MAX_ANDROID_KEY_PASSWORD`. Keep private keys outside the repository.
