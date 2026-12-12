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

    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        mode = args.getString("mode");
        start();
    }

    @Override public void onStart() {
        Bundle result = new Bundle();
        try {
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
            finish(Activity.RESULT_CANCELED, result);
        }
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
