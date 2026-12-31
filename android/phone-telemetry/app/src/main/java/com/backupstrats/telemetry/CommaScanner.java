package com.backupstrats.telemetry;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import java.util.*;
import java.util.function.Consumer;

/** User-initiated Join Wi-Fi capture. MAX only requests memory output and decodes locally. */
final class CommaScanner {
    static final int CAPTURE=73;
    private static final int GRANTS=Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION;
    private static volatile Slot current;
    private Slot active;
    private Consumer<CommaJoin> callback;

    static final class Slot {
        final Uri target;
        final HandlerThread worker=new HandlerThread("MAX local QR");
        final Handler handler;
        final CommaScanProvider.Buffer buffer=new CommaScanProvider.Buffer();
        Slot(String app){
            target=new Uri.Builder().scheme("content").authority(app+".comma.scan")
                    .appendPath(UUID.randomUUID()+".jpg").build();
            worker.start();handler=new Handler(worker.getLooper());
        }
    }

    static Slot find(Uri uri){
        Slot scan=current;
        return scan!=null && scan.target.equals(uri)?scan:null;
    }
    void start(Activity activity,Consumer<CommaJoin> done){
        if(current!=null)throw new IllegalStateException("Scan active");
        Intent camera=new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
        // Android 11 and later restrict this implicit action to system cameras.
        if(Build.VERSION.SDK_INT<30){
            ResolveInfo chosen=activity.getPackageManager().resolveActivity(camera,0);
            if(chosen==null || (chosen.activityInfo.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM)==0)
                throw new IllegalStateException("System camera unavailable");
            camera.setClassName(chosen.activityInfo.packageName,chosen.activityInfo.name);
        }
        Slot scan=new Slot(activity.getPackageName());
        callback=done;
        current=active=scan;
        try{
            camera.putExtra(MediaStore.EXTRA_OUTPUT,scan.target).addFlags(GRANTS);
            camera.setClipData(ClipData.newRawUri("MAX",scan.target));
            activity.startActivityForResult(camera,CAPTURE);
        }catch(RuntimeException unavailable){cancel(activity);throw unavailable;}
    }
    void cancel(Activity activity){finish(activity,Activity.RESULT_CANCELED);}
    void finish(Activity activity,int result){
        Slot scan=active;
        if(scan==null || scan!=current)return;
        Consumer<CommaJoin> done=callback;
        callback=null;active=current=null;
        try{activity.revokeUriPermission(scan.target,GRANTS);}catch(SecurityException ignored){}
        scan.handler.post(()->{
            int size=(int)scan.buffer.onGetSize();
            byte[] bytes=scan.buffer.take();
            CommaJoin pair=null;
            try{
                if(result==Activity.RESULT_OK && size>0)pair=read(bytes,size);
            }catch(ReaderException|RuntimeException invalid){/* Return to the existing pairing action. */}
            finally{
                Arrays.fill(bytes,(byte)0);
                scan.worker.quitSafely();
            }
            CommaJoin answer=pair;
            activity.runOnUiThread(()->done.accept(answer));
        });
    }
    private static CommaJoin read(byte[] jpeg,int length)throws ReaderException{
        BitmapFactory.Options options=new BitmapFactory.Options();
        options.inJustDecodeBounds=true;
        BitmapFactory.decodeByteArray(jpeg,0,length,options);
        if(options.outWidth<1 || options.outHeight<1 || options.outWidth>32768 || options.outHeight>32768)return null;
        options.inSampleSize=1;
        while(Math.max(options.outWidth,options.outHeight)/options.inSampleSize>1800)options.inSampleSize*=2;
        options.inJustDecodeBounds=false;
        Bitmap image=BitmapFactory.decodeByteArray(jpeg,0,length,options);
        if(image==null)return null;
        int width=image.getWidth(),height=image.getHeight();
        int[] pixels=new int[width*height];
        try{
            image.getPixels(pixels,0,width,0,0,width,height);
            RGBLuminanceSource source=new RGBLuminanceSource(width,height,pixels);
            Result result=new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(source)),
                Collections.singletonMap(DecodeHintType.TRY_HARDER,Boolean.TRUE));
            return CommaJoin.parse(result.getText());
        }finally{
            image.recycle();Arrays.fill(pixels,0);
        }
    }
}
