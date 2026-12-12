package com.backupstrats.telemetry;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.text.DateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Native observation processing. The MAX keyboard owns selection, editing and confirmation. */
final class AtlasController {
    private static final int PICK=41, CAPTURE=42, EXPORT=43, PAGE_SIZE=10;
    private static final int GRANTS=Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    private static final String INTRO="Choose a photo or video for view A to begin.";
    private final MainActivity host;
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private volatile Slot[] slots={new Slot(),new Slot()};
    private Bundle restoring;
    private int request, target, exportPage;
    private boolean video, working, destroyed;
    private long launch, revision;
    private Uri capture;
    private File exportFrame;
    private String status=INTRO;
    private List<AtlasStereo.Match> proposed;
    private JSONObject cached,geometry;
    private File geometryFile;
    private MapPage maps=new MapPage();

    AtlasController(MainActivity host) { this.host=host; }

    // The intercepted local URL carries a random key only. No Android pathname or
    // file permission crosses the bridge. Encoding happens off the UI thread.
    private static final class Preview {
        final String id=UUID.randomUUID().toString().replace("-","");
        final Bitmap image;
        private byte[] bytes;
        Preview(Bitmap image) { this.image=image; }
        synchronized byte[] jpeg() {
            if(bytes==null){
                ByteArrayOutputStream out=new ByteArrayOutputStream();
                if(!image.compress(Bitmap.CompressFormat.JPEG,95,out))return null;
                bytes=out.toByteArray();
            }
            return bytes;
        }
    }
    byte[] preview(String id) {
        for(Slot slot:slots){
            Preview p=slot.preview;
            if(p!=null && p.id.equals(id))return p.jpeg();
        }
        return null;
    }
    private void publish() {
        if(destroyed)return;
        cached=null;
        revision++;
        host.refreshEngine();
    }
    JSONObject snapshot() {
        if(cached!=null)return cached;
        try{
            cached=new JSONObject().put("revision",revision).put("busy",working||restoring!=null||request!=0)
                .put("status",status).put("replace",proposed!=null).put("geometry",geometry)
                .put("views",new JSONArray().put(slots[0].snapshot()).put(slots[1].snapshot()))
                .put("maps",maps.items).put("offset",maps.offset).put("more",maps.more);
            return cached;
        }catch(JSONException e){return new JSONObject();}
    }
    boolean reset(){
        if(working||restoring!=null||request!=0)return false;
        for(Slot slot:slots)slot.clear();
        maps=new MapPage();
        geometry=null;
        geometryFile=null;
        proposed=null;
        exportFrame=null;
        status=INTRO;
        publish();
        return true;
    }
    void destroy(){
        destroyed=true;
        for(Slot slot:slots)slot.preview=null;
        io.shutdown();
    }
    private static String message(Exception e) {
        return e instanceof IllegalArgumentException && e.getMessage()!=null ?
            e.getMessage() : "Local map operation failed · "+e.getClass().getSimpleName();
    }
    private interface Job { Runnable run() throws Exception; }
    private void task(Job job){
        working=true;
        status="Processing locally…";
        publish();
        io.execute(()->{
            Runnable result;
            try{result=job.run();}
            catch(Exception e){result=()->status=message(e);}
            Runnable finish=result;
            host.runOnUiThread(()->{
                working=false;
                if(destroyed)return;
                finish.run();
                publish();
            });
        });
    }
    void command(String action, JSONObject args){
        if(destroyed||working||restoring!=null||request!=0)return;
        try{
            if(proposed!=null){
                if("atlas.replace".equals(action))apply(proposed);
                else if("atlas.keep".equals(action))status="Original marks retained.";
                else return;
                proposed=null;
            }else switch(action){
                case "atlas.pick":
                case "atlas.photo":
                case "atlas.video":
                    source(action,index(args));
                    break;
                case "atlas.mark": {
                    Slot slot=current(args);
                    double u=args.getDouble("u"),v=args.getDouble("v");
                    if(!(u>=0&&u<=1&&v>=0&&v<=1))throw new IllegalArgumentException("Tap inside the image.");
                    if(slot.marks.size()>=48)throw new IllegalArgumentException("A patch supports up to 16 landmark triangles.");
                    slot.marks.add(new double[]{u,v});
                    status="Mark matching corners in order, three per triangle.";
                    break;
                }
                case "atlas.undo": {
                    List<double[]> marks=current(args).marks;
                    if(!marks.isEmpty())marks.remove(marks.size()-1);
                    status="Mark matching corners in order, three per triangle.";
                    break;
                }
                case "atlas.field": {
                    Slot slot=current(args);
                    String key=args.getString("key"),value=args.getString("value").trim();
                    if(!slot.fields.containsKey(key)||value.length()>1024)throw new IllegalArgumentException("Invalid camera field.");
                    slot.fields.put(key,value);
                    status="Review the local position and camera geometry.";
                    break;
                }
                case "atlas.review": {
                    Slot slot=current(args);
                    slot.reviewed=args.getBoolean("reviewed");
                    status=slot.reviewed?"Camera marked as reviewed.":"Camera review cleared.";
                    break;
                }
                case "atlas.panel": savePatch(false);return;
                case "atlas.surface": savePatch(true);return;
                case "atlas.suggest": suggest();return;
                case "atlas.maps": listMaps(args.optInt("offset",0));return;
                case "atlas.export": export(args.getString("id"));break;
                default:return;
            }
        }catch(Exception e){status=message(e);}
        publish();
    }
    private int index(JSONObject args)throws JSONException {
        int i=args.getInt("index");
        if(i<0||i>=slots.length)throw new IllegalArgumentException("Choose view A or B.");
        return i;
    }
    private Slot current(JSONObject args)throws JSONException {
        Slot slot=slots[index(args)];
        if(slot.preview==null||!slot.preview.id.equals(args.getString("id")))
            throw new IllegalArgumentException("The selected view changed. Reopen the image.");
        return slot;
    }
    private void source(String action,int index)throws Exception {
        target=index;
        if("atlas.pick".equals(action)){
            Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE)
                .putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/*","video/*"}).putExtra(Intent.EXTRA_LOCAL_ONLY,true);
            host.startActivityForResult(pick,PICK);
            request=PICK;
        }else{
            video="atlas.video".equals(action);
            capture=AtlasCaptureProvider.create(host,video);
            launch=System.currentTimeMillis();
            Intent camera=new Intent(video?MediaStore.ACTION_VIDEO_CAPTURE:MediaStore.ACTION_IMAGE_CAPTURE)
                .putExtra(MediaStore.EXTRA_OUTPUT,capture).addFlags(GRANTS);
            camera.setClipData(ClipData.newRawUri("capture",capture));
            try{host.startActivityForResult(camera,CAPTURE);request=CAPTURE;}
            catch(RuntimeException e){dropCapture(capture);capture=null;throw e;}
        }
    }
    private void dropCapture(Uri uri) {
        if(uri==null)return;
        host.revokeUriPermission(uri,GRANTS);
        AtlasCaptureProvider.capture(host,uri).delete();
    }
    private static Uri local(Uri uri) {
        if(uri==null||!"content".equals(uri.getScheme()))throw new IllegalArgumentException("Choose a local Android document.");
        return uri;
    }
    void result(int req,int code,Intent data){
        if(req==0||req!=request||destroyed)return;
        request=0;
        Uri staged=capture;
        capture=null;
        if(code!=Activity.RESULT_OK){
            if(staged!=null)io.execute(()->dropCapture(staged));
            status="Selection cancelled.";
            publish();
            return;
        }
        try{
            Uri selected=data==null?null:data.getData();
            if(selected!=null && (host.getPackageName()+".atlas.capture").equals(selected.getAuthority())
                && !selected.equals(staged))throw new IllegalArgumentException("Choose a local Android document.");
            if(req==EXPORT){
                Uri dest=local(selected);
                File frame=exportFrame;
                int page=exportPage;
                if(frame==null)throw new IllegalArgumentException("Map selection expired.");
                task(()->{
                    byte[] bytes=AtlasPatches.workshop(frame,page);
                    try(OutputStream stream=host.getContentResolver().openOutputStream(dest,"wt")){
                        if(stream==null)throw new IllegalArgumentException("Map destination unavailable.");
                        stream.write(bytes);
                    }
                    return ()->status="Workshop map exported.";
                });
                return;
            }
            // Some camera apps ignore EXTRA_OUTPUT and return a local document.
            boolean captured=req==CAPTURE;
            long start=captured?launch:0,end=System.currentTimeMillis();
            int index=target;
            task(()->{
                try{
                    Uri source=local(captured && staged!=null && AtlasCaptureProvider.capture(host,staged).length()>0 ? staged : selected);
                    String mime=host.getContentResolver().getType(source);
                    boolean movie=captured?video:mime!=null&&mime.startsWith("video/");
                    AtlasMedia media=AtlasMedia.read(host,source,movie,start,end);
                    JSONObject nearest=media.captureTime>0?TrackStore.nearest(host,media.captureTime,3000):null;
                    File stagedPreview=Slot.persist(host,media.image);
                    return ()->{
                        // Android can deliver a picker result before restoration
                        // finishes. The serial worker restores the old pair first.
                        Slot slot=slots[index];
                        File prior=slot.stash;
                        slot.accept(media,nearest);
                        slot.stash=stagedPreview;
                        if(prior!=null)io.execute(prior::delete);
                        status=stagedPreview==null?"Frame loaded. Temporary storage unavailable for recovery.":
                            "Frame loaded. Review the capture-time position and camera direction.";
                    };
                }finally{dropCapture(staged);}
            });
        }catch(Exception e){
            if(staged!=null)io.execute(()->dropCapture(staged));
            status=message(e);publish();
        }
    }
    private static AtlasStereo.Image gray(Bitmap image){
        int iw=image.getWidth(),ih=image.getHeight();
        double scale=Math.min(1,128.0/Math.max(iw,ih));
        int w=Math.max(1,(int)Math.round(iw*scale)),h=Math.max(1,(int)Math.round(ih*scale));
        Bitmap small=Bitmap.createScaledBitmap(image,w,h,true);
        int[] pixels=new int[w*h];small.getPixels(pixels,0,w,0,0,w,h);if(small!=image)small.recycle();
        for(int i=0;i<pixels.length;i++){int p=pixels[i];pixels[i]=(77*((p>>16)&255)+150*((p>>8)&255)+29*(p&255))>>8;}
        return new AtlasStereo.Image(w,h,pixels);
    }
    private void checkPair(){
        Slot a=slots[0],b=slots[1];
        if(a.media==null||b.media==null||!a.reviewed||!b.reviewed||!a.frame().equals(b.frame()))
            throw new IllegalArgumentException("Review both level cameras in the same local frame first.");
    }
    private void suggest(){
        checkPair();
        AtlasPatches.View a=slots[0].view(),b=slots[1].view();
        task(()->{
            List<AtlasStereo.Match> corners=AtlasStereo.triangles(gray(a.image),a.pose,gray(b.image),b.pose);
            return ()->{
                if(corners.isEmpty())status="No distinct surface matched. Check camera geometry or mark matching corners manually.";
                else if(a.marks.isEmpty()&&b.marks.isEmpty())apply(corners);
                else{
                    proposed=corners;
                    status="Replace marked corners with the suggested matches?";
                }
            };
        });
    }
    private void apply(List<AtlasStereo.Match> corners){
        slots[0].marks.clear();
        slots[1].marks.clear();
        for(AtlasStereo.Match m:corners){
            slots[0].marks.add(new double[]{m.a.u,m.a.v});
            slots[1].marks.add(new double[]{m.b.u,m.b.v});
        }
        status="Suggested triangles · "+corners.size()/3+". Review matching numbered corners before building the surface.";
    }
    private void savePatch(boolean paired)throws Exception {
        Slot a=slots[0],b=slots[1];
        if(a.media==null)throw new IllegalArgumentException("Select view A first.");
        if(paired)checkPair();
        AtlasPatches.View av=a.view(),bv=paired?b.view():null;
        String key=a.reviewed?a.frame():"unplaced-"+UUID.randomUUID();
        JSONObject receipt=new JSONObject().put("mode",paired?"two-reviewed-views":"assumed-3m-panel").put("viewA",a.receipt());
        if(paired)receipt.put("viewB",b.receipt());
        task(()->{
            File file=AtlasPatches.save(host,key,av,bv,receipt);
            JSONObject mesh=mesh(file);
            return ()->{
                maps=new MapPage();
                geometry=mesh;
                geometryFile=file;
                status=mesh==null?"Observation saved. Local preview unavailable.":
                    "Saved "+(paired?"landmark surface":"provisional panel")+" to the local atlas.";
            };
        });
    }
    // Use committed Workshop vertices directly. Omit private coordinates,
    // recording references and capture receipts from the scene.
    private static JSONObject mesh(File file){
        try{
            JSONObject saved=AtlasPatches.read(file),item=saved.getJSONObject("item");
            JSONArray parts=item.getJSONArray("parts"),triangles=new JSONArray();
            for(int i=0;i<parts.length();i++){
                JSONObject part=parts.getJSONObject(i);
                triangles.put(new JSONObject().put("color",part.getInt("color"))
                    .put("vertices",part.getJSONObject("mesh").getJSONArray("vertices")));
            }
            return new JSONObject().put("title",item.getString("name")).put("triangles",triangles)
                .put("bearingDeg",saved.getJSONObject("receipt").getJSONObject("viewA").optDouble("bearingDeg",0));
        }catch(Exception unavailable){return null;}
    }
    private static final class MapPage {
        final JSONArray items=new JSONArray();
        final Map<String,File> frames=new LinkedHashMap<>();
        int offset;
        boolean more;
    }
    private void listMaps(int offset){
        if(offset<0||offset%PAGE_SIZE!=0)throw new IllegalArgumentException("Invalid map page.");
        task(()->{
            MapPage page=new MapPage();
            page.offset=offset;
            File[] dirs=AtlasPatches.base(host).listFiles(d->d.isDirectory()&&d.getName().matches("[0-9a-f]{24}"));
            if(dirs!=null){
                Arrays.sort(dirs,(a,b)->Long.compare(b.lastModified(),a.lastModified()));
                int seen=0;
                outer: for(File dir:dirs){
                    File[] records=AtlasPatches.list(dir);
                    for(int i=0;i<records.length;i+=AtlasPatches.PER_PAGE){
                        if(seen++<offset)continue;
                        if(page.items.length()==PAGE_SIZE){page.more=true;break outer;}
                        int n=Math.min(records.length-i,AtlasPatches.PER_PAGE);
                        String id=dir.getName()+"-"+(i/AtlasPatches.PER_PAGE);
                        String label=DateFormat.getDateTimeInstance().format(new Date(records[i].lastModified()))+
                            " · "+n+" observation"+(n==1?"":"s")+" · "+dir.getName().substring(0,6);
                        page.frames.put(id,dir);
                        page.items.put(new JSONObject().put("id",id).put("label",label));
                    }
                }
            }
            return ()->{maps=page;status=page.items.length()==0?"Save an observation first.":"Select a local frame and page.";};
        });
    }
    private void export(String id){
        exportFrame=maps.frames.get(id);
        if(exportFrame==null)throw new IllegalArgumentException("Map selection expired.");
        exportPage=Integer.parseInt(id.substring(25));
        host.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json")
            .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_LOCAL_ONLY,true)
            .putExtra(Intent.EXTRA_TITLE,"local-earth-"+exportFrame.getName().substring(0,6)+"-"+(exportPage+1)+".json"),EXPORT);
        request=EXPORT;
    }

    void save(Bundle state){
        Bundle b=new Bundle();
        b.putInt("request",request);b.putInt("target",target);b.putBoolean("video",video);b.putLong("launch",launch);
        if(capture!=null)b.putString("capture",capture.toString());
        if(exportFrame!=null)b.putString("frame",exportFrame.getName());
        b.putInt("page",exportPage);
        // No bitmap, saved mesh, JSON receipt or file I/O in the Activity save
        // callback. A second recreation during restoration keeps the same draft.
        Bundle draft=restoring;
        if(draft==null){
            draft=new Bundle();
            if(geometryFile!=null){
                draft.putString("dir",geometryFile.getParentFile().getName());
                draft.putString("observation",geometryFile.getName());
            }
            for(int i=0;i<slots.length;i++)slots[i].stash(draft,i);
        }
        if(!draft.isEmpty())b.putBundle("draft",draft);
        state.putBundle("atlas",b);
    }
    void restore(Bundle state){
        Bundle b=state==null?null:state.getBundle("atlas");
        if(b!=null){
            request=b.getInt("request");target=b.getInt("target");video=b.getBoolean("video");launch=b.getLong("launch");
            String saved=b.getString("capture");if(saved!=null)capture=Uri.parse(saved);
            String frame=b.getString("frame");
            if(frame!=null&&frame.matches("[0-9a-f]{24}"))exportFrame=new File(AtlasPatches.base(host),frame);
            exportPage=b.getInt("page");
            restoring=b.getBundle("draft");
        }
        Bundle draft=restoring;
        String active=capture==null?null:capture.getLastPathSegment();
        io.execute(()->{
            if(draft!=null){
                Slot[] restored={new Slot(),new Slot()};
                for(int i=0;i<restored.length;i++)restored[i].restore(host,draft,i);
                String dir=draft.getString("dir",""),name=draft.getString("observation","");
                File file=dir.matches("[0-9a-f]{24}")&&name.matches("[0-9]{19}-obs-[0-9a-f-]{36}\\.json")?
                    new File(new File(AtlasPatches.base(host),dir),name):null;
                JSONObject mesh=file==null?null:mesh(file);
                host.runOnUiThread(()->{
                    if(destroyed)return;
                    slots=restored;
                    geometryFile=file;
                    geometry=mesh;
                    restoring=null;
                    if(INTRO.equals(status)&&slots[0].media!=null)status="Review the loaded views before saving.";
                    publish();
                });
            }
            cleanStaging(active,draft);
        });
    }
    private void cleanStaging(String active,Bundle draft){
        // Never expire a draft still attached to the restored activity.
        File[] orphaned=AtlasCaptureProvider.directory(host).listFiles();
        if(orphaned!=null)for(File f:orphaned)
            if(f.isFile()&&System.currentTimeMillis()-f.lastModified()>86400000L
                &&!f.getName().equals(active)&&(draft==null||
                (!f.getName().equals(draft.getString("preview0"))&&!f.getName().equals(draft.getString("preview1")))))f.delete();
    }
    private static final class Slot {
        final Map<String,String> fields=new LinkedHashMap<>();
        final List<double[]> marks=new ArrayList<>();
        volatile Preview preview;
        AtlasMedia media;
        JSONObject matched;
        boolean reviewed;
        File stash;
        Slot(){clear();}
        void clear(){
            preview=null;media=null;matched=null;reviewed=false;marks.clear();
            stash=null;
            for(String key:new String[]{"frame","east","north","radius","bearing"})fields.put(key,"");
            fields.put("height","1.55");fields.put("fov","65");
        }
        void accept(AtlasMedia m,JSONObject candidate){
            String height=fields.get("height"),fov=fields.get("fov");
            clear();
            fields.put("height",height);fields.put("fov",fov);
            media=m;matched=candidate;preview=new Preview(m.image);
            if(candidate!=null){
                fields.put("frame",candidate.optString("sessionId",""));
                fields.put("east",candidate.optString("eastM",""));
                fields.put("north",candidate.optString("northM",""));
                if(!candidate.isNull("uncertaintyM"))fields.put("radius",candidate.optString("uncertaintyM",""));
            }
        }
        String frame(){return fields.get("frame").trim();}
        JSONArray points()throws JSONException {
            JSONArray points=new JSONArray();
            for(double[] p:marks)points.put(new JSONArray(p));
            return points;
        }
        JSONObject snapshot()throws JSONException {
            if(media==null||preview==null)return new JSONObject();
            String time=media.captureTime>0?DateFormat.getDateTimeInstance().format(new Date(media.captureTime))+" · ":"";
            return new JSONObject().put("id",preview.id).put("width",media.image.getWidth()).put("height",media.image.getHeight())
                .put("fields",new JSONObject(fields)).put("reviewed",reviewed).put("marks",points())
                .put("details",time+media.timeSource+(matched==null?" · unplaced":" · trace candidate"));
        }
        double number(String key,double min,double max,String name){
            try{
                double n=Double.parseDouble(fields.get(key));
                if(Double.isFinite(n)&&n>=min&&n<=max)return n;
            }catch(NumberFormatException ignored){}
            throw new IllegalArgumentException("Enter "+name+" between "+min+" and "+max+".");
        }
        AtlasPatches.View view(){
            if(reviewed&&frame().isEmpty())throw new IllegalArgumentException("Enter a common local frame or recorder session.");
            double uncertainty=!reviewed||fields.get("radius").trim().isEmpty()?Double.POSITIVE_INFINITY:
                number("radius",0,100000,"horizontal uncertainty");
            return new AtlasPatches.View(media.image,new AtlasGeometry.Pose(reviewed?number("east",-1000000,1000000,"east"):0,
                reviewed?number("north",-1000000,1000000,"north"):0,number("height",-1000,1000,"lens height"),
                reviewed?number("bearing",0,360,"camera bearing"):0,number("fov",10,150,"horizontal field of view"),
                media.image.getWidth(),media.image.getHeight(),uncertainty),new ArrayList<>(marks));
        }
        JSONObject receipt()throws JSONException{
            JSONObject r=new JSONObject().put("captureEpochMs",media.captureTime==0?JSONObject.NULL:media.captureTime)
                .put("timeSource",media.timeSource).put("traceCandidate",matched==null?JSONObject.NULL:matched)
                .put("poseReviewed",reviewed).put("fieldOfViewDeg",fields.get("fov"))
                .put("lensHeightM",fields.get("height")).put("normalizedCorners",points());
            if(reviewed)r.put("frame",frame()).put("eastM",fields.get("east")).put("northM",fields.get("north"))
                .put("bearingDeg",fields.get("bearing")).put("radiusM",fields.get("radius"));
            return r;
        }
        static File persist(MainActivity host,Bitmap image){
            File dir=AtlasCaptureProvider.directory(host);
            if(!dir.isDirectory()&&!dir.mkdirs())return null;
            File file=new File(dir,UUID.randomUUID()+".preview");
            try(FileOutputStream out=new FileOutputStream(file)){
                if(image.compress(Bitmap.CompressFormat.PNG,100,out))return file;
            }catch(Exception ignored){}
            file.delete();
            return null;
        }
        void stash(Bundle b,int i){
            if(media==null||stash==null)return;
            b.putString("preview"+i,stash.getName());
            b.putLong("time"+i,media.captureTime);
            b.putString("basis"+i,media.timeSource);
            if(matched!=null)b.putString("matched"+i,matched.toString());
            b.putBoolean("reviewed"+i,reviewed);
            for(Map.Entry<String,String> field:fields.entrySet())b.putString(field.getKey()+i,field.getValue());
            double[] points=new double[2*marks.size()];
            for(int n=0;n<marks.size();n++){
                points[n*2]=marks.get(n)[0];points[n*2+1]=marks.get(n)[1];
            }
            b.putDoubleArray("marks"+i,points);
        }
        void restore(MainActivity host,Bundle b,int i){
            String name=b.getString("preview"+i);
            if(name==null||!name.matches("[a-f0-9-]{36}\\.preview"))return;
            File f=new File(AtlasCaptureProvider.directory(host),name);
            try{
                Bitmap image=BitmapFactory.decodeFile(f.getPath());if(image==null)return;
                String match=b.getString("matched"+i);
                accept(new AtlasMedia(image,b.getLong("time"+i),b.getString("basis"+i)),
                    match==null?null:new JSONObject(match));
                for(String key:fields.keySet())fields.put(key,b.getString(key+i,fields.get(key)));
                reviewed=b.getBoolean("reviewed"+i);
                double[] pts=b.getDoubleArray("marks"+i);
                if(pts!=null)for(int n=0;n+1<pts.length && n<96;n+=2)marks.add(new double[]{pts[n],pts[n+1]});
                stash=f;
            }catch(Exception ignored){clear();f.delete();}
        }
    }
}
