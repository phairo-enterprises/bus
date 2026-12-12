package com.backupstrats.telemetry;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.sqlite.SQLiteDatabase;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.nio.file.attribute.BasicFileAttributes;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.text.DateFormat;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Android operations behind the engine's walking recorder. All entry points run on the main thread. */
final class RecorderController {
    private static final int PERMISSIONS = 21, EXPORT = 22, PATROL = 23;
    private static boolean wiping;
    static boolean erasing() { return wiping; }

    private final MainActivity host;
    private final ExecutorService files = Executors.newSingleThreadExecutor();
    private boolean gps, wifi, asking, loading, attaching, destroyed;
    private String feedback = "", quality = "", cell;
    private long qualityChecked;
    private CommaHandoff pending;
    private String exporting, patrolFrame;
    private int exportPage;
    private long exportThrough;
    private Map<String, Session> sessions = Collections.emptyMap();
    private JSONArray choices = new JSONArray();
    private List<Map<String, Object>> lastTrail;
    private JSONArray path = new JSONArray();

    RecorderController(MainActivity host) { this.host = host; }

    void restore(Bundle saved, Intent intent) {
        if (saved != null) {
            gps = saved.getBoolean("gps");
            wifi = saved.getBoolean("wifi");
            asking = saved.getBoolean("asking");
            exporting = saved.getString("exporting");
            exportPage = saved.getInt("exportPage");
            exportThrough = saved.getLong("exportThrough");
            patrolFrame = saved.getString("patrolFrame");
        }
        pending = CommaHandoff.from(intent);
        if (pending != null) feedback = "Parked endpoint received. Confirm attachment during recording.";
    }

    void receive(Intent intent) {
        CommaHandoff incoming = CommaHandoff.from(intent);
        if (incoming == null) return;
        pending = incoming;
        say("Parked endpoint received. Confirm attachment during recording.");
    }

    void save(Bundle out) {
        out.putBoolean("gps", gps);
        out.putBoolean("wifi", wifi);
        out.putBoolean("asking", asking);
        out.putString("exporting", exporting);
        out.putInt("exportPage", exportPage);
        out.putLong("exportThrough", exportThrough);
        out.putString("patrolFrame", patrolFrame);
    }

    void destroy() {
        destroyed = true;
        files.shutdown();
    }

    private boolean alive() { return !destroyed && !host.isDestroyed() && !host.isFinishing(); }
    private void say(String text) {
        feedback = text;
        if (alive()) host.refreshEngine();
    }

    private String endpoint() {
        return pending == null ? "" : pending.trip + "/" + pending.segment + "/" + pending.sampleMs;
    }

    private void readQuality(String frame, double x, double z) {
        long now = SystemClock.elapsedRealtime();
        String key = frame + "/" + Math.floor(x / 25) + "/" + Math.floor(z / 25);
        if (key.equals(cell) && now - qualityChecked <= 15000) return;
        if (!key.equals(cell)) quality = "";
        cell = key;
        qualityChecked = now;
        files.execute(() -> {
            String value;
            try { value = TrackStore.qualityAt(host, frame, x, z); }
            catch (RuntimeException e) { value = "GPS quality unavailable"; }
            String label = value;
            host.runOnUiThread(() -> {
                if (alive() && key.equals(cell)) {
                    quality = label;
                    host.refreshEngine();
                }
            });
        });
    }

    JSONObject snapshot() {
        TrackService service = TrackService.current;
        String frame = service == null || service.id == null ? "" : service.id;
        JSONObject metrics = new JSONObject();
        try {
            if (!frame.isEmpty() && alive()) {
                service.refresh();
                Map<String, Object> display = service.display;
                // Include only fields rendered by MAX. Keep raw sensor and location
                // observations, network identifiers and stored receipts native.
                for (String key : new String[]{"mode","speedMps","steps","xMetres","zMetres","accuracyMetres","source"})
                    metrics.put(key, display.get(key));
                if (metrics.has("xMetres") && metrics.has("zMetres"))
                    readQuality(frame, metrics.getDouble("xMetres"), metrics.getDouble("zMetres"));
                List<Map<String, Object>> points = service.trail;
                if (points != lastTrail) {
                    JSONArray next = new JSONArray();
                    for (Map<String, Object> p : points) {
                        next.put(new JSONObject().put("xMetres", p.get("xMetres"))
                            .put("zMetres", p.get("zMetres"))
                            .put("segmentStart", Boolean.TRUE.equals(p.get("segmentStart"))));
                    }
                    path = next;
                    lastTrail = points;
                }
            } else {
                cell = null;
                quality = "";
                if (lastTrail != null) { path = new JSONArray(); lastTrail = null; }
            }
            return new JSONObject().put("active", service != null)
                .put("asking", asking || TrackService.starting || wiping || (service != null && frame.isEmpty()))
                .put("gps", gps).put("wifi", wifi).put("frame", frame)
                .put("status", service != null ? service.status : TrackService.starting ? "Starting" : "Recorder stopped")
                .put("feedback", feedback).put("endpoint", endpoint())
                .put("metrics", metrics).put("quality", quality).put("trail", path)
                .put("sessions", choices).put("loading", loading);
        } catch (JSONException e) { throw new IllegalStateException(e); }
    }

