package com.backupstrats.telemetry;

import android.content.Context;
import android.graphics.Bitmap;
import android.util.AtomicFile;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

final class AtlasPatches {
    static final int PER_PAGE=10;
    static final class View {
        final Bitmap image;
        final AtlasGeometry.Pose pose;
        final List<double[]> marks;
        View(Bitmap image, AtlasGeometry.Pose pose, List<double[]> marks) {
            this.image=image; this.pose=pose; this.marks=marks;
        }
    }
    static JSONObject transform(int x,int z) throws Exception {
        return new JSONObject().put("x",x).put("y",0).put("z",z).put("turn",0);
    }
    static int color(Bitmap b,double u,double v) {
        int x=Math.min(b.getWidth()-1,Math.max(0,(int)(u*b.getWidth())));
        int y=Math.min(b.getHeight()-1,Math.max(0,(int)(v*b.getHeight())));
        return b.getPixel(x,y)&0xffffff;
    }
    static void triangle(JSONArray parts,int[] a,int[] b,int[] c,int rgb) throws Exception {
        if(!AtlasGeometry.triangle(a,b,c))return;
        JSONArray verts=new JSONArray().put(new JSONArray(a)).put(new JSONArray(b)).put(new JSONArray(c));
        JSONObject mesh=new JSONObject().put("vertices",verts)
                .put("faces",new JSONArray().put(new JSONArray(new int[]{0,1,2})));
        parts.put(transform(0,0).put("asset","shape/mesh").put("mesh",mesh).put("color",rgb));
    }
    static JSONArray panel(View a) throws Exception {
        JSONArray parts=new JSONArray();
        for(int y=0;y<5;y++)for(int x=0;x<8;x++) {
            double l=x/8.0,r=(x+1)/8.0,t=y/5.0,b=(y+1)/5.0;
            int[] lt=panelVertex(a,l,t),rt=panelVertex(a,r,t),lb=panelVertex(a,l,b),rb=panelVertex(a,r,b);
            triangle(parts,lt,lb,rt,color(a.image,(l*2+r)/3,(t*2+b)/3));
            triangle(parts,rb,rt,lb,color(a.image,(l+2*r)/3,(t+2*b)/3));
        }
        return parts;
    }
    static int[] panelVertex(View a,double u,double v) {
        return AtlasGeometry.toPlate(a.pose.at(a.pose.ray(u,v),AtlasGeometry.PANEL_DEPTH),a.pose);
    }
    static JSONArray measured(View a,View b) throws Exception {
        if(a.marks.size()!=b.marks.size() || a.marks.size()<3 || a.marks.size()%3!=0)
            throw new IllegalArgumentException("Mark three matching corners in order on each view for every triangle");
        JSONArray parts=new JSONArray();
        for(int i=0;i<a.marks.size();i+=3) {
            int[][] pts=new int[3][];
            double cu=0,cv=0;
            for(int k=0;k<3;k++){
                double[] p=a.marks.get(i+k), q=b.marks.get(i+k);
                double[] world=AtlasGeometry.triangulate(a.pose,p[0],p[1],b.pose,q[0],q[1]);
                if(world==null)throw new IllegalArgumentException("Corner "+(i+k+1)+" has insufficient baseline, inconsistent views or uncertain camera origins");
                pts[k]=AtlasGeometry.toPlate(world,a.pose);cu+=p[0];cv+=p[1];
            }
            if(!AtlasGeometry.triangle(pts[0],pts[1],pts[2])) throw new IllegalArgumentException("Triangle corners coincide or lie on one line");
            triangle(parts,pts[0],pts[1],pts[2],color(a.image,cu/3,cv/3));
        }
        return parts;
    }
    static File base(Context c) { return new File(c.getNoBackupFilesDir(),"earth-atlas"); }
    static String frameId(String session) throws Exception {
        byte[] bytes=MessageDigest.getInstance("SHA-256").digest(session.getBytes(StandardCharsets.UTF_8));
        StringBuilder s=new StringBuilder();
        for(int i=0;i<12;i++) s.append(String.format(Locale.ROOT,"%02x",bytes[i]&255));
        return s.toString();
    }
    static synchronized File save(Context c,String frame,View a,View b,JSONObject receipt) throws Exception {
        JSONArray parts=b==null ? panel(a) : measured(a,b);
        if(parts.length()==0) throw new IllegalArgumentException("View is too narrow to produce a triangle");
        String id="obs-"+UUID.randomUUID();
        String title=b==null?"Provisional image panel":"Two-view landmark surface";
        JSONObject item=new JSONObject().put("id",id).put("name",title).put("parts",parts);
        long x=Math.round(a.pose.east*29), z=Math.round(-a.pose.north*29);
        if(Math.abs(x)>(1<<25)||Math.abs(z)>(1<<25)) throw new IllegalArgumentException("Observation exceeds Workshop coordinate range");
        JSONObject position=transform((int)x,(int)z).put("id","p-"+id).put("item",id);
        File dir=new File(base(c),frameId(frame));
        if(!dir.isDirectory()&&!dir.mkdirs()) throw new IOException("Atlas storage unavailable");
        // Workshop recognizes a longer export as an extension of the previous page. Keep
        // append order even if Android adjusts wall time between two captures.
        File[] prior=list(dir);
        long ordinal=prior.length==0?1:Long.parseLong(prior[prior.length-1].getName().split("-",2)[0])+1;
        File file=new File(dir,String.format(Locale.ROOT,"%019d-%s.json",ordinal,id));
        JSONObject privateRecord=new JSONObject().put("receipt",receipt).put("item",item).put("placement",position);
        AtomicFile record=new AtomicFile(file);
        FileOutputStream out=record.startWrite();
        try {
            out.write(privateRecord.toString().getBytes(StandardCharsets.UTF_8));record.finishWrite(out);
        } catch(Exception e){record.failWrite(out);throw e;}
        return file;
    }
    static File[] list(File dir) {
        File[] files=dir.listFiles((d,n)->n.endsWith(".json"));if(files==null)return new File[0];
        Arrays.sort(files);return files;
    }
    static JSONObject read(File f) throws Exception {
        return new JSONObject(new String(new AtomicFile(f).readFully(),StandardCharsets.UTF_8));
    }
    static byte[] workshop(File dir,int page) throws Exception {
        File[] files=list(dir);int start=page*PER_PAGE;
        if(start<0||start>=files.length)throw new IOException("Atlas page unavailable");
        JSONArray items=new JSONArray(),placements=new JSONArray();
        for(int i=start;i<Math.min(start+PER_PAGE,files.length);i++){
            JSONObject obj=read(files[i]);items.put(obj.getJSONObject("item"));placements.put(obj.getJSONObject("placement"));
        }
        // Private capture times, fingerprints and trace references stay outside the editable map.
        return new JSONObject().put("schema",1).put("id","earth-"+dir.getName()+"-"+page)
                .put("name","Local Earth observations "+(page+1)).put("items",items)
                .put("placements",placements).toString().getBytes(StandardCharsets.UTF_8);
    }
}
