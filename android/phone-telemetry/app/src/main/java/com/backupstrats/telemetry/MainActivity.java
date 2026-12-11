package com.backupstrats.telemetry;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.net.Uri;
import android.os.*;
import android.text.InputType;
import android.util.TypedValue;
import android.view.*;
import android.widget.*;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.DateFormat;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final int PERMISSIONS = 21, EXPORT = 22, PATROL = 23;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService files = Executors.newSingleThreadExecutor();
    private LinearLayout panel;
    private CheckBox gps, wifi;
    private TextView status, metrics, reason, feedback;
    private Button toggle, parked;
    private TrailView plot;
    private CommaHandoff pending;
    private String exporting, patrolFrame, quality = "";
    private int exportPage;
    private long exportThrough;
    private String cell;
    private long qualityChecked;
    private boolean askingPermissions;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        panel = AppUi.screen(this);
        AppUi.heading(panel,"BACKUP STRATS","MAX Traversal","Record a path. Keep it on this phone. Bring it into MAX.");
        LinearLayout recording = AppUi.section(panel,"ON FOOT");
        status = AppUi.text(recording,"Recorder stopped",18,AppUi.TEXT);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        metrics = AppUi.text(recording,"",16,AppUi.TEXT);
        plot = new TrailView(this);
        recording.addView(plot, new LinearLayout.LayoutParams(-1,dp(208)));
        reason = AppUi.text(recording,"",13,AppUi.MUTED);
        toggle = AppUi.button(recording,"Start recording",v -> toggle());
        AppUi.styleButton(toggle,true);
        feedback = AppUi.text(recording,"Steps work without GPS or Wi-Fi. Recording can continue while another app uses the camera.",14,AppUi.MUTED);
        feedback.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        parked = AppUi.button(recording,"Attach parked Comma endpoint",v -> attachParked());
        LinearLayout options = AppUi.disclosure(recording,"Recording options");
        gps = AppUi.option(options,"GPS fixes and local accuracy");
        wifi = AppUi.option(options,"Remember Wi-Fi landmarks on this phone");
        AppUi.text(options,"Choose these before starting a recording. Both are optional.",13,AppUi.MUTED);
        LinearLayout corrections = AppUi.disclosure(recording,"Correct the path");
        AppUi.button(corrections,"Set walking direction",v -> direction());
        AppUi.button(corrections,"Confirm position",v -> position());
        AppUi.button(corrections,"Apply a Patrol report",v -> pickReport());
        AppUi.button(corrections,"Copy recording reference",v -> copyFrame());
        LinearLayout capture = AppUi.section(panel,"CAPTURE & EXPORT");
        AppUi.button(capture,"Photos, video and local map",v -> startActivity(new Intent(this,AtlasActivity.class)));
        AppUi.button(capture,"Export movement for MAX",v -> chooseExport());
        AppUi.text(capture,"Exports stay under the selected file location's control.",13,AppUi.MUTED);
        LinearLayout local = AppUi.disclosure(panel,"Local data");
        AppUi.text(local,"Recordings, learned places and maps stay in this app until explicitly exported or erased.",14,AppUi.MUTED);
        Button erase = AppUi.button(local,"Erase all local recordings and maps",v -> erase());
        erase.setTextColor(AppUi.DANGER);
        String version = "";
        try { version = getPackageManager().getPackageInfo(getPackageName(),0).versionName; }
        catch (PackageManager.NameNotFoundException ignored) { }
        TextView build = AppUi.text(panel,"MAX Traversal "+version+" · Android preview",11,AppUi.MUTED);
        build.setTypeface(Typeface.MONOSPACE);
        if (saved != null) {
            gps.setChecked(saved.getBoolean("gps"));
            wifi.setChecked(saved.getBoolean("wifi"));
            exporting = saved.getString("exporting");
            exportPage = saved.getInt("exportPage");
            exportThrough = saved.getLong("exportThrough");
            patrolFrame = saved.getString("patrolFrame");
            askingPermissions = saved.getBoolean("asking");
        }
        receive(getIntent());
    }
    private int dp(float n) { return (int)(getResources().getDisplayMetrics().density*n + .5f); }
    private void say(String s) { if (!isDestroyed()) feedback.setText(s); }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); receive(i); }
    private void receive(Intent i) {
        pending = CommaHandoff.from(i);
        parked.setVisibility(pending == null ? View.GONE : View.VISIBLE);
        if (pending != null) say("Parked endpoint received. Start or select the active recording, then confirm the handoff.");
    }
    @Override protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b); b.putBoolean("gps",gps.isChecked()); b.putBoolean("wifi",wifi.isChecked());
        b.putString("exporting",exporting); b.putString("patrolFrame",patrolFrame); b.putBoolean("asking",askingPermissions);
        b.putInt("exportPage",exportPage); b.putLong("exportThrough",exportThrough);
    }
    @Override protected void onResume() { super.onResume(); handler.post(update); }
    @Override protected void onPause() { handler.removeCallbacks(update); super.onPause(); }
    @Override protected void onDestroy() { files.shutdown(); super.onDestroy(); }

    private final Runnable update = new Runnable() {
        public void run() {
            TrackService s = TrackService.current;
            boolean active = s != null;
            gps.setEnabled(!active); wifi.setEnabled(!active);
            toggle.setText(active ? "Stop recording" : "Start recording");
            toggle.setEnabled(!askingPermissions);
            status.setText(active ? s.status : "Recorder stopped");
            if (active && s.id != null) {
                s.refresh();
                Map<String,Object> p = s.display;
                if (p.get("xMetres") instanceof Number) {
                    double x = num(p,"xMetres"), z = num(p,"zMetres");
                    String speed = p.get("speedMps") instanceof Number ? String.format(Locale.ROOT,"%.1f m/s",num(p,"speedMps")) : "speed unknown";
                    metrics.setText(String.format(Locale.ROOT,"%s · %s · %s steps\nEast %.1f m   North %.1f m   ±%.1f m",
                            p.get("mode"),speed,p.get("steps"),x,z,num(p,"accuracyMetres")));
                    long now = SystemClock.elapsedRealtime();
                    String key = s.id+"/"+Math.floor(x/25)+"/"+Math.floor(z/25);
                    if (!key.equals(cell) || now-qualityChecked > 15000) {
                        cell=key; qualityChecked=now;
                        String frame=s.id;
                        files.execute(() -> {
                            String value = TrackStore.qualityAt(MainActivity.this,frame,x,z);
                            runOnUiThread(() -> { if (key.equals(cell)) quality=value; });
                        });
                    }
                    reason.setText("Position source: "+p.get("source")+"\n"+quality);
                    plot.points = s.trail; plot.invalidate();
                }
            } else {
                metrics.setText(""); reason.setText(""); plot.points = Collections.emptyList(); plot.invalidate();
            }
            handler.postDelayed(this,600);
        }
    };
    private static double num(Map<String,Object> p, String k) { return ((Number)p.get(k)).doubleValue(); }

    private void toggle() {
        if (TrackService.current != null) {
            stopService(new Intent(this,TrackService.class)); say("Recording stopped. The path remains on this phone."); return;
        }
        List<String> ask = new ArrayList<>();
        addMissing(ask,Manifest.permission.ACTIVITY_RECOGNITION);
        if (gps.isChecked() || wifi.isChecked()) {
            if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                ask.add(Manifest.permission.ACCESS_COARSE_LOCATION); ask.add(Manifest.permission.ACCESS_FINE_LOCATION);
            }
        }
        if (Build.VERSION.SDK_INT >= 33) addMissing(ask,Manifest.permission.POST_NOTIFICATIONS);
        if (ask.isEmpty()) { startRecording(); return; }
        askingPermissions=true;
        requestPermissions(ask.toArray(new String[0]),PERMISSIONS);
    }
    private void addMissing(List<String> a,String p) { if (checkSelfPermission(p)!=PackageManager.PERMISSION_GRANTED) a.add(p); }
    @Override public void onRequestPermissionsResult(int request,String[] names,int[] grants) {
        super.onRequestPermissionsResult(request,names,grants);
        if (request==PERMISSIONS) { askingPermissions=false; if (grants.length > 0) startRecording(); }
    }
    private void startRecording() {
        if (checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION)!=PackageManager.PERMISSION_GRANTED) {
            say("Physical activity permission is required to record steps. Grant it in Android app settings."); return;
        }
        boolean precise = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;
        if (!precise && (gps.isChecked()||wifi.isChecked())) {
            gps.setChecked(false); wifi.setChecked(false);
            say("Precise location is unavailable. This session uses movement sensors.");
        } else say("Recording stays on this phone until an export is selected.");
        startForegroundService(new Intent(this,TrackService.class).setAction(TrackService.START)
                .putExtra("gps",gps.isChecked()).putExtra("wifi",wifi.isChecked()));
    }
    private TrackService active() {
        TrackService s = TrackService.current;
        if (s==null || s.id==null) { say("Start a recording first."); return null; } return s;
    }
    private void attachParked() {
        TrackService s=active(); if (s==null || pending==null) return;
        String frame=s.id;
        CommaHandoff h=pending;
        new AlertDialog.Builder(this).setTitle("Attach this parked endpoint?")
            .setMessage("Attach the selected Comma trip, segment and sample to this recording at the current phone time.")
            .setNegativeButton("Cancel",null).setPositiveButton("Attach",(d,w)->s.handoff(frame,h,ok->{
                say(ok ? "Parked endpoint attached." : "The active recording changed.");
                if (ok) { pending=null; parked.setVisibility(View.GONE); setIntent(new Intent(this,MainActivity.class)); }
            })).show();
    }
    private EditText number(String hint) {
        EditText e = new EditText(this); e.setHint(hint); e.setSingleLine();
        e.setInputType(InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_FLAG_DECIMAL|InputType.TYPE_NUMBER_FLAG_SIGNED);
        AppUi.styleField(e); return e;
    }
    private void direction() {
        TrackService s=active(); if (s==null) return; String frame=s.id;
        EditText value=number("Degrees clockwise from north");
        new AlertDialog.Builder(this).setTitle("Walking direction").setView(value).setNegativeButton("Cancel",null).setPositiveButton("Apply",(d,w)->{
            try {
                double h=Double.parseDouble(value.getText().toString());
                if (!Double.isFinite(h) || h<0 || h>=360) throw new NumberFormatException();
                s.heading(frame,h,ok->say(ok ? "Walking direction updated." : "Direction could not be applied to this recording."));
            } catch (NumberFormatException e) { say("Enter a direction from 0 to less than 360 degrees."); }
        }).show();
    }
    private void position() {
        TrackService s=active(); if (s==null) return; String frame=s.id;
        LinearLayout form=new LinearLayout(this); form.setOrientation(LinearLayout.VERTICAL);
        EditText east=number("East metres"),north=number("North metres");
        form.addView(east); form.addView(north);
        new AlertDialog.Builder(this).setTitle("Confirm current local position").setMessage("Enter coordinates in this recording's local frame.")
            .setView(form).setNegativeButton("Cancel",null).setPositiveButton("Confirm",(d,w)->{
                try {
                    double x=Double.parseDouble(east.getText().toString()), z=Double.parseDouble(north.getText().toString());
                    if (!Double.isFinite(x)||!Double.isFinite(z)) throw new NumberFormatException();
                    long t=SystemClock.elapsedRealtime();
                    String body=new JSONObject().put("schema","wf.patrol.position.v1").put("sessionId",frame).put("observedElapsedMs",t)
                            .put("xMetres",x).put("zMetres",z).toString();
                    String hash=TrackService.hex(MessageDigest.getInstance("SHA-256").digest(body.getBytes(StandardCharsets.UTF_8)));
                    s.confirm(frame,t,x,z,hash,ok->say(ok ? "Position confirmed. The correction retains its evidence hash." : "That position could not be applied."));
                } catch(Exception e) { say("Enter finite east and north coordinates in metres."); }
            }).show();
    }
    private void copyFrame() {
        TrackService s=active(); if (s==null) return;
        try {
            String ref = new JSONObject().put("sessionId",s.id).put("observedElapsedMs",SystemClock.elapsedRealtime()).toString();
            getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Local recording reference",ref));
            say("Recording reference and observation time copied.");
        } catch(Exception ex) { say("Could not copy the recording reference."); }
    }
    private void pickReport() {
        TrackService s=active(); if(s==null) return; patrolFrame=s.id;
        startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").putExtra(Intent.EXTRA_LOCAL_ONLY,true)
                .addCategory(Intent.CATEGORY_OPENABLE),PATROL);
    }
    private void applyReport(Uri uri,String frame) {
        TrackService s=active(); if (s==null || !Objects.equals(frame,s.id)) { say("The report belongs to a different recording."); return; }
        files.execute(()->{
            try(InputStream in=getContentResolver().openInputStream(uri); ByteArrayOutputStream out=new ByteArrayOutputStream()) {
                if(in==null) throw new IOException();
                byte[] buf=new byte[2048]; int n;
                while((n=in.read(buf))!=-1) { if(out.size()+n>32768) throw new IOException("Report exceeds 32 KiB"); out.write(buf,0,n); }
                PatrolReport p=PatrolReport.parse(out.toByteArray(),frame);
                if (p==null) throw new IOException("Report or frame invalid");
                s.applyReport(frame,p,ok->say(ok ?
                        "Patrol report applied. Only the correction and its hash were kept." : "Report falls outside the retained path or was already applied."));
            } catch(Exception e) { runOnUiThread(()->say("Could not apply this position report: "+e.getMessage())); }
        });
    }
    private void chooseExport() {
        files.execute(()->{
            List<String[]> list=TrackStore.sessions(this);
            runOnUiThread(()->{
                if (isFinishing()||isDestroyed()) return;
                if(list.isEmpty()) { say("No recording contains movement yet."); return; }
                String[] labels=new String[list.size()];
                for(int i=0;i<labels.length;i++) labels[i] = DateFormat.getDateTimeInstance().format(new Date(Long.parseLong(list.get(i)[1])));
                new AlertDialog.Builder(this).setTitle("Export a recording").setItems(labels,(d,i)->{
                    String[] session=list.get(i);
                    exporting=session[0]; exportThrough=Long.parseLong(session[3]);
                    int pages=(int)Math.max(1,(Long.parseLong(session[2])-2)/TrackStore.PAGE_STRIDE+1);
                    if (pages == 1) { savePage(0,1); return; }
                    String[] parts=new String[pages];
                    for (int j=0;j<pages;j++) parts[j]="Part "+(j+1)+" of "+pages;
                    new AlertDialog.Builder(this).setTitle("Export part of this recording")
                        .setItems(parts,(dialog,j)->savePage(j,pages)).show();
                }).show();
            });
        });
    }
    private void savePage(int page,int count) {
        exportPage=page;
        String name=count==1 ? "MAX-traversal.json" : "MAX-traversal-"+(page+1)+"-of-"+count+".json";
        startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/json").putExtra(Intent.EXTRA_LOCAL_ONLY,true).putExtra(Intent.EXTRA_TITLE,name),EXPORT);
    }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if (result!=RESULT_OK || data==null || data.getData()==null) return;
        Uri uri=data.getData();
        if(request==PATROL) { applyReport(uri,patrolFrame); return; }
        if(request!=EXPORT || exporting==null) return;
        String frame=exporting; int page=exportPage; long through=exportThrough; exporting=null;
        files.execute(()->{
            File copy=null;
            try {
                copy=File.createTempFile("movement-",".partial",getCacheDir());
                try (Writer writer=new BufferedWriter(new OutputStreamWriter(new FileOutputStream(copy),StandardCharsets.UTF_8))) {
                    TrackStore.export(this,frame,page,through,writer);
                }
                try(OutputStream stream=getContentResolver().openOutputStream(uri,"wt"); InputStream src=new FileInputStream(copy)) {
                    if(stream==null) throw new IOException();
                    byte[] buffer=new byte[32768]; int n;
                    while((n=src.read(buffer))!=-1) stream.write(buffer,0,n);
                }
                runOnUiThread(()->say("Movement exported. Open Android walking and running in MAX to replay it."));
            } catch(Exception ex) { runOnUiThread(()->say("Export failed: "+ex.getMessage())); }
            finally { if(copy!=null) copy.delete(); }
        });
    }
    private void erase() {
        new AlertDialog.Builder(this).setTitle("Erase all MAX Traversal data?")
            .setMessage("This removes recordings, learned places and captured maps from this app. Previously exported files remain in their selected locations.")
            .setNegativeButton("Cancel",null).setPositiveButton("Erase",(d,w)->{
                if (!getSystemService(ActivityManager.class).clearApplicationUserData()) say("Android could not erase the app data.");
            }).show();
    }

    private static final class TrailView extends View {
        List<Map<String,Object>> points=Collections.emptyList();
        final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
        TrailView(Context c) { super(c); setContentDescription("Recent local path. North is up."); }
        @Override protected void onDraw(Canvas c) {
            c.drawColor(AppUi.BACKGROUND);
            int w=getWidth(),h=getHeight(); if(w<1||h<1) return;
            float density=getResources().getDisplayMetrics().density;
            float pad=18*density;
            p.setStrokeWidth(density);p.setColor(0xff172927);
            float grid=36*density;
            for(float x=w/2f%grid;x<w;x+=grid)c.drawLine(x,0,x,h,p);
            for(float y=h/2f%grid;y<h;y+=grid)c.drawLine(0,y,w,y,p);
            p.setTypeface(Typeface.MONOSPACE);p.setTextSize(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_SP,12,getResources().getDisplayMetrics()));
            p.setColor(AppUi.ACCENT);c.drawText("N ↑",pad,pad+12*density,p);
            if(points.isEmpty()) {
                p.setTypeface(Typeface.DEFAULT);p.setColor(AppUi.MUTED);
                float baseline=h/2f-p.getTextSize()*.4f;
                for(String label:new String[]{"Start recording","to trace a path"}) {
                    c.drawText(label,Math.max(pad,(w-p.measureText(label))/2f),baseline,p);
                    baseline+=p.getTextSize()*1.4f;
                }
                return;
            }
            double xmin=Double.POSITIVE_INFINITY,xmax=-xmin,zmin=xmin,zmax=-xmin;
            for(Map<String,Object> pt:points) {
                double x=num(pt,"xMetres"),z=num(pt,"zMetres"); xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);zmin=Math.min(zmin,z);zmax=Math.max(zmax,z);
            }
            double scale=Math.min((w-2*pad)/Math.max(5,xmax-xmin),(h-3*pad)/Math.max(5,zmax-zmin));
            float px=0,py=0; boolean prev=false;
            p.setStrokeWidth(2*density);p.setColor(AppUi.ACCENT);
            for(Map<String,Object> pt:points) {
                float x=(float)(w/2.0+(num(pt,"xMetres")-(xmin+xmax)/2)*scale);
                float y=(float)(h/2.0-(num(pt,"zMetres")-(zmin+zmax)/2)*scale);
                if(prev && !Boolean.TRUE.equals(pt.get("segmentStart"))) c.drawLine(px,py,x,y,p);
                px=x;py=y;prev=true;
            }
            p.setColor(AppUi.TEXT);c.drawCircle(px,py,4*density,p);
        }
    }
}
