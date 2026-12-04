package com.backupstrats.telemetry;

import android.util.JsonReader;
import android.util.JsonToken;
import java.io.StringReader;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Map;

/** Only normalized spatial evidence and the byte-exact SHA-256 receipt survive parsing. */
public final class PatrolReport {
    public final long observedElapsedMs;
    public final double xMetres, zMetres;
    public final String hash, accessibleSide;
    private final PatrolBarrier barrier;

    private PatrolReport(long t,double x,double z,String hash,PatrolBarrier barrier) {
        this.observedElapsedMs=t; this.xMetres=x; this.zMetres=z; this.hash=hash;
        this.barrier=barrier; accessibleSide=barrier==null?null:barrier.side;
    }
    public boolean isBarrier() { return barrier!=null; }

    public boolean apply(MotionTrack track) {
        if (barrier==null) return track.confirm(observedElapsedMs,xMetres,zMetres,hash);
        double[] candidate=barrier.correction(track.recentPath(),observedElapsedMs);
        return candidate!=null && track.constrain(observedElapsedMs,candidate[0],candidate[1],hash);
    }

    private static double coordinate(Map<String,String> values,String key) {
        String value=values.get(key);
        if(value==null) throw new IllegalArgumentException("Missing "+key);
        double n=Double.parseDouble(value);
        if(!Double.isFinite(n) || Math.abs(n)>40100000) throw new IllegalArgumentException("Invalid "+key);
        return n;
    }

    public static PatrolReport parse(byte[] bytes,String activeSessionId) {
        if(bytes==null || bytes.length==0 || bytes.length>32768 || activeSessionId==null)
            throw new IllegalArgumentException("Select a Patrol report of up to 32 KiB during recording");
        try {
            Map<String,String> values=new HashMap<>();
            String body=StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString();
            try(JsonReader json=new JsonReader(new StringReader(body))) {
                json.beginObject();
                while(json.hasNext()) {
                    String key=json.nextName();
                    if(values.containsKey(key)) throw new IllegalArgumentException("Repeated report field");
                    JsonToken type;
                    switch(key) {
                        case "schema": case "sessionId": case "note": case "accessibleSide": type=JsonToken.STRING; break;
                        case "observedElapsedMs": case "xMetres": case "zMetres":
                        case "westM": case "eastM": case "southM": case "northM": type=JsonToken.NUMBER; break;
                        default: throw new IllegalArgumentException("Unrecognized field in Patrol report");
                    }
                    if(json.peek()!=type) throw new IllegalArgumentException("Invalid report field type");
                    values.put(key,json.nextString());
                }
                json.endObject();
                if(json.peek()!=JsonToken.END_DOCUMENT) throw new IllegalArgumentException("Extra data after report");
            }
            if(!activeSessionId.equals(values.get("sessionId"))) throw new IllegalArgumentException("Report uses a different recording frame");
            long t=Long.parseLong(values.get("observedElapsedMs"));
            if(t<0) throw new IllegalArgumentException("Invalid observation time");
            String hash=TrackService.hex(MessageDigest.getInstance("SHA-256").digest(bytes));
            String schema=values.get("schema");
            values.remove("note"); values.remove("sessionId"); values.remove("schema"); values.remove("observedElapsedMs");
            if("wf.patrol.position.v1".equals(schema) && values.size()==2)
                return new PatrolReport(t,coordinate(values,"xMetres"),coordinate(values,"zMetres"),hash,null);
            if("wf.patrol.barrier.v1".equals(schema) && values.size()==5) {
                PatrolBarrier b=new PatrolBarrier(coordinate(values,"westM"),coordinate(values,"eastM"),
                    coordinate(values,"southM"),coordinate(values,"northM"),values.get("accessibleSide"));
                return new PatrolReport(t,Double.NaN,Double.NaN,hash,b);
            }
            throw new IllegalArgumentException("Unknown Patrol report format");
        } catch(IllegalArgumentException e) { throw e; }
        catch(Exception e) { throw new IllegalArgumentException("Unreadable Patrol report",e); }
    }
}
