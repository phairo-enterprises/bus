package com.backupstrats.telemetry;

import android.content.Context;
import android.net.Network;
import android.content.pm.*;
import android.os.SystemClock;
import android.util.Log;
import org.json.*;
import javax.net.ssl.HttpsURLConnection;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.regex.*;
import java.util.zip.*;

/**
 * Public MAX releases carry the same sites as native installs. The APK is
 * only a signed container here. No classes, resources or native libraries
 * from a download are loaded. Every running game keeps one open snapshot.
 */
final class EngineStore {
    private static final String REPO="https://github.com/phairo-enterprises/bus/releases/download/";
    private static final String FEED="https://api.github.com/repos/phairo-enterprises/bus/releases?per_page=20";
    private static final String PIN="7431ce99aebc72ca35391c75ecb25053c7feb2538a32b9428cf965e8d5dd9e2d";
    private static final int LIMIT=64*1024*1024;
    private static long retryAt;
    private static boolean checking;
    private static File selected(Context c){return new File(c.getNoBackupFilesDir(),"max-current.apk");}

    static byte[] bytes(ZipFile archive,String name,int limit) throws IOException {
        ZipEntry entry=archive.getEntry(name);
        if(entry==null||entry.getSize()<0||entry.getSize()>limit)throw new IOException("Missing or oversized MAX asset");
        try(InputStream in=archive.getInputStream(entry);ByteArrayOutputStream out=new ByteArrayOutputStream()){
            transfer(in,out,limit);
            if(out.size()!=entry.getSize())throw new IOException("Incomplete asset");
            return out.toByteArray();
        }
    }
    private static long revision(ZipFile zip)throws IOException{
        String text=new String(bytes(zip,"assets/max-revision.txt",20),StandardCharsets.US_ASCII);
        if(!text.matches("[0-9]{1,16}"))throw new IOException("Invalid revision");
        return Long.parseLong(text);
    }
    private static String hex(byte[] data){
        StringBuilder result=new StringBuilder();
        for(byte b:data)result.append(String.format(Locale.ROOT,"%02x",b&255));
        return result.toString();
    }
    private static boolean signed(PackageInfo info)throws Exception{
        if(info==null||info.signingInfo==null)return false;
        Signature[] signers=info.signingInfo.getApkContentsSigners();
        return signers.length==1&&PIN.equals(hex(MessageDigest.getInstance("SHA-256").digest(signers[0].toByteArray())));
    }
    private static boolean compatible(Context c,File f)throws Exception{
        PackageManager pm=c.getPackageManager();
        PackageInfo installed=pm.getPackageInfo(c.getPackageName(),PackageManager.GET_SIGNING_CERTIFICATES);
        PackageInfo candidate=pm.getPackageArchiveInfo(f.getPath(),PackageManager.GET_SIGNING_CERTIFICATES);
        return signed(installed)&&signed(candidate)&&installed.packageName.equals(candidate.packageName)
            &&installed.getLongVersionCode()==candidate.getLongVersionCode();
    }
    static ZipFile open(Context c){
        try{
            ZipFile original=new ZipFile(c.getApplicationInfo().sourceDir);
            File file=selected(c);
            if(file.isFile()){
                ZipFile newer=null;
                try {
                    if(compatible(c,file)){
                        newer=new ZipFile(file);
                        if(revision(newer)>revision(original)){
                            original.close();
                            return newer;
                        }
                    }
                }catch(Exception ignored){/* Embedded game remains available. */}
                if(newer!=null)newer.close();
            }
            return original;
        }catch(IOException ex){throw new IllegalStateException("Installed MAX archive unavailable",ex);}
    }
    static synchronized void check(Context app,Network internet){
        if(checking||SystemClock.elapsedRealtime()<retryAt)return;
        checking=true;
        Thread worker=new Thread(()->{
            boolean success=false;
            try {sync(app,internet);success=true;}
            catch(Exception failed){Log.i("MAX","Offline game retained: "+failed.getClass().getSimpleName());}
            finally{synchronized(EngineStore.class){
                retryAt=SystemClock.elapsedRealtime()+(success?300000:30000);
                checking=false;
            }}
        },"MAX release check");
        worker.setPriority(Thread.MIN_PRIORITY);
        worker.start();
    }
    private static void transfer(InputStream in,OutputStream out,int max)throws IOException{
        byte[] buffer=new byte[32768];int count;
        while((count=in.read(buffer))!=-1){
            if(count>max)throw new IOException("Release exceeds size limit");
            max-=count;out.write(buffer,0,count);
        }
    }
    private static void fetch(Network internet,String url,OutputStream out,int max)throws IOException{
        URL target=new URL(url);
        for(int redirects=0;redirects<4;redirects++){
            String host=target.getHost();
            if(!"https".equals(target.getProtocol())||target.getUserInfo()!=null||target.getPort()!=-1
                ||!("api.github.com".equals(host)||"github.com".equals(host)||"release-assets.githubusercontent.com".equals(host)
                    ||"objects.githubusercontent.com".equals(host)))throw new IOException("Untrusted release host");
            HttpsURLConnection conn=(HttpsURLConnection)internet.openConnection(target);
            conn.setConnectTimeout(10000);conn.setReadTimeout(18000);
            conn.setUseCaches(false);conn.setInstanceFollowRedirects(false);
            conn.setRequestProperty("User-Agent","BackupStrats-MAX-Android");
            try{
                int response=conn.getResponseCode();
                if(response>=300&&response<400){target=new URL(target,conn.getHeaderField("Location"));continue;}
                if(response!=200)throw new IOException("Release temporarily unavailable");
                try(InputStream in=conn.getInputStream()){transfer(in,out,max);}
                return;
            }finally{conn.disconnect();}
        }
        throw new IOException("Invalid release redirect");
    }
    static void verifySite(ZipFile site)throws Exception{
        final String prefix="assets/max/";
        byte[] manifest=bytes(site,prefix+"map-stream-manifest.json",2*1024*1024);
        MessageDigest sha=MessageDigest.getInstance("SHA-256");
        String marker=new String(bytes(site,prefix+"map-stream-version.js",4096),StandardCharsets.UTF_8);
        if(!marker.contains("version=\""+hex(sha.digest(manifest))+"\""))throw new IOException("Mismatched site");
        JSONObject files=new JSONObject(new String(manifest,StandardCharsets.UTF_8)).getJSONObject("files");
        for(String name:new String[]{"/index.html","/plate/plate-ui.js","/plate/android-recorder.js",
                "/plate/android-world.js","/plate/android-atlas.js","/plate/live-car.js","/plate/comma-input.js"})files.getJSONObject(name);
        long total=0;
        for(Iterator<String> names=files.keys();names.hasNext();){
            String name=names.next();
            if(!name.startsWith("/")||name.contains(".."))throw new IOException("Invalid release path");
            JSONObject row=files.getJSONObject(name);
            byte[] data=bytes(site,prefix+name.substring(1),16*1024*1024);
            total+=data.length;
            String digest="sha256-"+Base64.getEncoder().encodeToString(sha.digest(data));
            if(total>LIMIT||row.getLong("bytes")!=data.length||!digest.equals(row.getString("integrity")))
                throw new IOException("Invalid MAX content");
        }
    }
    private static void sync(Context c,Network internet)throws Exception{
        PackageInfo app=c.getPackageManager().getPackageInfo(c.getPackageName(),PackageManager.GET_SIGNING_CERTIFICATES);
        if(!signed(app))return;
        long best;
        try(ZipFile running=open(c)){best=revision(running);}
        Pattern pattern=Pattern.compile("MAX-Android-"+app.getLongVersionCode()+"-([0-9]{1,16})\\.apk");
        ByteArrayOutputStream feed=new ByteArrayOutputStream();
        fetch(internet,FEED,feed,2*1024*1024);
        JSONArray releases=new JSONArray(feed.toString("UTF-8"));
        String link=null,digest=null;
        int size=0;
        for(int i=0;i<releases.length();i++){
            JSONObject release=releases.getJSONObject(i);
            String tag=release.optString("tag_name");
            if(release.optBoolean("draft")||!tag.matches("android-traversal-[a-f0-9]{40}"))continue;
            JSONArray assets=release.getJSONArray("assets");
            for(int j=0;j<assets.length();j++){
                JSONObject a=assets.getJSONObject(j);
                Matcher m=pattern.matcher(a.getString("name"));
                if(!m.matches()||!"uploaded".equals(a.optString("state")))continue;
                long serial=Long.parseLong(m.group(1));
                if(serial<=best||!a.optString("digest").matches("sha256:[a-f0-9]{64}"))continue;
                best=serial;link=REPO+tag+"/"+a.getString("name");
                digest=a.getString("digest");size=a.getInt("size");
            }
        }
        if(link==null||size<1||size>LIMIT)return;
        File staged=new File(c.getNoBackupFilesDir(),"max-incoming.apk");
        try {
            MessageDigest hash=MessageDigest.getInstance("SHA-256");
            try(FileOutputStream f=new FileOutputStream(staged);java.security.DigestOutputStream stream=new java.security.DigestOutputStream(f,hash)){
                fetch(internet,link,stream,size);stream.flush();f.getFD().sync();
            }
            if(staged.length()!=size||!digest.equals("sha256:"+hex(hash.digest()))||!compatible(c,staged))
                throw new IOException("Release verification failed");
            try(ZipFile apk=new ZipFile(staged)){
                if(revision(apk)!=best)throw new IOException("Incorrect release sequence");
                verifySite(apk);
            }
            Files.move(staged.toPath(),selected(c).toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
        }finally{Files.deleteIfExists(staged.toPath());}
    }
}