    void command(String action, JSONObject args) {
        if (!alive() || action == null || wiping) return;
        if (args == null) args = new JSONObject();
        try {
            switch (action) {
                case "start":
                    if (!asking && !TrackService.starting && TrackService.current == null) start();
                    return;
                case "options":
                    if (!asking && !TrackService.starting && TrackService.current == null) {
                        if (args.opt("gps") instanceof Boolean) gps = args.optBoolean("gps");
                        if (args.opt("wifi") instanceof Boolean) wifi = args.optBoolean("wifi");
                        host.refreshEngine();
                    }
                    return;
                case "sessions": loadSessions(); return;
                case "export": pickDestination(args); return;
                case "erase":
                    if (Boolean.TRUE.equals(args.opt("confirm"))) erase();
                    return;
            }

            TrackService service = TrackService.current;
            if (service == null || service.id == null) { say("Start a recording first."); return; }
            String frame = service.id;
            if (!frame.equals(args.opt("frame"))) { say("The active recording changed."); return; }
            switch (action) {
                case "stop":
                    host.stopService(new Intent(host, TrackService.class));
                    say("Recording stopped. The path remains on the phone.");
                    break;
                case "heading":
                    double degrees = args.optDouble("degrees", Double.NaN);
                    if (!Double.isFinite(degrees) || degrees < 0 || degrees >= 360) {
                        say("Enter a direction from 0 to less than 360 degrees."); return;
                    }
                    service.heading(frame, degrees, ok -> say(ok ? "Walking direction updated." : "Direction update failed."));
                    break;
                case "position":
                    position(service, frame, args.optDouble("x", Double.NaN), args.optDouble("z", Double.NaN));
                    break;
                case "copy":
                    String ref = new JSONObject().put("sessionId", frame)
                        .put("observedElapsedMs", SystemClock.elapsedRealtime()).toString();
                    host.getSystemService(ClipboardManager.class)
                        .setPrimaryClip(ClipData.newPlainText("Local recording reference", ref));
                    say("Recording reference and observation time copied.");
                    break;
                case "patrol": pickReport(frame); break;
                case "attach": attach(service, frame, args); break;
                default: say("Unknown recorder action.");
            }
        } catch (Exception e) {
            say("Android could not complete the recorder action.");
        }
    }

    private boolean missing(String permission) {
        return host.checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED;
    }

    private void start() {
        List<String> permissions = new ArrayList<>();
        if (missing(Manifest.permission.ACTIVITY_RECOGNITION)) permissions.add(Manifest.permission.ACTIVITY_RECOGNITION);
        if ((gps || wifi) && missing(Manifest.permission.ACCESS_FINE_LOCATION)) {
            permissions.add(Manifest.permission.ACCESS_COARSE_LOCATION);
            permissions.add(Manifest.permission.ACCESS_FINE_LOCATION);
        }
        if (Build.VERSION.SDK_INT >= 33 && missing(Manifest.permission.POST_NOTIFICATIONS))
            permissions.add(Manifest.permission.POST_NOTIFICATIONS);
        if (permissions.isEmpty()) { startRecording(); return; }
        asking = true;
        try { host.requestPermissions(permissions.toArray(new String[0]), PERMISSIONS); }
        catch (RuntimeException ex) { asking = false; throw ex; }
        host.refreshEngine();
    }

    void permissions(int request, String[] names, int[] grants) {
        if (request != PERMISSIONS || !asking || !alive()) return;
        asking = false;
        if (grants != null && grants.length != 0) startRecording();
        else say("Recording cancelled.");
    }

    private void startRecording() {
        if (wiping || TrackService.current != null || TrackService.starting) return;
        if (missing(Manifest.permission.ACTIVITY_RECOGNITION)) {
            say("Physical activity permission is required to record steps."); return;
        }
        boolean locationDenied = (gps || wifi) && missing(Manifest.permission.ACCESS_FINE_LOCATION);
        if (locationDenied) { gps = false; wifi = false; }
        TrackService.starting = true;
        try {
            if (host.startForegroundService(new Intent(host, TrackService.class).setAction(TrackService.START)
                    .putExtra("gps", gps).putExtra("wifi", wifi)) == null) {
                TrackService.starting = false;
                say("Android could not start recording."); return;
            }
        } catch (RuntimeException ex) {
            TrackService.starting = false;
            say("Android could not start recording."); return;
        }
        say(locationDenied ? "Precise location unavailable. Recording with movement sensors." :
            "Recording stays on the phone until export.");
    }

