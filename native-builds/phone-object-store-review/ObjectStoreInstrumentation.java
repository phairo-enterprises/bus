package com.backupstrats.telemetry;
import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.os.Build;
import android.os.Bundle;
import android.os.Process;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

public final class ObjectStoreInstrumentation extends Instrumentation {
    private static final String PIN="16051ecf3787303fb2862e6118e2e05e6ab59158b2dd6c704288092079e5f5de";
    private String phase; private int checks;
    @Override public void onCreate(Bundle args){super.onCreate(args);phase=args.getString("phase","");start();}
    private void check(boolean pass,String name){if(!pass)throw new AssertionError(name);checks++;}
    interface Attempt{void run()throws Exception;}
    private void rejects(Attempt a,String name)throws Exception{try{a.run();throw new AssertionError(name+" accepted");}catch(IOException expected){checks++;}}
    private byte[] asset(String name)throws IOException{
        try(InputStream in=getContext().getAssets().open("max-object-review/"+name);ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[8192];for(int n;(n=in.read(buf))!=-1;){if(n==0)throw new IOException("non-progressing asset");out.write(buf,0,n);}return out.toByteArray();
        }
    }
    private List<String> lines(String file)throws IOException{return Arrays.asList(new String(asset(file),StandardCharsets.UTF_8).split("\n"));}
    @Override public void onStart(){
        Bundle result=new Bundle();
        try{
            Context target=getTargetContext();ApplicationInfo info=target.getApplicationInfo();
            check("com.backupstrats.telemetry".equals(target.getPackageName())&&(info.flags&ApplicationInfo.FLAG_DEBUGGABLE)!=0&&info.targetSdkVersion==35&&("ranchu".equals(Build.HARDWARE)||"goldfish".equals(Build.HARDWARE)),"disposable emulator guard");
            check("seed".equals(phase)||"reopen".equals(phase),"explicit phase");
            byte[] raw=asset("manifest.json");
            var manifest=VersionedObjectStore.verifyManifest(raw,PIN,raw.length,64);
            Map<String,String> expected=new TreeMap<>(),observed=new TreeMap<>();
            for(String line:lines("public-index.tsv")){String[] a=line.split("\t");check(a.length==3&&expected.put(a[0],a[1]+"\t"+a[2])==null,"independent index row");}
            for(var e:manifest.entries())observed.put(e.path,e.hash+"\t"+e.bytes);
            check(expected.size()==837&&expected.equals(observed),"exact public TextMe index");
            byte[] wrong=raw.clone();wrong[0]^=1;
            rejects(()->VersionedObjectStore.verifyManifest(wrong,PIN,raw.length,64),"bad manifest");
            Path root=target.getNoBackupFilesDir().toPath().resolve("max-object-review-60");
            if("seed".equals(phase))Files.createDirectory(root);else check(Files.isDirectory(root),"existing app-private root");
            var store=new VersionedObjectStore(root,0); // disposable assets only, not a production reserve.
            store.retainManifest(manifest);
            check(store.available(manifest).size()==("seed".equals(phase)?0:10),"actual starting inventory");
            long total=0;List<VersionedObjectStore.Entry> retained=new ArrayList<>();
            for(String line:lines("inventory.tsv")){
                String[] row=line.split("\t");check(row.length==3,"inventory receipt");
                var e=manifest.entry(row[2]);check(e.hash.equals(row[0])&&e.bytes==Long.parseLong(row[1]),"expected manifest identity");
                byte[] bytes=asset("objects/"+e.hash);check(bytes.length==e.bytes&&VersionedObjectStore.sha(bytes).equals(e.hash),"exact checkout bytes");
                if("seed".equals(phase)){
                    byte[] tampered=bytes.clone();tampered[0]^=1;
                    rejects(()->store.retain(manifest,e.path,e.hash,e.bytes,new ByteArrayInputStream(tampered)),"corrupted incoming object");
                    check(!store.retain(manifest,e.path,e.hash,e.bytes,new ByteArrayInputStream(bytes)).alreadyRetained,"new actual object");
                }else check(store.retain(manifest,e.path,e.hash,e.bytes,new InputStream(){public int read()throws IOException{throw new IOException("duplicate consumed");}}).alreadyRetained,"reopen duplicate no input");
                try(var snap=store.openSnapshot(manifest,e.path,e.hash,e.bytes);ByteArrayOutputStream out=new ByteArrayOutputStream()){
                    byte[] b=new byte[8192];for(int n;(n=snap.bytes.read(b))!=-1;)out.write(b,0,n);check(Arrays.equals(out.toByteArray(),bytes),"exact held snapshot");
                }
                retained.add(e);total+=e.bytes;
            }
            check(retained.size()==10&&total==73333&&store.available(manifest).size()==10,"actual 10 source objects 73333 bytes");
            var reserveProbe=new VersionedObjectStore(root,Long.MAX_VALUE);
            var first=retained.get(0);
            rejects(()->reserveProbe.openSnapshot(manifest,first.path,first.hash,first.bytes),"explicit storage reserve still enforced");
            if("reopen".equals(phase)){
                var e=retained.get(0);byte[] good=asset("objects/"+e.hash);byte[] bad=good.clone();bad[0]^=1;
                Path original=root.resolve(PIN).resolve("objects").resolve(e.hash);
                try(var snap=store.openSnapshot(manifest,e.path,e.hash,e.bytes);ByteArrayOutputStream out=new ByteArrayOutputStream()){
                    Files.write(original,bad,StandardOpenOption.TRUNCATE_EXISTING);
                    byte[] buf=new byte[8192];for(int n;(n=snap.bytes.read(buf))!=-1;)out.write(buf,0,n);check(Arrays.equals(out.toByteArray(),good),"held snapshot unaffected by changed source");
                }
                check(store.available(manifest).size()==9,"corrupt object excluded");
                rejects(()->store.openSnapshot(manifest,e.path,e.hash,e.bytes),"corrupt snapshot");
                rejects(()->store.retain(manifest,e.path,e.hash,e.bytes,new ByteArrayInputStream(good)),"corrupt object cannot be silently overwritten");
                check(Arrays.equals(Files.readAllBytes(original),bad),"corrupt evidence remains");
            }
            result.putString("status","actual_object_store_"+phase+"_passed");
            result.putString("pid",Integer.toString(Process.myPid()));result.putString("checks",Integer.toString(checks));
            result.putString("object_count","10");result.putString("object_bytes","73333");result.putString("manifest",PIN);
            finish(Activity.RESULT_OK,result);
        }catch(Throwable t){result.putString("status","actual_object_store_failed");result.putString("phase",phase);result.putString("failure",t.getClass().getSimpleName()+": "+String.valueOf(t.getMessage()));finish(Activity.RESULT_CANCELED,result);}
    }
}
