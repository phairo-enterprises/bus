package com.backupstrats.telemetry;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Handler;
import android.os.Looper;
import android.webkit.*;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import org.json.JSONException;
import org.json.JSONObject;

/** Additive, offline compatibility for installs that predate the hosted game. */
final class LegacyStorage {
    private static final String PREVIOUS = "https://appassets.androidplatform.net";
    // Renderer readback confirms an in-memory write only. Defer the durable
    // receipt until a new app process sees all destination slots occupied.
    private static boolean wroteThisProcess;
    private final Activity activity;
    private final String destination;
    private final Runnable launch;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final File receipt;
    private WebView active;
    private boolean closed;

    LegacyStorage(Activity activity, String destination, Runnable launch) {
        this.activity = activity;
        this.destination = destination;
        this.launch = launch;
        receipt = new File(activity.getNoBackupFilesDir(), "hosted-storage-v1");
    }

    void start() {
        if (wroteThisProcess || receipt.exists()) {
            finish(false);
            return;
        }
        if (freshInstall()) {
            finish(true);
            return;
        }
        // An unavailable WebView store must never strand the title. Interrupted
        // work retries next launch, with no overwrites or source deletions.
        main.postDelayed(() -> finish(false), 6000);
        read(PREVIOUS, ".collect()", rows -> {
            if (rows == null || !rows.startsWith("[") || !rows.endsWith("]")) {
                finish(false);
            } else if ("[]".equals(rows)) {
                finish(true);
            } else {
                // No imported string is ever treated as code or HTML.
                String command = ".restore(JSON.parse(" + JSONObject.quote(rows) + "))";
                read(destination, command, result -> {
                    try {
                        if (result == null) { finish(false); return; }
                        JSONObject report = new JSONObject(result);
                        if (report.getInt("copied") > 0) wroteThisProcess = true;
                        finish(report.getInt("failed") == 0);
                    } catch (JSONException ignored) {
                        finish(false);
                    }
                });
            }
        });
    }

    @SuppressWarnings("deprecation")
    private boolean freshInstall() {
        try {
            PackageInfo info = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
            return info.firstInstallTime > 0 && info.firstInstallTime == info.lastUpdateTime;
        } catch (PackageManager.NameNotFoundException ignored) {
            return false;
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void read(String origin, String expression, ValueCallback<String> callback) {
        if (closed) return;
        WebView view = new WebView(activity);
        active = view;
        WebSettings settings = view.getSettings();
        settings.setBlockNetworkLoads(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        view.setWebViewClient(new WebViewClient() {
            private boolean once;
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageFinished(WebView v, String url) {
                if (closed || v != active || once) return;
                once = true;
                String guard = "self===top && self.origin===" + JSONObject.quote(origin)
                    + " && document.baseURI===" + JSONObject.quote(origin + "/");
                String transfer = BuildConfig.ORIGIN_TRANSFER.concat(expression);
                v.evaluateJavascript("(" + guard + ")?(" + transfer + "):null", value -> {
                    if (closed || v != active) return;
                    active = null;
                    v.destroy();
                    callback.onReceiveValue(value);
                });
            }
        });
        // Empty, detached document with an HTTPS storage origin. No remote
        // navigation, main frame bridge, service-worker page or HTML loader.
        view.loadDataWithBaseURL(origin + "/", "", "text/html", "UTF-8", origin + "/");
    }

    private void finish(boolean success) {
        if (closed) return;
        cancel();
        if (success && !wroteThisProcess && !receipt.exists()) {
            try { receipt.createNewFile(); } catch (IOException ignored) {}
        }
        if (!activity.isFinishing() && !activity.isDestroyed()) launch.run();
    }

    void cancel() {
        closed = true;
        main.removeCallbacksAndMessages(null);
        if (active != null) {
            active.destroy();
            active = null;
        }
    }
}