    private void attach(TrackService service, String frame, JSONObject args) {
        if (attaching || !Boolean.TRUE.equals(args.opt("confirm"))) return;
        if (pending == null || !endpoint().equals(args.opt("endpoint"))) {
            say("The parked endpoint changed. Review the new endpoint first."); return;
        }
        CommaHandoff selected = pending;
        attaching = true;
        service.handoff(frame, selected, ok -> {
            attaching = false;
            if (ok && pending == selected) {
                pending = null;
                host.setIntent(new Intent(host, MainActivity.class));
            }
            say(ok ? "Parked endpoint attached." : "The active recording changed.");
        });
    }

    private void position(TrackService service, String frame, double x, double z) throws Exception {
        if (!Double.isFinite(x) || !Double.isFinite(z)) {
            say("Enter finite east and north coordinates in metres."); return;
        }
        long time = SystemClock.elapsedRealtime();
        String body = new JSONObject().put("schema","wf.patrol.position.v1").put("sessionId",frame)
            .put("observedElapsedMs",time).put("xMetres",x).put("zMetres",z).toString();
        String hash = TrackService.hex(MessageDigest.getInstance("SHA-256").digest(body.getBytes(StandardCharsets.UTF_8)));
        service.confirm(frame, time, x, z, hash, ok -> say(ok ?
            "Position confirmed. Evidence hash retained." : "Position correction rejected."));
    }

    private boolean pickerOpen() { return exporting != null || patrolFrame != null; }

