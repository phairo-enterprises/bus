package com.backupstrats.telemetry;

import android.content.*;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.*;
import android.os.storage.StorageManager;
import android.provider.OpenableColumns;
import android.system.ErrnoException;
import android.system.OsConstants;
import java.io.*;
import java.util.Arrays;

/** One opaque, short-lived camera grant backed entirely by memory. No media or file path. */
public final class CommaScanProvider extends ContentProvider {
    static final class Buffer extends ProxyFileDescriptorCallback {
        private static final int LIMIT=16*1024*1024;
        private byte[] data=new byte[0];
        private int length;
        @Override public synchronized long onGetSize(){return length;}
        @Override public synchronized int onWrite(long offset,int count,byte[] bytes)throws ErrnoException{
            if(data==null || offset<0 || offset>LIMIT || count<0 || count>LIMIT-offset)
                throw new ErrnoException("scan",OsConstants.ENOSPC);
            int end=(int)offset+count;
            if(end>data.length){
                byte[] next=Arrays.copyOf(data,Math.min(LIMIT,Math.max(end,Math.max(65536,data.length*2))));
                Arrays.fill(data,(byte)0);
                data=next;
            }
            System.arraycopy(bytes,0,data,(int)offset,count);
            length=Math.max(length,end);
            return count;
        }
        @Override public synchronized int onRead(long offset,int count,byte[] target){
            if(data==null || offset<0 || offset>=length)return 0;
            int n=Math.min(count,length-(int)offset);
            System.arraycopy(data,(int)offset,target,0,n);
            return n;
        }
        @Override public void onRelease(){}
        synchronized byte[] take(){
            byte[] result=data;
            data=null;length=0;
            return result;
        }
    }
    @Override public boolean onCreate(){return true;}
    @Override public String getType(Uri uri){return CommaScanner.find(uri)!=null?"image/jpeg":null;}
    @Override public Cursor query(Uri uri,String[] projection,String s,String[] args,String order){
        CommaScanner.Slot scan=CommaScanner.find(uri);
        if(scan==null)return null;
        String[] cols=projection==null?new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE}:projection;
        MatrixCursor m=new MatrixCursor(cols);
        MatrixCursor.RowBuilder row=m.newRow();
        for(String col:cols)row.add(OpenableColumns.SIZE.equals(col)?Long.valueOf(scan.buffer.onGetSize()):
            OpenableColumns.DISPLAY_NAME.equals(col)?"scan.jpg":null);
        return m;
    }
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
        CommaScanner.Slot scan=CommaScanner.find(uri);
        if(scan==null)throw new FileNotFoundException("Expired scan");
        int access=ParcelFileDescriptor.parseMode(mode) & ParcelFileDescriptor.MODE_READ_WRITE;
        try{
            return getContext().getSystemService(StorageManager.class)
                .openProxyFileDescriptor(access,scan.buffer,scan.handler);
        }catch(IOException|RuntimeException unavailable){throw new FileNotFoundException("Scan unavailable");}
    }
    @Override public Uri insert(Uri uri,ContentValues values){throw new UnsupportedOperationException();}
    @Override public int update(Uri uri,ContentValues values,String s,String[] args){throw new UnsupportedOperationException();}
    @Override public int delete(Uri uri,String s,String[] args){throw new UnsupportedOperationException();}
}
