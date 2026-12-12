package com.backupstrats.telemetry;

import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Handler;
import java.util.function.BooleanSupplier;

/** One failed initial GET can resume on a restored default route. */
final class EntryReconnect extends ConnectivityManager.NetworkCallback {
    private final ConnectivityManager connectivity;
    private final Handler main;
    private final BooleanSupplier visible;
    private final Runnable retry;
    private Network initial, current;
    private boolean registered, validated, allowed, closed;

    EntryReconnect(ConnectivityManager connectivity, Handler main, BooleanSupplier visible, Runnable retry) {
        this.connectivity = connectivity;
        this.main = main;
        this.visible = visible;
        this.retry = retry;
        initial = validatedDefault();
    }

    private static boolean usable(NetworkCapabilities caps) {
        return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }

    private Network validatedDefault() {
        if (connectivity == null) return null;
        try {
            Network active = connectivity.getActiveNetwork();
            return active != null && usable(connectivity.getNetworkCapabilities(active)) ? active : null;
        } catch (SecurityException ignored) { return null; }
    }

    void awaitRoute() {
        if (closed || registered || connectivity == null) return;
        // An immediate callback for an unchanged, already working route is
        // not a recovery. A lost or replaced route can become eligible again.
        if (initial != null && !initial.equals(validatedDefault())) initial = null;
        try {
            connectivity.registerDefaultNetworkCallback(this, main);
            registered = true;
        } catch (RuntimeException unavailable) { close(); }
    }

    @Override public void onAvailable(Network network) {
        if (!registered) return;
        if (!network.equals(initial)) initial = null;
        current = network;
        validated = allowed = false;
    }

    @Override public void onCapabilitiesChanged(Network network, NetworkCapabilities caps) {
        if (!registered || !network.equals(current)) return;
        validated = usable(caps);
        if (!validated) initial = null;
        resume();
    }

    @Override public void onBlockedStatusChanged(Network network, boolean blocked) {
        if (!registered || !network.equals(current)) return;
        allowed = !blocked;
        if (blocked) initial = null;
        resume();
    }

    @Override public void onLost(Network network) {
        if (!registered || !network.equals(current)) return;
        current = initial = null;
        validated = allowed = false;
    }

    void resume() {
        if (!registered || !visible.getAsBoolean() || !validated || !allowed ||
            current == null || current.equals(initial)) return;
        close();
        retry.run();
    }

    void close() {
        closed = true;
        if (registered) {
            registered = false;
            try { connectivity.unregisterNetworkCallback(this); }
            catch (IllegalArgumentException | SecurityException ignored) {}
        }
        current = initial = null;
    }
}