    private void pickReport(String frame) {
        if (pickerOpen()) return;
        patrolFrame = frame;
        try {
            host.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*")
                .putExtra(Intent.EXTRA_LOCAL_ONLY, true).addCategory(Intent.CATEGORY_OPENABLE), PATROL);
        } catch (RuntimeException e) { patrolFrame = null; throw e; }
    }

    private void applyReport(Uri uri, String frame) {
        TrackService service = TrackService.current;
        if (service == null || !frame.equals(service.id)) {
            say("The active recording changed."); return;
        }
        files.execute(() -> {
            try (InputStream in = host.getContentResolver().openInputStream(uri);
                 ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                if (in == null) throw new IOException();
                byte[] buf = new byte[2048];
                int n;
                while ((n = in.read(buf)) != -1) {
                    if (out.size() + n > 32768) throw new IOException("Report exceeds 32 KiB");
                    out.write(buf, 0, n);
                }
                PatrolReport report = PatrolReport.parse(out.toByteArray(), frame);
                host.runOnUiThread(() -> {
                    if (!alive()) return;
                    if (service != TrackService.current || !frame.equals(service.id)) {
                        say("The active recording changed."); return;
                    }
                    service.applyReport(frame, report, ok -> say(ok ?
                        "Patrol report applied. Correction and evidence hash retained." :
                        "Report falls outside the retained path or was already applied."));
                });
            } catch (IllegalArgumentException e) {
                host.runOnUiThread(() -> say("Invalid Patrol report. " + e.getMessage()));
            } catch (Exception e) {
                host.runOnUiThread(() -> say("Select a readable local Patrol report of up to 32 KiB."));
            }
        });
    }

    private static final class Session {
        final String id;
        final long through;
        final int pages;
        Session(String[] row) {
            id = row[0];
            through = Long.parseLong(row[3]);
            pages = Math.toIntExact(Math.max(1L, (Long.parseLong(row[2]) - 2) / TrackStore.PAGE_STRIDE + 1));
        }
    }

    private void loadSessions() {
        if (loading) return;
        loading = true;
        sessions = Collections.emptyMap();
        choices = new JSONArray();
        host.refreshEngine();
        files.execute(() -> {
            try {
                Map<String, Session> indexed = new LinkedHashMap<>();
                JSONArray labels = new JSONArray();
                DateFormat format = DateFormat.getDateTimeInstance();
                for (String[] row : TrackStore.sessions(host)) {
                    Session session = new Session(row);
                    indexed.put(session.id, session);
                    labels.put(new JSONObject().put("id", session.id).put("pages", session.pages)
                        .put("label", format.format(new Date(Long.parseLong(row[1])))));
                }
                host.runOnUiThread(() -> {
                    if (!alive()) return;
                    sessions = indexed;
                    choices = labels;
                    loading = false;
                    say(indexed.isEmpty() ? "No recording contains movement yet." : "");
                });
            } catch (Exception e) {
                host.runOnUiThread(() -> { loading = false; say("Unable to read recordings."); });
            }
        });
    }

    private void pickDestination(JSONObject args) {
        if (pickerOpen()) return;
        Session session = sessions.get(args.optString("id"));
        double index = args.optDouble("page", Double.NaN);
        if (session == null || index != (int) index || index < 0 || index >= session.pages) {
            say("Select an available recording and part."); return;
        }
        exporting = session.id;
        exportThrough = session.through;
        exportPage = (int) index;
        String name = session.pages == 1 ? "MAX-traversal.json"
            : "MAX-traversal-" + (exportPage + 1) + "-of-" + session.pages + ".json";
        try {
            host.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/json").putExtra(Intent.EXTRA_LOCAL_ONLY,true)
                .putExtra(Intent.EXTRA_TITLE,name), EXPORT);
        } catch (RuntimeException e) { exporting = null; throw e; }
    }

    void result(int request, int code, Intent data) {
        if (!alive()) return;
        String frame;
        if (request == PATROL) { frame = patrolFrame; patrolFrame = null; }
        else if (request == EXPORT) { frame = exporting; exporting = null; }
        else return;
        if (frame == null || code != Activity.RESULT_OK || data == null) return;
        Uri uri = data.getData();
        if (uri == null || !"content".equals(uri.getScheme()) ||
                (host.getPackageName() + ".atlas.capture").equals(uri.getAuthority())) {
            say("Choose a local document from the Android file picker."); return;
        }
        if (request == PATROL) { applyReport(uri, frame); return; }
        int page = exportPage;
        long through = exportThrough;
        files.execute(() -> {
            File copy = null;
            try {
                copy = File.createTempFile("movement-", ".partial", host.getCacheDir());
                try (Writer writer = new BufferedWriter(new OutputStreamWriter(
                        new FileOutputStream(copy), StandardCharsets.UTF_8))) {
                    TrackStore.export(host, frame, page, through, writer);
                }
                try (OutputStream stream = host.getContentResolver().openOutputStream(uri, "wt");
                     InputStream src = new FileInputStream(copy)) {
                    if (stream == null) throw new IOException();
                    byte[] buffer = new byte[32768];
                    int n;
                    while ((n = src.read(buffer)) != -1) stream.write(buffer, 0, n);
                }
                host.runOnUiThread(() -> say("Movement exported. Open Android walking and running in MAX for replay."));
            } catch (Exception e) {
                host.runOnUiThread(() -> say("Movement export failed. The original recording remains available."));
            } finally {
                if (copy != null) copy.delete();
            }
        });
    }

    // A full application-data clear would also destroy unrelated MAX game saves.
    private void erase() {
        if (asking || TrackService.busy()) { say("Stop recording before erasing local data."); return; }
        if (pickerOpen() || loading || !host.resetAtlas()) {
            say("Finish the open file or map operation first."); return;
        }
        wiping = true;
        sessions = Collections.emptyMap();
        choices = new JSONArray();
        cell = null;
        quality = "";
        pending = null;
        host.setIntent(new Intent(host, MainActivity.class));
        files.execute(() -> {
            String message;
            try {
                SQLiteDatabase store = TrackStore.open(host);
                store.beginTransaction();
                try {
                    for (String table : new String[]{"points","quality","handoffs","sessions"})
                        store.delete(table, null, null);
                    store.delete("config", "k=?", new String[]{"places"});
                    store.setTransactionSuccessful();
                } finally { store.endTransaction(); }
                synchronized (AtlasPatches.class) {
                    removePrivateFiles(AtlasPatches.base(host));
                    removePrivateFiles(AtlasCaptureProvider.directory(host));
                }
                File[] partials = host.getCacheDir().listFiles((dir, name) ->
                    name.startsWith("movement-") && name.endsWith(".partial"));
                if (partials != null) for (File f : partials) Files.deleteIfExists(f.toPath());
                KeyStore keys = KeyStore.getInstance("AndroidKeyStore");
                keys.load(null);
                if (keys.containsAlias("max-local-place-fingerprint-v1"))
                    keys.deleteEntry("max-local-place-fingerprint-v1");
                message = "Recordings, learned places and captured maps erased.";
            } catch (Exception e) {
                message = "Unable to erase all local recording data. Retry the erase operation.";
            }
            String outcome = message;
            host.runOnUiThread(() -> { wiping = false; say(outcome); });
        });
    }

    private static void removePrivateFiles(File directory) throws IOException {
        if (!directory.exists()) return;
        // Walk only the atlas and camera staging roots. Never follow symbolic links.
        Files.walkFileTree(directory.toPath(), new SimpleFileVisitor<Path>() {
            @Override public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) throws IOException {
                Files.delete(file);
                return FileVisitResult.CONTINUE;
            }
            @Override public FileVisitResult postVisitDirectory(Path dir, IOException error) throws IOException {
                if (error != null) throw error;
                Files.delete(dir);
                return FileVisitResult.CONTINUE;
            }
        });
    }
}
