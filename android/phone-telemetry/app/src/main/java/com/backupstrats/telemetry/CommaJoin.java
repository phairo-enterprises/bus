package com.backupstrats.telemetry;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Only the existing Join Wi-Fi QR produced by World Trails direct_link.py. */
final class CommaJoin {
    private static final Pattern FORMAT=Pattern.compile(
        "WIFI:T:WPA;S:(WorldsFastest-[a-f0-9]{6});P:([a-f0-9]{32});;");
    final String ssid;
    final String passphrase;

    private CommaJoin(Matcher match){
        ssid=match.group(1);
        passphrase=match.group(2);
    }
    static CommaJoin parse(String raw){
        if(raw==null || raw.length()>80)return null;
        Matcher match=FORMAT.matcher(raw);
        return match.matches()?new CommaJoin(match):null;
    }
    static boolean matches(String ssid,String observed){
        return ssid.equals(observed) || ("\""+ssid+"\"").equals(observed);
    }
}
