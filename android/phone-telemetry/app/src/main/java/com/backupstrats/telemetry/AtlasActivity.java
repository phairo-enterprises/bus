package com.backupstrats.telemetry;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.MotionEvent;
import android.view.View;
import android.widget.*;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.io.OutputStream;
import java.text.DateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Camera and document picker are user-driven. The foreground motion service owns tracking. */
public final class AtlasActivity extends Activity {
    private static final int PICK=41,CAPTURE=42,EXPORT=43;
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private final List<Slot> slots=new ArrayList<>();
    private LinearLayout layout;
    private TextView status;
    private int target;
    private boolean isVideo;
    private Uri captureUri;
    private long launch;
    private File exportFrame;
    private int exportPage;
    private boolean busy;

    private void label(LinearLayout l,String text){TextView v=new TextView(this);v.setText(text);l.addView(v);}
    private void action(LinearLayout l,String text,Runnable run) {
        Button b=new Button(this);b.setText(text);l.addView(b);b.setOnClickListener(v->{if(!busy)run.run();});
    }
    private EditText field(LinearLayout l,String name,String initial){
        label(l,name);EditText e=new EditText(this);e.setSingleLine();e.setText(initial);l.addView(e);return e;
    }
    private interface Job {void run() throws Exception;}
    private void task(Job job) {
        busy=true;status.setText("Processing locally…");
        io.execute(()->{try{job.run();}catch(Exception e){runOnUiThread(()->status.setText("Atlas: "+message(e)));}
            finally{runOnUiThread(()->busy=false);}});
    }
    private static String message(Exception e){return e.getMessage()==null?e.getClass().getSimpleName():e.getMessage();}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);setTitle("Local Earth atlas");
        ScrollView scroll=new ScrollView(this);layout=new LinearLayout(this);layout.setOrientation(LinearLayout.VERTICAL);
        int pad=(int)(16*getResources().getDisplayMetrics().density);layout.setPadding(pad,pad,pad,pad);
        scroll.addView(layout);setContentView(scroll);
        label(layout,"A single view creates a colored panel at an assumed depth of 3 m. For a surface with depth, mark the same three corners in order on two level views. Repeat in groups of three.");
        slots.add(new Slot(0));slots.add(new Slot(1));
        action(layout,"Save view A as provisional panel",()->save(false));
        action(layout,"Suggest corners from both views",this::suggest);
        action(layout,"Build surface from matching corners",()->save(true));
        action(layout,"Export saved Workshop map",this::chooseExport);
        status=new TextView(this);layout.addView(status);
        if(state!=null){
            target=state.getInt("target");isVideo=state.getBoolean("video");launch=state.getLong("launch");
            String cap=state.getString("capture");if(cap!=null)captureUri=Uri.parse(cap);
            String frame=state.getString("exportFrame");if(frame!=null)exportFrame=new File(AtlasPatches.base(this),frame);
            exportPage=state.getInt("exportPage");
            for(int i=0;i<2;i++)slots.get(i).restore(state,i);
        }
        // A force-killed camera can leave a partial file. Expire only files from this private staging directory.
        File[] orphaned=AtlasCaptureProvider.directory(this).listFiles();
        if(orphaned!=null)for(File f:orphaned)
            if(f.isFile() && System.currentTimeMillis()-f.lastModified()>86400000L
                    &&(captureUri==null||!f.getName().equals(captureUri.getLastPathSegment())))f.delete();
    }
    private static AtlasStereo.Image gray(android.graphics.Bitmap image){
        int iw=image.getWidth(),ih=image.getHeight();
        double scale=Math.min(1,128.0/Math.max(iw,ih));
        int w=Math.max(1,(int)Math.round(iw*scale)),h=Math.max(1,(int)Math.round(ih*scale));
        android.graphics.Bitmap small=android.graphics.Bitmap.createScaledBitmap(image,w,h,true);
        int[] pixels=new int[w*h];small.getPixels(pixels,0,w,0,0,w,h);if(small!=image)small.recycle();
        for(int i=0;i<pixels.length;i++){int p=pixels[i];pixels[i]=(77*((p>>16)&255)+150*((p>>8)&255)+29*(p&255))>>8;}
        return new AtlasStereo.Image(w,h,pixels);
    }
    private void suggest(){
        try{
            Slot a=slots.get(0),b=slots.get(1);
            if(a.media==null||b.media==null||!a.reviewed.isChecked()||!b.reviewed.isChecked()
                   ||!a.frame.getText().toString().trim().equals(b.frame.getText().toString().trim()))
                throw new IllegalArgumentException("Review both level cameras in the same local frame first");
            AtlasPatches.View av=a.view(),bv=b.view();
            task(()->{
                List<AtlasStereo.Match> corners=AtlasStereo.triangles(gray(av.image),av.pose,gray(bv.image),bv.pose);
                runOnUiThread(()->{
                    if(corners.isEmpty()){status.setText("No distinctive surface matched. Check camera geometry or mark matching corners manually.");return;}
                    Runnable apply=()->{
                        a.marks.clear();b.marks.clear();
                        for(AtlasStereo.Match m:corners){a.marks.add(new double[]{m.a.u,m.a.v});b.marks.add(new double[]{m.b.u,m.b.v});}
                        a.preview.invalidate();b.preview.invalidate();
                        status.setText(corners.size()/3+" triangle(s) suggested. Review matching numbered corners before building the surface.");
                    };
                    if(a.marks.isEmpty()&&b.marks.isEmpty())apply.run();
                    else new AlertDialog.Builder(this).setMessage("Replace marked corners with the suggested matches?")
                        .setNegativeButton("Keep marks",null).setPositiveButton("Replace",(d,n)->apply.run()).show();
                });
            });
        }catch(Exception e){status.setText(message(e));}
    }
    @Override protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);b.putInt("target",target);b.putBoolean("video",isVideo);b.putLong("launch",launch);
        if(captureUri!=null)b.putString("capture",captureUri.toString());
        if(exportFrame!=null)b.putString("exportFrame",exportFrame.getName());
        b.putInt("exportPage",exportPage);for(int i=0;i<slots.size();i++)slots.get(i).stash(b,i);
    }
    @Override protected void onDestroy(){io.shutdown();super.onDestroy();}
    private void source(int index){
        target=index;
        new AlertDialog.Builder(this).setTitle("Observation source")
            .setItems(new String[]{"Select local photo or video","Take photo","Record video"},(d,n)->{
                try{
                    if(n==0){
                        Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE)
                            .putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/*","video/*"}).putExtra(Intent.EXTRA_LOCAL_ONLY,true);
                        startActivityForResult(pick,PICK);
                    }else{
                        isVideo=n==2;captureUri=AtlasCaptureProvider.create(this,isVideo);launch=System.currentTimeMillis();
                        Intent camera=new Intent(isVideo?MediaStore.ACTION_VIDEO_CAPTURE:MediaStore.ACTION_IMAGE_CAPTURE)
                            .putExtra(MediaStore.EXTRA_OUTPUT,captureUri)
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                        camera.setClipData(ClipData.newRawUri("capture",captureUri));
                        startActivityForResult(camera,CAPTURE);
                    }
                }catch(Exception e){dropCapture();status.setText(message(e));}
            }).show();
    }
    private void dropCapture() {
        Uri u=captureUri;captureUri=null;
        if(u!=null){revokeUriPermission(u,Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            AtlasCaptureProvider.capture(this,u).delete();}
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(result!=RESULT_OK){if(request==CAPTURE)dropCapture();return;}
        if(request==EXPORT){
            if(data==null||data.getData()==null||exportFrame==null)return;
            Uri dest=data.getData();File frame=exportFrame;int page=exportPage;
            task(()->{byte[] bytes=AtlasPatches.workshop(frame,page);
                try(OutputStream s=getContentResolver().openOutputStream(dest,"wt")){
                    if(s==null)throw new IllegalStateException("Map destination unavailable");s.write(bytes);}
                runOnUiThread(()->status.setText("Workshop map exported."));});return;
        }
        if(request!=PICK&&request!=CAPTURE)return;
        boolean captured=request==CAPTURE;
        Uri u=captured?captureUri:(data==null?null:data.getData());
        if(u==null)return;
        // Some camera apps return a media item even when the private output file was requested.
        if(captured && AtlasCaptureProvider.capture(this,u).length()==0 && data!=null&&data.getData()!=null)u=data.getData();
        final Uri uri=u;
        String type=getContentResolver().getType(uri);
        boolean video=captured?isVideo:type!=null&&type.startsWith("video/");
        long start=captured?launch:0, end=System.currentTimeMillis(); Slot slot=slots.get(target);
        task(()->{
            try{
                AtlasMedia m=AtlasMedia.read(this,uri,video,start,end);
                JSONObject nearest=m.captureTime>0?TrackStore.nearest(this,m.captureTime,3000):null;
                runOnUiThread(()->{slot.accept(m,nearest);status.setText("Frame loaded. Review the capture-time position and camera direction.");});
            }finally{if(captured)runOnUiThread(this::dropCapture);}
        });
    }
    private void save(boolean paired) {
        try{
            Slot a=slots.get(0),b=slots.get(1);
            if(a.media==null || paired&&b.media==null) throw new IllegalArgumentException("Select the required views first");
            AtlasPatches.View av=a.view(), bv=paired?b.view():null;
            String frame=a.frame.getText().toString().trim();
            if(paired&&(!a.reviewed.isChecked()||!b.reviewed.isChecked()
                    ||!frame.equals(b.frame.getText().toString().trim())))
                throw new IllegalArgumentException("Two-view depth needs reviewed level cameras in the same local coordinate frame");
            String key=a.reviewed.isChecked()?frame:"unplaced-"+UUID.randomUUID();
            JSONObject receipt=new JSONObject().put("mode",paired?"two-reviewed-views":"assumed-3m-panel")
                    .put("viewA",a.receipt());if(paired)receipt.put("viewB",b.receipt());
            task(()->{AtlasPatches.save(this,key,av,bv,receipt);
                runOnUiThread(()->status.setText("Saved "+(paired?"landmark surface":"provisional panel")+" to the local atlas."));});
        }catch(Exception e){status.setText(message(e));}
    }
    private void chooseExport() {
        File[] dirs=AtlasPatches.base(this).listFiles(File::isDirectory);
        if(dirs==null||dirs.length==0){status.setText("Save an observation first.");return;}
        Arrays.sort(dirs,(a,b)->Long.compare(b.lastModified(),a.lastModified()));
        List<String> names=new ArrayList<>();List<File> frames=new ArrayList<>();List<Integer> pages=new ArrayList<>();
        for(File d:dirs){
            File[] records=AtlasPatches.list(d);
            for(int i=0;i<records.length;i+=AtlasPatches.PER_PAGE){
                int n=Math.min(records.length-i,AtlasPatches.PER_PAGE);
                names.add(DateFormat.getDateTimeInstance().format(new Date(records[i].lastModified()))+" · "+n+" observation(s) · "+d.getName().substring(0,6));
                frames.add(d);pages.add(i/AtlasPatches.PER_PAGE);
            }
        }
        if(names.isEmpty())return;
        new AlertDialog.Builder(this).setTitle("Export local frame and page")
            .setItems(names.toArray(new String[0]),(dialog,i)->{
                exportFrame=frames.get(i);exportPage=pages.get(i);
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json")
                    .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_LOCAL_ONLY,true)
                    .putExtra(Intent.EXTRA_TITLE,"local-earth-"+exportFrame.getName().substring(0,6)+"-"+(exportPage+1)+".json"),EXPORT);
            }).show();
    }

    private final class Slot {
        final TextView details; final MarkView preview; final CheckBox reviewed;
        final EditText frame,east,north,radius,bearing,fov,height;
        final List<double[]> marks=new ArrayList<>();
        AtlasMedia media;JSONObject matched;
        Slot(int index) {
            action(layout,"Load view "+(index==0?"A":"B"),()->source(index));
            details=new TextView(AtlasActivity.this);layout.addView(details);
            preview=new MarkView(this);layout.addView(preview,new LinearLayout.LayoutParams(-1,(int)(220*getResources().getDisplayMetrics().density)));
            action(layout,"Undo last corner",()->{if(!marks.isEmpty())marks.remove(marks.size()-1);preview.invalidate();});
            LinearLayout fields=new LinearLayout(AtlasActivity.this);fields.setOrientation(LinearLayout.VERTICAL);
            ToggleButton toggle=new ToggleButton(AtlasActivity.this);toggle.setTextOff("Review camera and local frame");toggle.setTextOn("Hide camera settings");
            toggle.setChecked(false);layout.addView(toggle);layout.addView(fields);fields.setVisibility(View.GONE);
            toggle.setOnCheckedChangeListener((btn,on)->fields.setVisibility(on?View.VISIBLE:View.GONE));
            frame=field(fields,"Local frame or recorder session","");east=field(fields,"Camera east (m)","");
            north=field(fields,"Camera north (m)","");radius=field(fields,"Horizontal uncertainty radius (m)","");
            bearing=field(fields,"Camera bearing clockwise from true north (degrees)","");
            height=field(fields,"Lens height in shared vertical frame (m)","1.55");
            fov=field(fields,"Horizontal field of view (degrees, approximate default 65)","65");
            reviewed=new CheckBox(AtlasActivity.this);reviewed.setText("Use this reviewed local position, level camera, bearing and lens geometry");fields.addView(reviewed);
        }
        void accept(AtlasMedia m,JSONObject candidate){
            media=m;matched=candidate;marks.clear();reviewed.setChecked(false);bearing.setText("");
            frame.setText(candidate==null?"":candidate.optString("sessionId",""));
            east.setText(candidate==null?"":candidate.optString("eastM",""));
            north.setText(candidate==null?"":candidate.optString("northM",""));
            radius.setText(candidate==null||candidate.isNull("uncertaintyM")?"":candidate.optString("uncertaintyM",""));
            String time=m.captureTime>0?DateFormat.getDateTimeInstance().format(new Date(m.captureTime))+" · ":"";
            details.setText(time+m.timeSource+(candidate!=null?" · trace candidate":" · unplaced"));preview.invalidate();
        }
        double number(EditText e,double min,double max,String name){
            try{double n=Double.parseDouble(e.getText().toString());if(Double.isFinite(n)&&n>=min&&n<=max)return n;}catch(NumberFormatException ignored){}
            throw new IllegalArgumentException("Enter "+name+" between "+min+" and "+max);
        }
        AtlasPatches.View view(){
            boolean positioned=reviewed.isChecked();
            if(positioned&&frame.getText().toString().trim().isEmpty())throw new IllegalArgumentException("Enter a common local frame or recorder session");
            double uncertainty=!positioned||radius.getText().toString().trim().isEmpty()?Double.POSITIVE_INFINITY:number(radius,0,100000,"horizontal uncertainty");
            return new AtlasPatches.View(media.image,new AtlasGeometry.Pose(positioned?number(east,-1000000,1000000,"east"):0,
                positioned?number(north,-1000000,1000000,"north"):0,number(height,-1000,1000,"lens height"),
                positioned?number(bearing,0,360,"camera bearing"):0,number(fov,10,150,"horizontal field of view"),
                media.image.getWidth(),media.image.getHeight(),uncertainty),new ArrayList<>(marks));
        }
        JSONObject receipt() throws Exception {
            JSONArray observations=new JSONArray();for(double[] p:marks)observations.put(new JSONArray(p));
            JSONObject r=new JSONObject().put("captureEpochMs",media.captureTime==0?JSONObject.NULL:media.captureTime)
                .put("timeSource",media.timeSource).put("traceCandidate",matched==null?JSONObject.NULL:matched)
                .put("poseReviewed",reviewed.isChecked()).put("fieldOfViewDeg",fov.getText().toString())
                .put("lensHeightM",height.getText().toString()).put("normalizedCorners",observations);
            if(reviewed.isChecked())r.put("frame",frame.getText().toString()).put("eastM",east.getText().toString())
                .put("northM",north.getText().toString()).put("bearingDeg",bearing.getText().toString()).put("radiusM",radius.getText().toString());
            return r;
        }
        void stash(Bundle b,int index){
            if(media==null)return;
            // Keep only a temporary downsampled preview across camera launches or activity recreation.
            File dir=AtlasCaptureProvider.directory(AtlasActivity.this);dir.mkdirs();
            File f=new File(dir,UUID.randomUUID()+".preview");
            try(java.io.FileOutputStream out=new java.io.FileOutputStream(f)){
                if(!media.image.compress(android.graphics.Bitmap.CompressFormat.PNG,100,out))return;
                b.putString("preview"+index,f.getName());b.putLong("time"+index,media.captureTime);b.putString("basis"+index,media.timeSource);
                b.putString("fields"+index,receipt().toString());
            }catch(Exception ignored){f.delete();}
        }
        void restore(Bundle b,int i){
            String name=b.getString("preview"+i);
            if(name==null||!name.matches("[a-f0-9-]{36}\\.preview"))return;
            File f=new File(AtlasCaptureProvider.directory(AtlasActivity.this),name);
            try{
                android.graphics.Bitmap image=android.graphics.BitmapFactory.decodeFile(f.getPath());if(image==null)return;
                JSONObject r=new JSONObject(b.getString("fields"+i));JSONObject candidate=r.optJSONObject("traceCandidate");
                accept(new AtlasMedia(image,b.getLong("time"+i),b.getString("basis"+i)),candidate);
                fov.setText(r.getString("fieldOfViewDeg"));height.setText(r.getString("lensHeightM"));
                if(r.optBoolean("poseReviewed")){
                    frame.setText(r.getString("frame"));east.setText(r.getString("eastM"));north.setText(r.getString("northM"));
                    bearing.setText(r.getString("bearingDeg"));radius.setText(r.getString("radiusM"));reviewed.setChecked(true);}
                JSONArray pts=r.getJSONArray("normalizedCorners");for(int n=0;n<pts.length();n++){
                    JSONArray p=pts.getJSONArray(n);marks.add(new double[]{p.getDouble(0),p.getDouble(1)});}
            }catch(Exception ignored){}finally{f.delete();}
        }
    }
    private final class MarkView extends View {
        final Slot slot;final RectF bounds=new RectF();final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
        MarkView(Slot s){super(AtlasActivity.this);slot=s;setBackgroundColor(0xff222222);}
        @Override protected void onDraw(Canvas canvas){
            if(slot.media==null)return;int w=slot.media.image.getWidth(),h=slot.media.image.getHeight();
            float scale=Math.min(getWidth()/(float)w,getHeight()/(float)h);
            float dx=(getWidth()-w*scale)/2,dy=(getHeight()-h*scale)/2;bounds.set(dx,dy,dx+w*scale,dy+h*scale);
            paint.setColor(0xffffffff);canvas.drawBitmap(slot.media.image,null,bounds,paint);
            paint.setTextSize(19);int n=0;
            for(double[] p:slot.marks){
                float x=dx+(float)p[0]*bounds.width(),y=dy+(float)p[1]*bounds.height();
                paint.setColor(0xff161616);canvas.drawCircle(x,y,7,paint);
                paint.setColor(0xffffe05a);canvas.drawCircle(x,y,4,paint);canvas.drawText(""+(++n),x+7,y-4,paint);
            }
        }
        @Override public boolean onTouchEvent(MotionEvent e){
            if(slot.media==null||busy)return false;
            if(e.getAction()==MotionEvent.ACTION_UP&&bounds.contains(e.getX(),e.getY())){
                if(slot.marks.size()>=48){status.setText("A patch supports up to 16 landmark triangles.");return true;}
                slot.marks.add(new double[]{(e.getX()-bounds.left)/bounds.width(),(e.getY()-bounds.top)/bounds.height()});invalidate();performClick();
            }
            return true;
        }
        @Override public boolean performClick(){super.performClick();return true;}
    }
}
