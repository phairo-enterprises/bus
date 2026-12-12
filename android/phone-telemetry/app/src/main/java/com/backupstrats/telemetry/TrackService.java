package com.backupstrats.telemetry;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.hardware.*;
import android.location.*;
import android.net.wifi.*;
import android.os.*;
import android.security.keystore.*;
import java.security.KeyStore;
import javax.crypto.KeyGenerator;
import javax.crypto.Mac;
import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.function.Consumer;

public final class TrackService extends Service implements SensorEventListener, LocationListener {
    static final String START = "record", STOP = "stop";
    static volatile TrackService current;
    // Read and updated on the main thread. An old queue can still finish a
    // write after current becomes null, including during an immediate restart.
    private static int draining;
    static boolean starting;
    static boolean busy() { return starting || current != null || draining != 0; }
    volatile String id, status = "Starting";
    volatile Map<String,Object> display = Collections.emptyMap();
    volatile List<Map<String,Object>> trail = Collections.emptyList();
    private final MotionTrack track = new MotionTrack();
    private HandlerThread thread;
    private Handler queue;
    private SensorManager sensors;
    private LocationManager locations;
    private WifiManager wifi;
    private final ArrayList<String> signals = new ArrayList<>();
    private boolean wifiOn, wifiRegistered;
    private long started, offset, revision = -1, lastScanUs = -1, lastImpulseNs;
    private int counter = -1;
    private final NavigableMap<Long,Map<String,Object>> persisted = new TreeMap<>();
    private static final String[] STORED_FIELDS = {"xMetres","zMetres","accuracyMetres","speedMps","mode","source","reasonHash","steps","segmentStart"};
    private boolean armed;
    private Mac wifiKey;
    private String lastPlaces = "";
    private volatile boolean closing;
    private final Handler main = new Handler(Looper.getMainLooper());

