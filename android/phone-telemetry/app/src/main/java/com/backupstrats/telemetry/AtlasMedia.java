package com.backupstrats.telemetry;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.media.ExifInterface;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.Locale;
import java.util.TimeZone;

final class AtlasMedia {
    final Bitmap image;
    final long captureTime;
    final String timeSource;
    AtlasMedia(Bitmap image, long captureTime, String timeSource) {
        this.image=image; this.captureTime=captureTime; this.timeSource=timeSource;
    }
    static long parse(String value, String pattern, boolean utc) {
        if(value==null) return 0;
        try {
            SimpleDateFormat fmt=new SimpleDateFormat(pattern,Locale.ROOT);
            fmt.setLenient(false);
            if(utc) fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
            return fmt.parse(value).getTime();
        } catch(Exception e) { return 0; }
    }
    static AtlasMedia read(Context c, Uri uri, boolean video, long launch, long end) throws Exception {
        Bitmap image;
        long stamp=0;
        String basis="";
        if(video) {
            MediaMetadataRetriever m=new MediaMetadataRetriever();
            try {
                m.setDataSource(c,uri);
                String date=m.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DATE);
                // Many cameras write a UTC movie creation timestamp. Show its provenance for review.
                if(date!=null && date.endsWith("Z")) {
                    stamp=parse(date,"yyyyMMdd'T'HHmmss.SSS'Z'",true);
                    if(stamp==0) stamp=parse(date,"yyyyMMdd'T'HHmmss'Z'",true);
                }
                basis="movie creation time (first keyframe)";
                int w=Integer.parseInt(m.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
                int h=Integer.parseInt(m.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
                double scale=Math.min(1,480.0/Math.max(w,h));
                image=m.getScaledFrameAtTime(0,MediaMetadataRetriever.OPTION_CLOSEST_SYNC,
                        Math.max(1,(int)(w*scale)),Math.max(1,(int)(h*scale)));
            } finally { m.release(); }
        } else {
            image=ImageDecoder.decodeBitmap(ImageDecoder.createSource(c.getContentResolver(),uri),
                    (decoder,info,source)->{
                int w=info.getSize().getWidth(), h=info.getSize().getHeight();
                double scale=Math.min(1,480.0/Math.max(w,h));
                decoder.setTargetSize(Math.max(1,(int)(w*scale)),Math.max(1,(int)(h*scale)));
                decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            });
            try(InputStream stream=c.getContentResolver().openInputStream(uri)) {
                ExifInterface exif=new ExifInterface(stream);
                String date=exif.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL);
                String offset=exif.getAttribute("OffsetTimeOriginal");
                if(offset!=null) {
                    stamp=parse(date+offset,"yyyy:MM:dd HH:mm:ssXXX",false);
                    basis="photo capture time with offset";
                } else {
                    stamp=parse(date,"yyyy:MM:dd HH:mm:ss",false);
                    basis="photo capture time (phone time zone assumed)";
                }
            } catch(Exception ignored) { /* The image remains usable without a capture time. */ }
        }
        if(image==null || image.getWidth()<2 || image.getHeight()<2) throw new IllegalArgumentException("No frame could be decoded");
        if(launch>0 && (stamp<launch-2000 || stamp>end+2000)) {
            stamp=0;
            if(end>=launch && end-launch<=10000) {
                stamp=launch+(end-launch)/2;
                basis="midpoint of camera-open interval";
            }
        }
        return new AtlasMedia(image,stamp,stamp==0 ? "capture time unavailable" : basis);
    }
}
