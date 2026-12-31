package com.backupstrats.telemetry;

import android.os.Handler;
import android.os.SystemClock;
import org.json.*;
import java.io.IOException;
import java.util.concurrent.Executor;
import java.util.function.Consumer;

/** One in-flight read per Wi-Fi route. A closed route cannot post into a replacement session. */
final class CommaReader {
    private static final int AGE_MS=1500;
    private final CommaHttp device;
    private final Executor io;
    private final Handler main;
    private final Consumer<JSONObject> deliver;
    private final boolean details;
    private final Runnable next=this::poll;
    private boolean discovered;
    private volatile boolean stopped;

    CommaReader(CommaHttp device,Executor io,Handler main,boolean details,Consumer<JSONObject> deliver){
        this.device=device;this.io=io;this.main=main;this.details=details;this.deliver=deliver;
    }

    void close(){
        stopped=true;
        main.removeCallbacks(next);
        device.close();
    }
    void poll(){
        if(stopped)return;
        io.execute(()->{
            if(stopped)return;
            try {
                if(!discovered){
                    discover();
                    discovered=true;
                }
                if(stopped)return;
                long sent=SystemClock.elapsedRealtime(),observed=System.currentTimeMillis();
                // A cursorless read returns the current measured point only.
                // Original segments remain intact on the recorder.
                JSONObject frame=new JSONObject(device.live(details));
                if(!"wf.comma.live.v1".equals(frame.opt("schema")))throw new IOException("Unknown live schema");
                String state=frame.getString("state");
                if("waiting".equals(state)){
                    send(status("waiting"),500,sent);
                }else if("live".equals(state) && frame.optJSONObject("chunk")!=null){
                    // Forward the v1 object unchanged. MAX validates samples,
                    // timestamps, previews and advancing cursors in comma-input.
                    send(status("frame").put("frame",frame).put("observedAtMs",observed),220,sent);
                }else throw new IOException("Invalid observation");
            }catch(IOException|JSONException|RuntimeException unavailable){
                discovered=false;
                send(status("disconnected"),2000,0);
            }
        });
    }

    private void discover() throws IOException,JSONException {
        String body;
        try{body=device.capabilities();}
        catch(CommaHttp.Status status){
            if(!status.olderService())throw status;
            // Legacy direct access points lack discovery. Check the v1 runs
            // shape only after verifying the dedicated Wi-Fi connection.
            JSONObject page=new JSONObject(device.runs());
            JSONArray runs=page.getJSONArray("runs");
            if(runs.length()>50 || !(page.opt("more") instanceof Boolean))throw new IOException("Unknown recording page");
            for(int i=0;i<runs.length();i++){
                JSONObject run=runs.getJSONObject(i);
                if(!run.getString("trip").matches("[a-f0-9]{32}") || run.optJSONArray("segments")==null)
                    throw new IOException("Unknown recording format");
            }
            return;
        }
        JSONObject caps=new JSONObject(body);
        JSONObject live=caps.getJSONObject("live");
        if(!"wf.comma.capabilities.v1".equals(caps.opt("schema")) || !"direct".equals(caps.opt("transport")) ||
            !"wf.comma.live.v1".equals(live.opt("schema")) || live.getInt("maxAgeMs")!=AGE_MS ||
            live.getInt("maxSamples")!=32 || !"wf.comma.trail.v1".equals(caps.getJSONObject("chunk").opt("schema")))
            throw new IOException("Unsupported direct service");
    }
    static JSONObject status(String state){
        try{return new JSONObject().put("state",state);}
        catch(JSONException impossible){throw new IllegalArgumentException(impossible);}
    }
    private static boolean fresh(JSONObject payload,long elapsed){
        if(elapsed<0 || elapsed>=AGE_MS)return false;
        JSONObject frame=payload.optJSONObject("frame");
        if(frame==null)return true;
        Object age=frame.opt("ageMs");
        if(!(age instanceof Integer || age instanceof Long))return false;
        long source=((Number)age).longValue();
        return source>=0 && source<AGE_MS-elapsed;
    }
    private void send(JSONObject payload,long delay,long sent){
        main.post(()->{
            if(stopped)return;
            // Include recorder age and transit once. Keep observedAtMs at
            // request start for the existing MAX expiry calculation.
            boolean timed=sent!=0 || payload.has("frame");
            deliver.accept(timed && !fresh(payload,SystemClock.elapsedRealtime()-sent) ? status("stale") : payload);
            if(!stopped)main.postDelayed(next,delay);
        });
    }
}
