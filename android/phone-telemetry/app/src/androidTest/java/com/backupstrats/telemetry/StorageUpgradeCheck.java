package com.backupstrats.telemetry;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Instrumentation;
import android.os.Bundle;
import android.webkit.*;
import java.io.ByteArrayInputStream;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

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
            if (!"seed".equals(mode) && !"verify".equals(mode)) throw new AssertionError("Missing mode");
            boolean seed = "seed".equals(mode);
            check(PREVIOUS, seed ? """
                if (localStorage.length) return false;
                localStorage.setItem(race, '1');
                localStorage.setItem(edition, '4.0');
                localStorage.setItem(identity, 'fixture');
                return true;
                """ : """
                return localStorage.getItem(race) === '1' && localStorage.getItem(edition) === '4.0' &&
                    localStorage.getItem(identity) === 'fixture';
                """);
            check(CURRENT, seed ? """
                if (localStorage.length) return false;
                localStorage.setItem(edition, '5.0');
                return true;
                """ : """
                return localStorage.getItem(race) === '1' && localStorage.getItem(edition) === '5.0' &&
                    localStorage.getItem(identity) === null;
                """);
            result.putString("storage_check", mode + "_passed");
            finish(Activity.RESULT_OK, result);
        } catch (Throwable problem) {
            result.putString("storage_check", mode + "_failed_" + problem.getClass().getSimpleName());
            finish(Activity.RESULT_CANCELED, result);
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void check(String origin, String action) throws InterruptedException {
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
                    String code = "self.origin === '" + origin + "' && (() => {" + """
                        const race='max.plate.race-best.v1/upgrade-test/123';
                        const edition='max.world.graphics-edition.v1';
                        const identity='max.spacetime.identity.v1:upgrade-test';
                        """ + action + "})()";
                    v.evaluateJavascript(code, value -> {
                        valid.set("true".equals(value));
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
