package com.backupstrats.telemetry;

import javax.net.SocketFactory;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Fixed read-only World Trails client. No URL, headers or socket handles cross the WebView bridge. */
final class CommaHttp {
    static final String ADDRESS="192.168.66.1";
    static final int PORT=12783;
    static final int MAX_BYTES=128*1024;
    private static final int MAX_HEADER=8192;
    private static final String BASE="/wf-trails/";
    private static final String HOST=ADDRESS+":"+PORT;
    private final SocketFactory local;
    private volatile Socket active;
    private volatile boolean closed;

    CommaHttp(SocketFactory local){this.local=local;}

    static boolean subnet(byte[] address,int prefix){
        return prefix==24 && address.length==4 && (address[0]&255)==192 && (address[1]&255)==168
            && address[2]==66 && (address[3]&255)>1 && (address[3]&255)<255;
    }
    static boolean dedicated(String name){
        if(name==null)return false;
        if(name.startsWith("\"") && name.endsWith("\"") && name.length()>1)
            name=name.substring(1,name.length()-1);
        return name.matches("WorldsFastest-[a-f0-9]{6}");
    }

    static final class Status extends IOException {
        final int code;
        Status(int code){super("World Trails HTTP "+code);this.code=code;}
        boolean olderService(){return code==400 || code==404 || code==503;}
    }
    String capabilities() throws IOException {return read("capabilities");}
    String runs() throws IOException {return read("runs?offset=0");}
    String live(boolean details) throws IOException {return read(details?"live?details=1":"live");}

    void close(){
        closed=true;
        Socket current=active;
        if(current!=null)try{current.close();}catch(IOException ignored){}
    }

    private String read(String path) throws IOException {
        if(closed)throw new InterruptedIOException();
        long deadline=System.nanoTime()+1_500_000_000L;
        try(Socket socket=local.createSocket()){
            active=socket;
            if(closed)throw new InterruptedIOException();
            InetAddress address=InetAddress.getByAddress(new byte[]{(byte)192,(byte)168,66,1});
            socket.connect(new InetSocketAddress(address,PORT),700);
            socket.setSoTimeout(700);
            OutputStream out=socket.getOutputStream();
            out.write(("GET "+BASE+path+" HTTP/1.1\r\nHost: "+HOST+
                "\r\nAccept: application/json\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n")
                .getBytes(StandardCharsets.US_ASCII));
            out.flush();
            return response(new BufferedInputStream(socket.getInputStream()),deadline);
        }finally{active=null;}
    }

    // The device replies with a single length-delimited JSON object. No
    // redirects, cookies, compression, chunked bodies, proxy or DNS lookup.
    private static String response(InputStream in,long deadline) throws IOException {
        ByteArrayOutputStream header=new ByteArrayOutputStream();
        int last=0;
        while(last!=0x0d0a0d0a){
            if(header.size()>=MAX_HEADER || System.nanoTime()>deadline)throw new IOException("Header limit");
            int b=in.read();
            if(b<0)throw new EOFException();
            last=(last<<8)|b;header.write(b);
        }
        String[] lines=header.toString("US-ASCII").split("\r\n");
        if(lines.length<1 || !lines[0].matches("HTTP/1\\.[01] [0-9]{3}( .*)?"))throw new IOException("Invalid status");
        int status=Integer.parseInt(lines[0].substring(9,12));
        if(status!=200)throw new Status(status);
        int length=-1;
        boolean json=false;
        for(int i=1;i<lines.length;i++){
            int colon=lines[i].indexOf(':');
            if(colon<=0)throw new IOException("Invalid header");
            String name=lines[i].substring(0,colon).trim().toLowerCase(Locale.ROOT);
            String value=lines[i].substring(colon+1).trim();
            if(name.equals("content-length")){
                if(length!=-1 || !value.matches("[0-9]{1,6}"))throw new IOException("Invalid length");
                length=Integer.parseInt(value);
            }else if(name.equals("content-type")){
                if(json || !value.split(";",2)[0].trim().equalsIgnoreCase("application/json"))throw new IOException("Invalid type");
                json=true;
            }else if(name.equals("transfer-encoding") || name.equals("content-encoding")){
                throw new IOException("Unsupported encoding");
            }
        }
        if(!json || length<2 || length>MAX_BYTES)throw new IOException("Invalid response size");
        byte[] body=new byte[length];
        int offset=0;
        while(offset<length){
            if(System.nanoTime()>deadline)throw new SocketTimeoutException();
            int read=in.read(body,offset,length-offset);
            if(read<0)throw new EOFException();
            offset+=read;
        }
        if(System.nanoTime()>deadline)throw new SocketTimeoutException();
        return new String(body,StandardCharsets.UTF_8);
    }
}
