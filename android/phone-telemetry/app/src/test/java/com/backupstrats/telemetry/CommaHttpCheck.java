package com.backupstrats.telemetry;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.List;
import javax.net.SocketFactory;

/** In-memory transport only. No DNS, Wi-Fi, contact with a recorder or device data. */
public final class CommaHttpCheck {
    private static final String OK="HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n";
    private static final String TWO="Content-Length: 2\r\n";
    private static final class Link extends SocketFactory {
        final ByteArrayOutputStream request=new ByteArrayOutputStream();
        String response=OK+TWO+"\r\n{}";
        int sockets,closed;
        @Override public Socket createSocket(){
            sockets++;
            return new Socket(){
                @Override public void connect(SocketAddress target,int timeout){
                    InetSocketAddress address=(InetSocketAddress)target;
                    assert address.getAddress().getHostAddress().equals("192.168.66.1");
                    assert address.getPort()==12783;
                    assert timeout>0 && timeout<1500;
                }
                @Override public void setSoTimeout(int timeout){assert timeout>0 && timeout<1500;}
                @Override public OutputStream getOutputStream(){return request;}
                @Override public InputStream getInputStream(){return new ByteArrayInputStream(response.getBytes(StandardCharsets.US_ASCII));}
                @Override public void close(){closed++;}
            };
        }
        @Override public Socket createSocket(String host,int port){throw new AssertionError();}
        @Override public Socket createSocket(InetAddress host,int port){throw new AssertionError();}
        @Override public Socket createSocket(String h,int p,InetAddress a,int local){throw new AssertionError();}
        @Override public Socket createSocket(InetAddress h,int p,InetAddress a,int local){throw new AssertionError();}
        void check(String suffix){
            String query=request.toString(StandardCharsets.US_ASCII);
            assert query.equals("GET /wf-trails/"+suffix+" HTTP/1.1\r\nHost: 192.168.66.1:12783\r\n"+
                "Accept: application/json\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n"):query;
            assert closed==sockets;
            request.reset();
        }
    }

    public static void main(String[] args)throws Exception{
        assert CommaHttp.dedicated("\"WorldsFastest-abcdef\"");
        assert CommaHttp.dedicated("WorldsFastest-102034");
        for(String name:List.of("WorldsFastest-","WorldsFastest-12345g","xWorldsFastest-123456","WorldsFastest-1234567","<unknown ssid>"))
            assert !CommaHttp.dedicated(name);
        assert !CommaHttp.dedicated(null);
        byte[] lan={(byte)192,(byte)168,66,17};
        assert CommaHttp.subnet(lan,24) && !CommaHttp.subnet(lan,16);
        for(int last:new int[]{0,1,255}){
            lan[3]=(byte)last;
            assert !CommaHttp.subnet(lan,24);
        }
        assert !CommaHttp.subnet(new byte[]{10,0,0,11},24);
        assert !CommaHttp.subnet(new byte[16],24);
        Link wifi=new Link();
        CommaHttp source=new CommaHttp(wifi);
        assert source.capabilities().equals("{}");wifi.check("capabilities");
        assert source.live(false).equals("{}");wifi.check("live");
        assert source.live(true).equals("{}");wifi.check("live?details=1");
        assert source.runs().equals("{}");wifi.check("runs?offset=0");
        for(int status:new int[]{301,302,307,400,401,403,404,429,500,503}){
            wifi.response="HTTP/1.1 "+status+" Error\r\nLocation: https://example.invalid\r\n\r\n";
            try{source.capabilities();throw new AssertionError("Unexpected success");}
            catch(CommaHttp.Status failure){
                assert failure.code==status;
                assert failure.olderService()==(status==400 || status==404 || status==503);
            }
            wifi.check("capabilities");
        }
        for(String body:List.of("","\r\n\r\n",OK+"Content-Length: 131073\r\n\r\n",OK+TWO+"\r\n{",
                OK+TWO+TWO+"\r\n{}",OK+TWO+"Transfer-Encoding: chunked\r\n\r\n{}",
                OK+TWO+"Content-Encoding: gzip\r\n\r\n{}",OK+TWO+"X:"+"x".repeat(9000)+"\r\n\r\n{}",
                "HTTP/1.1 200 OK\r\nContent-Type: text/html\r\n"+TWO+"\r\n{}")){
            wifi.response=body;
            try{source.live(true);throw new AssertionError("Unexpected success");}
            catch(IOException expected){wifi.check("live?details=1");}
        }
        source.close();int count=wifi.sockets;
        try{source.live(true);throw new AssertionError("Read after loss");}
        catch(InterruptedIOException expected){assert wifi.sockets==count;}
    }
}
