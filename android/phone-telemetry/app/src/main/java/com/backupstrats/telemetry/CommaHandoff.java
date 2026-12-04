package com.backupstrats.telemetry;

import android.content.Intent;
import android.net.Uri;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Local pointer into one drive segment. The activity separately confirms consent. */
public final class CommaHandoff {
    private static final Pattern LINK = Pattern.compile(
        "backupstrats-telemetry://handoff/([a-f0-9]{32})/(0|[1-9][0-9]{0,9})/(0|[1-9][0-9]{0,15})");
    public final String trip;
    public final long segment;
    public final long sampleMs;

    private CommaHandoff(String trip, long segment, long sampleMs) {
        this.trip = trip;
        this.segment = segment;
        this.sampleMs = sampleMs;
    }

    public static CommaHandoff from(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return null;
        Uri uri = intent.getData();
        if (uri == null) return null;
        String input = uri.toString();
        if (input.length() > 100) return null;
        Matcher parts = LINK.matcher(input);
        if (!parts.matches()) return null;
        long segment = Long.parseLong(parts.group(2));
        long millis = Long.parseLong(parts.group(3));
        if (segment > 0xffffffffL || millis > 9007199254740991L) return null;
        return new CommaHandoff(parts.group(1), segment, millis);
    }
}
