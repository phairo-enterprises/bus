package com.backupstrats.telemetry;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Instrumentation;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.*;
import java.io.ByteArrayInputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/** Runs only in the Android test companion on a disposable CI emulator. */
public final class StorageUpgradeCheck extends Instrumentation {
    private static final String PREVIOUS = "https://appassets.androidplatform.net";
    private static final String CURRENT = "https://backupstrats.com";
    private String mode;
    private WebView view;
    // Stages are fixed test-only labels; never report WebView or profile data.
    private String carTitleStage = "preflight";

    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        mode = args.getString("mode");
        start();
    }

    @Override public void onStart() {
        Bundle result = new Bundle();
        try {
            if ("car-title".equals(mode)) { carTitle(result);finish(Activity.RESULT_OK,result);return; }
            if ("network".equals(mode)) {
                boolean ready = ready(result);
                result.putString("network_check", ready ? "passed" : "failed");
                finish(ready ? Activity.RESULT_OK : Activity.RESULT_CANCELED, result);
                return;
            }
            if (!"seed".equals(mode) && !"verify".equals(mode) && !"before".equals(mode) && !"pending".equals(mode))
                throw new AssertionError("Missing mode");
            boolean seed = "seed".equals(mode);
            boolean complete = new java.io.File(getTargetContext().getNoBackupFilesDir(), "hosted-storage-v1").exists();
            result.putBoolean("migration_confirmed", complete);
            if (complete != "verify".equals(mode)) throw new AssertionError("Unexpected migration receipt");
            if ("before".equals(mode)) {
                android.content.Context context = getTargetContext();
                android.content.pm.PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
                boolean updated = info.lastUpdateTime > info.firstInstallTime;
                result.putBoolean("reinstalled", updated);
                if (!updated) throw new AssertionError("Missing reinstall");
            }
            check(result, PREVIOUS, seed ? """
                if (localStorage.length) return false;
                localStorage.setItem(race, '1');
                localStorage.setItem(edition, '4.0');
                localStorage.setItem(identity, 'fixture');
                """ : "");
            check(result, CURRENT, seed ? """
                if (localStorage.length) return false;
                localStorage.setItem(edition, '5.0');
                """ : "");
            // Chromium normally batches localStorage commits for five seconds.
            // Keep the disposable writer alive before instrumentation exits.
            // The separate pre-launch process must prove durable reads.
            if (seed) Thread.sleep(7000);
            result.putString("storage_check", mode + "_passed");
            finish(Activity.RESULT_OK, result);
        } catch (Throwable problem) {
            result.putString("storage_check", mode + "_failed_" + problem.getClass().getSimpleName());
            if ("car-title".equals(mode)) {
                result.putString("car_title_stage", carTitleStage);
            }
            finish(Activity.RESULT_CANCELED, result);
        }
    }

    /** CI-only real native channel fixture. Never packaged in the production APK. */
    private void carTitle(Bundle result) throws Exception {
        if ((getTargetContext().getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) == 0 ||
            !("ranchu".equals(android.os.Build.HARDWARE) || "goldfish".equals(android.os.Build.HARDWARE)))
            throw new AssertionError("Disposable debug emulator required");
        carTitleStage = "launch-native-activity";
        android.content.Intent intent=new android.content.Intent(getTargetContext(),MainActivity.class);
        intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
        final Activity activity=startActivitySync(intent);
        try {
            carTitleStage = "resolve-native-fields";
            java.lang.reflect.Field gameField=MainActivity.class.getDeclaredField("game");
            java.lang.reflect.Field channelField=MainActivity.class.getDeclaredField("channel");
            java.lang.reflect.Field connectedField=MainActivity.class.getDeclaredField("connected");
            gameField.setAccessible(true);channelField.setAccessible(true);connectedField.setAccessible(true);
            final WebView game=(WebView)gameField.get(activity);
            carTitleStage = "wait-real-native-port";
            long until=SystemClock.elapsedRealtime()+45000;
            while(SystemClock.elapsedRealtime()<until && (!connectedField.getBoolean(activity) ||
                !evalBool(game,"Boolean(window.maxAndroid?.directCar)").equals("true")))Thread.sleep(100);
            if(!connectedField.getBoolean(activity)||!evalBool(game,"Boolean(window.maxAndroid?.directCar)").equals("true"))
                throw new AssertionError("Real native port missing");
            carTitleStage = "initial-car-key-absent";
            String absent="!document.querySelector('#live-car-entry [data-command=\"app.car.visit\"]')";
            if(!evalBool(game,absent).equals("true"))throw new AssertionError("Unexpected initial car key");
            carTitleStage = "native-port-present";
            WebMessagePort port=(WebMessagePort)channelField.get(activity);
            if(port==null)throw new AssertionError("Port not available");
            // Observe the exact native port and title render without intercepting or
            // altering delivery. The real reader may emit a permission/disconnect
            // notice while this isolated fixture runs; retain only state labels.
            String traceSetup="(()=>{const a=[];const rec=(kind,e)=>{const root=document.querySelector('#live-car-entry'),b=root?.querySelector('[data-command=\"app.car.visit\"]'),r=b?.getBoundingClientRect();a.push({kind,state:e?.detail?.state||'',at:Math.round(performance.now()),age:Number.isSafeInteger(e?.detail?.observedAtMs)?Date.now()-e.detail.observedAtMs:null,hidden:document.hidden,present:!!b,height:r?.height||0,hit:!!r&&!!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))});if(a.length>32)a.shift()};window.addEventListener('max-android-car',e=>rec('native',e));document.addEventListener('max-car-state',e=>rec('car-state',e));window.__maxCarFixtureTrace=()=>{rec('snapshot');return a};return true})()";
            if(!evalBool(game,traceSetup).equals("true"))throw new AssertionError("Car fixture trace unavailable");
            carTitleStage = "first-native-frame";
            String frame1=frame(1);
            // Native port, not a public-page CustomEvent: positive render proof.
            runOnMainSync(()->port.postMessage(new WebMessage(frame1)));
            String present="(()=>{const root=document.querySelector('#live-car-entry');const b=root?.querySelector('[data-command=\"app.car.visit\"]');if(!b)return false;const r=b.getBoundingClientRect();return r.height>=44&&b.textContent.includes('View Car')&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})()";
            long pollStarted=SystemClock.elapsedRealtime(),visibleUntil=pollStarted+1300;
            boolean seen=false;int probes=0;
            while(SystemClock.elapsedRealtime()<visibleUntil&&!seen){probes++;seen=evalBool(game,present).equals("true");if(!seen)Thread.sleep(45);}
            result.putInt("car_title_first_probes",probes);
            result.putLong("car_title_first_poll_ms",SystemClock.elapsedRealtime()-pollStarted);
            result.putBoolean("car_title_first_frame_visible", seen);
            // Retain diagnostics on an early failure without delaying the
            // successful fixture or altering the original native frame.
            if(!seen){
                result.putString("car_title_event_trace", evalBool(game,"window.__maxCarFixtureTrace()"));
                throw new AssertionError("Native frame did not render the actual View Car touch key");
            }
            carTitleStage = "expiry-car-key-absent";
            Thread.sleep(1650);
            if(!evalBool(game,absent).equals("true")){
                result.putString("car_title_event_trace", evalBool(game,"window.__maxCarFixtureTrace()"));
                throw new AssertionError("Stale vehicle key remained");
            }
            carTitleStage = "second-native-frame";
            String frame2=frame(2);
            runOnMainSync(()->port.postMessage(new WebMessage(frame2)));
            pollStarted=SystemClock.elapsedRealtime();visibleUntil=pollStarted+1300;seen=false;probes=0;
            while(SystemClock.elapsedRealtime()<visibleUntil&&!seen){probes++;seen=evalBool(game,present).equals("true");if(!seen)Thread.sleep(45);}
            result.putInt("car_title_second_probes",probes);
            result.putLong("car_title_second_poll_ms",SystemClock.elapsedRealtime()-pollStarted);
            result.putBoolean("car_title_second_frame_visible", seen);
            result.putString("car_title_event_trace", evalBool(game,"window.__maxCarFixtureTrace()"));
            if(!seen)throw new AssertionError("Fresh second native frame did not reopen key");
            carTitleStage = "disconnect-car-key-absent";
            runOnMainSync(()->port.postMessage(new WebMessage("{\"car\":{\"state\":\"disconnected\"}}")));
            Thread.sleep(100);
            if(!evalBool(game,absent).equals("true"))throw new AssertionError("Disconnected vehicle key remained");
            carTitleStage = "complete";
            result.putString("car_title_fixture","passed");
        }finally{runOnMainSync(activity::finish);}
    }
    private String evalBool(WebView game,String js) throws Exception {
        java.util.concurrent.atomic.AtomicReference<String> value=new java.util.concurrent.atomic.AtomicReference<>();
        CountDownLatch done=new CountDownLatch(1);
        runOnMainSync(()->game.evaluateJavascript(js,v->{value.set(v);done.countDown();}));
        if(!done.await(5,TimeUnit.SECONDS))throw new AssertionError("WebView fixture timed out");
        return value.get();
    }
    private static String frame(int index) throws Exception {
        org.json.JSONObject sample=new org.json.JSONObject().put("tMs",100*index).put("xMm",index*30).put("yMm",index*8).put("zMm",0).put("yawMrad",index*27);
        org.json.JSONArray samples=new org.json.JSONArray().put(sample);
        org.json.JSONObject chunk=new org.json.JSONObject().put("schema","wf.comma.trail.v1").put("trip","0a".repeat(16)).put("segment",0).put("start",index).put("samples",samples);
        org.json.JSONObject frame=new org.json.JSONObject().put("schema","wf.comma.live.v1").put("state","live").put("next",index+1).put("ageMs",0).put("chunk",chunk);
        org.json.JSONObject car=new org.json.JSONObject().put("state","frame").put("observedAtMs",System.currentTimeMillis()).put("frame",frame);
        return new org.json.JSONObject().put("car",car).toString();
    }

    // Emulator boot can finish before the default route or DNS. Verify TLS
    // from the app's network without sending HTTP requests, cookies or data.
    private boolean ready(Bundle report) throws InterruptedException {
        ConnectivityManager cm = getTargetContext().getSystemService(ConnectivityManager.class);
        final String site = "backupstrats.com";
        final long until = SystemClock.elapsedRealtime() + 35000;
        for (int attempt = 1; SystemClock.elapsedRealtime() < until; attempt++) {
            report.putInt("network_attempt", attempt);
            report.putString("network_stage", "route");
            Network route = cm.getActiveNetwork();
            NetworkCapabilities caps = route == null ? null : cm.getNetworkCapabilities(route);
            report.putString("network_transport", caps == null ? "none" :
                caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ? "wifi" :
                caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) ? "cellular" : "other");
            report.putBoolean("network_validated", caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED));
            if (caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) {
                try {
                    report.putString("network_stage", "dns");
                    for (InetAddress ip : route.getAllByName(site)) {
                        if (SystemClock.elapsedRealtime() >= until) break;
                        report.putString("network_stage", "connect");
                        try (Socket tcp = route.getSocketFactory().createSocket()) {
                            tcp.connect(new InetSocketAddress(ip, 443), 3000);
                            report.putString("network_stage", "tls");
                            SSLSocketFactory sockets = (SSLSocketFactory) SSLSocketFactory.getDefault();
                            try (SSLSocket tls = (SSLSocket) sockets.createSocket(tcp, site, 443, true)) {
                                SSLParameters params = tls.getSSLParameters();
                                params.setEndpointIdentificationAlgorithm("HTTPS");
                                tls.setSSLParameters(params);
                                tls.setSoTimeout(4000);
                                tls.startHandshake();
                            }
                            report.putString("network_stage", "ready");
                            return true;
                        } catch (java.io.IOException problem) {
                            report.putString("network_last_issue", problem.getClass().getSimpleName());
                        }
                    }
                } catch (java.io.IOException problem) {
                    report.putString("network_last_issue", problem.getClass().getSimpleName());
                }
            }
            Thread.sleep(750);
        }
        return false;
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void check(Bundle result, String origin, String action) throws InterruptedException {
        CountDownLatch done = new CountDownLatch(1);
        AtomicBoolean valid = new AtomicBoolean();
        runOnMainSync(() -> {
            view = new WebView(getTargetContext());
            WebSettings settings = view.getSettings();
            settings.setBlockNetworkLoads(true);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);
            settings.setDomStorageEnabled(true);
            settings.setJavaScriptEnabled(true);
            view.setWebViewClient(new WebViewClient() {
                @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                    return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
                }
                @Override public void onPageFinished(WebView v, String url) {
                    if (v != view) return;
                    String code = "self.origin === '" + origin + "' && (() => {const old=" +
                        PREVIOUS.equals(origin) + ",verified=" + ("pending".equals(mode) || "verify".equals(mode)) + ";" + """
                        const race='max.plate.race-best.v1/upgrade-test/123';
                        const edition='max.world.graphics-edition.v1';
                        const identity='max.spacetime.identity.v1:upgrade-test';
                        """ + action + """
                        return [document.baseURI === self.origin+'/',
                            localStorage.getItem(race) === (old || verified ? '1' : null),
                            localStorage.getItem(edition) === (old ? '4.0' : '5.0'),
                            localStorage.getItem(identity) === (old ? 'fixture' : null)];
                    })()
                    """;
                    v.evaluateJavascript(code, value -> {
                        result.putString(PREVIOUS.equals(origin) ? "source_checks" : "destination_checks", value);
                        valid.set("[true,true,true,true]".equals(value));
                        done.countDown();
                    });
                }
            });
            view.loadDataWithBaseURL(origin + "/", "", "text/html", "UTF-8", origin + "/");
        });
        boolean complete = done.await(15, TimeUnit.SECONDS);
        runOnMainSync(() -> {
            WebView previous = view;
            view = null;
            previous.destroy();
        });
        if (!complete || !valid.get()) throw new AssertionError("Unexpected offline storage result");
    }
}