    @Override public void onCreate() {
        super.onCreate();
        thread = new HandlerThread("Phone observations");
        thread.start();
        queue = new Handler(thread.getLooper());
        sensors = getSystemService(SensorManager.class);
        locations = getSystemService(LocationManager.class);
        wifi = getApplicationContext().getSystemService(WifiManager.class);
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || !START.equals(intent.getAction())) { stopSelf(); return START_NOT_STICKY; }
        starting = false;
        if (current == this) return START_NOT_STICKY;
        boolean fine = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean locationReady = fine && locations != null && locations.isLocationEnabled();
        boolean gps = intent.getBooleanExtra("gps",false) && locationReady;
        wifiOn = intent.getBooleanExtra("wifi",false) && locationReady;
        if (!locationReady && (intent.getBooleanExtra("gps",false) || intent.getBooleanExtra("wifi",false)))
            signals.add("Location disabled · using steps");
        int types = Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH : 0;
        if (gps || wifiOn) types |= ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION;
        try { startForeground(51, notification(), types); }
        catch (SecurityException ex) {
            if ((types & ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION) == 0) { stopSelf(); return START_NOT_STICKY; }
            try { startForeground(51,notification(),types & ~ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION); }
            catch (SecurityException denied) { stopSelf(); return START_NOT_STICKY; }
            gps = false; wifiOn = false;
            signals.add("Location unavailable · using steps");
        }
        current = this;
        started = SystemClock.elapsedRealtime();
        offset = System.currentTimeMillis() - started;
        final boolean gpsOn = gps;
        queue.post(() -> {
            if (closing) return;
            try {
                id = TrackStore.start(this,offset+started,started);
                track.mark(started);
                publish(started);
                registerMotion();
                if (gpsOn) registerGps();
                if (wifiOn) registerWifi();
                status = String.join(" · ", signals);
            } catch (RuntimeException ex) { storageError(ex); }
        });
        return START_NOT_STICKY;
    }

    private Notification notification() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        String channel = "walking";
        nm.createNotificationChannel(new NotificationChannel(channel,"Active recording",NotificationManager.IMPORTANCE_LOW));
        PendingIntent view = PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class),PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop = PendingIntent.getService(this,1,new Intent(this,TrackService.class).setAction(STOP),PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this,channel).setSmallIcon(android.R.drawable.ic_menu_compass)
            .setContentTitle("MAX Traversal is recording").setContentText("Movement is stored on this phone")
            .setOngoing(true).setContentIntent(view).addAction(new Notification.Action.Builder(null,"Stop",stop).build()).build();
    }

    private void registerMotion() {
        for (int type : new int[]{Sensor.TYPE_STEP_DETECTOR,Sensor.TYPE_STEP_COUNTER,Sensor.TYPE_ACCELEROMETER}) {
            for (boolean wake : new boolean[]{true,false}) {
                Sensor sensor = sensors.getDefaultSensor(type,wake);
                if (sensor == null) continue;
                if (sensors.registerListener(this,sensor,type == Sensor.TYPE_ACCELEROMETER ? SensorManager.SENSOR_DELAY_GAME : SensorManager.SENSOR_DELAY_NORMAL,0,queue)) {
                    String label = type == Sensor.TYPE_STEP_DETECTOR ? "Step detector" : type == Sensor.TYPE_STEP_COUNTER ? "Step counter" : "Accelerometer step estimate";
                    signals.add(label + (sensor.isWakeUpSensor() ? "" : " (screen-off delivery varies)"));
                    return;
                }
            }
        }
        signals.add("Step sensor unavailable");
    }

    private void registerGps() {
        try {
            if (locations == null || !locations.getAllProviders().contains(LocationManager.GPS_PROVIDER)) {
                signals.add("GPS unavailable"); return;
            }
            locations.requestLocationUpdates(LocationManager.GPS_PROVIDER,1000L,0f,this,queue.getLooper());
            signals.add(locations.isProviderEnabled(LocationManager.GPS_PROVIDER) ? "GPS" : "GPS waiting for device location");
        } catch (SecurityException | IllegalArgumentException ex) { signals.add("GPS unavailable"); }
    }

    private void registerWifi() {
        if (wifi == null) { signals.add("Wi-Fi unavailable"); return; }
        try {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            String alias = "max-local-place-fingerprint-v1";
            if (!ks.containsAlias(alias)) {
                KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_HMAC_SHA256,"AndroidKeyStore");
                generator.init(new KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_SIGN).build());
                generator.generateKey();
            }
            wifiKey = Mac.getInstance("HmacSHA256");
            wifiKey.init((SecretKey)ks.getKey(alias,null));
            track.loadPlaces(TrackStore.places(this));
            IntentFilter filter = new IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION);
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(scans,filter,null,queue,Context.RECEIVER_EXPORTED);
            else registerReceiver(scans,filter,null,queue);
            wifiRegistered = true;
            signals.add("Passive Wi-Fi landmarks");
            readWifi();
        } catch (Exception ex) { signals.add("Wi-Fi landmarks unavailable"); }
    }

    private final BroadcastReceiver scans = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            if (!closing && i.getBooleanExtra(WifiManager.EXTRA_RESULTS_UPDATED,false)) readWifi();
        }
    };

    private void readWifi() {
        try {
            long now = SystemClock.elapsedRealtime(), newest = -1;
            List<ScanResult> results = new ArrayList<>(wifi.getScanResults());
            results.sort((a,b) -> Integer.compare(b.level,a.level));
            Set<String> tokens = new LinkedHashSet<>();
            for (ScanResult r : results) {
                long ageUs = now*1000-r.timestamp;
                if (ageUs < 0 || ageUs > 15_000_000L || r.BSSID == null || !r.BSSID.matches("(?i)([0-9a-f]{2}:){5}[0-9a-f]{2}")
                    || r.BSSID.equals("02:00:00:00:00:00") || r.BSSID.equals("00:00:00:00:00:00")) continue;
                newest = Math.max(newest,r.timestamp);
                tokens.add(hex(wifiKey.doFinal(r.BSSID.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.US_ASCII))));
                if (tokens.size() >= 12) break;
            }
            if (newest <= lastScanUs || newest / 1000 < started) return;
            lastScanUs = newest;
            // Use the actual scan time even when the completion broadcast arrives after step callbacks.
            long seen = newest/1000;
            if (track.wifi(seen,tokens.toArray(new String[0]))) publish(seen);
            persistPlaces();
        } catch (SecurityException ignored) { status = "Wi-Fi permission or device location unavailable · step recording continues"; }
    }

    static String hex(byte[] bytes) {
        char[] chars = new char[bytes.length*2], digits = "0123456789abcdef".toCharArray();
        for (int i=0;i<bytes.length;i++) { chars[2*i]=digits[(bytes[i]>>>4)&15]; chars[2*i+1]=digits[bytes[i]&15]; }
        return new String(chars);
    }

    private void persistPlaces() {
        if (!wifiOn) return;
        List<Map<String,Object>> places = track.savedPlaces();
        String representation = places.toString();
        if (!representation.equals(lastPlaces)) { TrackStore.storePlaces(this,places); lastPlaces = representation; }
    }

    @Override public void onSensorChanged(SensorEvent e) {
        if (closing || id == null || e.timestamp/1000000 < started) return;
        int n = 0;
        switch (e.sensor.getType()) {
            case Sensor.TYPE_STEP_DETECTOR: n = 1; break;
            case Sensor.TYPE_STEP_COUNTER:
                int total = (int)e.values[0];
                if (counter >= 0 && total >= counter) n = total-counter;
                counter = total;
                break;
            case Sensor.TYPE_ACCELEROMETER:
                double g = Math.sqrt(e.values[0]*e.values[0]+e.values[1]*e.values[1]+e.values[2]*e.values[2]);
                if (g < 10.0) armed = true;
                if (armed && g > 12.5 && e.timestamp-lastImpulseNs >= 240_000_000L) {
                    armed = false; lastImpulseNs = e.timestamp; n = 1;
                }
                break;
            default: return;
        }
        long t = e.timestamp/1000000;
        if (n > 0 && track.step(t,n)) publish(t);
    }
    @Override public void onAccuracyChanged(Sensor s,int accuracy) {}

    @Override public void onLocationChanged(Location l) {
        if (closing || !l.hasAccuracy()) return;
        long t = l.getElapsedRealtimeNanos()/1000000, age = SystemClock.elapsedRealtime()-t;
        if (t < started || age < 0 || age > 15000) return;
        double speed = l.hasSpeed() && (!l.hasSpeedAccuracy() || l.getSpeedAccuracyMetersPerSecond() <= 3) ? l.getSpeed() : Double.NaN;
        double course = l.hasBearing() && l.hasSpeed() && l.getSpeed() > 1 && (!l.hasBearingAccuracy() || l.getBearingAccuracyDegrees() <= 35) ? l.getBearing() : Double.NaN;
        if (track.gps(t,l.getLatitude(),l.getLongitude(),l.getAccuracy(),speed,course)) {
            publish(t);
            TrackStore.quality(this,id,t,l.getAccuracy());
            persistPlaces();
        }
    }
    @Override public void onProviderEnabled(String p) {}
    @Override public void onProviderDisabled(String p) { status = "GPS disabled · movement continues"; }
    @Override public void onStatusChanged(String p,int s,Bundle extras) {}

    private void publish(long t) {
        Map<String,Object> p = track.snapshot(SystemClock.elapsedRealtime());
        long generation = ((Number)p.get("revision")).longValue();
        boolean revise = revision >= 0 && generation != revision;
        List<Map<String,Object>> history = revise ? track.recentPath() : track.recentPath(1);
        if (history.isEmpty()) return;
        long newest = ((Number)history.get(history.size()-1).get("timeMs")).longValue();
        List<Long> removed = new ArrayList<>();
        List<Map<String,Object>> changed = new ArrayList<>();
        if (revise) {
            long first = ((Number)history.get(0).get("timeMs")).longValue();
            Set<Long> present = new HashSet<>();
            for (Map<String,Object> row : history) present.add(((Number)row.get("timeMs")).longValue());
            for (long k : persisted.subMap(first,true,newest,true).keySet()) if (!present.contains(k)) removed.add(k);
        }
        for (Map<String,Object> row : history) {
            long key = ((Number)row.get("timeMs")).longValue();
            Map<String,Object> old = persisted.get(key);
            if (old == null || changedFields(old,row)) changed.add(row);
        }
        try {
            TrackStore.save(this,id,offset,changed,removed);
        } catch (RuntimeException ex) { storageError(ex); return; }
        for (long key : removed) persisted.remove(key);
        for (Map<String,Object> row : changed) persisted.put(((Number)row.get("timeMs")).longValue(),row);
        persisted.headMap(newest-180000L,false).clear();
        while (persisted.size()>768) persisted.pollFirstEntry();
        revision = generation;
        display = p;
        if (t >= started) trailDirty = true;
    }

    private static boolean changedFields(Map<String,Object> old,Map<String,Object> row) {
        for (String field : STORED_FIELDS) if (!Objects.equals(old.get(field),row.get(field))) return true;
        return false;
    }

    private void storageError(RuntimeException error) {
        status = "Recording stopped: " + error.getClass().getSimpleName();
        main.post(this::stopSelf);
    }

    private boolean trailDirty = true;
    void refresh() {
        if (!closing) queue.post(() -> {
            if (id == null) return;
            display = track.snapshot(SystemClock.elapsedRealtime());
            if (trailDirty) { trail = track.recentPath(90); trailDirty = false; }
        });
    }

    void confirm(String frame,long t,double x,double z,String hash,Consumer<Boolean> result) {
        queue.post(() -> {
            boolean ok = !closing && Objects.equals(id,frame) && track.confirm(t,x,z,hash);
            if (ok) { publish(SystemClock.elapsedRealtime()); persistPlaces(); }
            main.post(() -> result.accept(ok));
        });
    }

    void applyReport(String frame, PatrolReport report, Consumer<Boolean> result) {
        queue.post(() -> {
            long now = SystemClock.elapsedRealtime();
            boolean ok = !closing && Objects.equals(id,frame) && report.observedElapsedMs >= started
                    && report.observedElapsedMs <= now && report.apply(track);
            if (ok) { publish(now); persistPlaces(); }
            main.post(() -> result.accept(ok));
        });
    }

    void heading(String frame,double degrees,Consumer<Boolean> result) {
        queue.post(() -> {
            long t = SystemClock.elapsedRealtime();
            boolean ok = !closing && Objects.equals(id,frame) && track.heading(t,degrees);
            if (ok) publish(t);
            main.post(() -> result.accept(ok));
        });
    }

    void handoff(String frame, CommaHandoff handoff, Consumer<Boolean> result) {
        queue.post(() -> {
            long t = SystemClock.elapsedRealtime();
            boolean ok = !closing && Objects.equals(id,frame) && track.mark(t);
            if (ok) {
                publish(t);
                TrackStore.handoff(this,id,handoff,t);
            }
            main.post(() -> result.accept(ok));
        });
    }

    @Override public void onDestroy() {
        closing = true;
        draining++;
        if (current == this) current = null;
        queue.post(() -> {
            sensors.unregisterListener(this);
            if (locations != null) {
                try { locations.removeUpdates(this); }
                catch (SecurityException ignored) { /* The location grant can be revoked mid-session. */ }
            }
            if (wifiRegistered) unregisterReceiver(scans);
            main.post(() -> draining--);
        });
        thread.quitSafely();
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent i) { return null; }
}
