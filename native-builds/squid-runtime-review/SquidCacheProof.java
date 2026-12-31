// Test-only app-context proof. Never invoked by production activity or WebView.
// Requires actual installed native library directory and compiler-reviewed hashes.
package com.backupstrats.telemetry;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

final class SquidCacheProof {
    static final int BODY_BYTES=128*1024, MAX_RESPONSE=BODY_BYTES+64*1024, MAX_LOG=2*1024*1024;
    static final InetAddress LOOP;
    static {try{LOOP=InetAddress.getByName("127.0.0.1");}catch(Exception e){throw new ExceptionInInitializerError(e);}}
    interface AssetReader { InputStream open(String name) throws IOException; }
    static void require(boolean condition,String error) throws IOException {if(!condition)throw new IOException(error);}
    static byte[] readBounded(InputStream in,int limit) throws IOException {
        ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[8192];
        for(int n;(n=in.read(b))!=-1;){require(n<=limit-out.size(),"bounded read exceeded");out.write(b,0,n);}return out.toByteArray();
    }
    static String hex(byte[] b){StringBuilder s=new StringBuilder();for(byte x:b)s.append(String.format(Locale.ROOT,"%02x",x&255));return s.toString();}
    static String sha(byte[] b)throws GeneralSecurityException{return hex(MessageDigest.getInstance("SHA-256").digest(b));}
    static final class Entry {
        final String digest,name;final long bytes;
        Entry(String line)throws IOException{
            String[] a=line.split(" ",3);require(a.length==3&&a[0].matches("[0-9a-f]{64}")&&a[1].matches("[1-9][0-9]{0,8}"),"manifest entry");
            digest=a[0];bytes=Long.parseLong(a[1]);name=a[2];require(bytes<=32L*1024*1024&&name.matches("[A-Za-z0-9_+./-]+")&&!name.startsWith("/")&&!name.contains(".."),"manifest bounds");
        }
        void verify(Path path)throws Exception{
            require(Files.isRegularFile(path,LinkOption.NOFOLLOW_LINKS)&&Files.size(path)==bytes,"manifest file size/type");
            MessageDigest d=MessageDigest.getInstance("SHA-256");try(InputStream in=Files.newInputStream(path)){byte[] b=new byte[8192];for(int n;(n=in.read(b))!=-1;)d.update(b,0,n);}
            require(hex(d.digest()).equals(digest),"manifest file hash");
        }
    }
    static List<Entry> manifest(InputStream in)throws IOException{
        String s=new String(readBounded(in,64*1024),StandardCharsets.US_ASCII);List<Entry> r=new ArrayList<>();Set<String> names=new HashSet<>();
        for(String l:s.split("\n")){if(l.isEmpty())continue;Entry e=new Entry(l);require(names.add(e.name),"duplicate manifest name");r.add(e);}
        require(!r.isEmpty(),"no manifest files");return r;
    }
    static Path checkedNative(File nativeDir,List<Entry> list)throws Exception{
        Path nativeReal=nativeDir.toPath().toRealPath();require(Files.isDirectory(nativeReal),"native installation directory missing");
        // Only the actual disposable emulator's package-manager-owned
        // installation directory; never a writable or caller-supplied search path.
        String installed=nativeReal.toString();
        require(installed.startsWith("/data/app/")&&!installed.contains(":")&&!installed.contains("\n")&&!installed.contains("\r")&&!Files.isWritable(nativeReal),"not protected installed code directory");
        Set<String> names=new HashSet<>();
        for(Entry e:list){
            require(e.name.matches("lib[A-Za-z0-9_+.-]+\\.so")&&names.add(e.name),"invalid installed library name");
            Path p=nativeReal.resolve(e.name);require(p.toRealPath().getParent().equals(nativeReal),"library escaped installation path");e.verify(p);
            require(!Files.isWritable(p),"installed ELF unexpectedly writable");
        }
        for(String name:Arrays.asList("libmaxsquid.so","libandroid-support.so","libz_1.so","libzstd_1.so","libnettle_8.so","libhogweed_6.so"))require(names.contains(name),"incomplete installed library layout");
        // A child search path must not pick up a second, unreviewed ELF.
        try(DirectoryStream<Path> installedFiles=Files.newDirectoryStream(nativeReal)){
            for(Path p:installedFiles)require(names.contains(p.getFileName().toString())&&Files.isRegularFile(p,LinkOption.NOFOLLOW_LINKS),"unexpected installed file");
        }
        Path exe=nativeReal.resolve("libmaxsquid.so");require(Files.isExecutable(exe),"installed executable missing execute permission");return exe;
    }
    static void installData(Path root,AssetReader assets,List<Entry> list)throws Exception{
        Files.createDirectory(root);
        for(Entry e:list){
            require(e.name.equals("mime.conf")||e.name.equals("errorpage.css")||e.name.startsWith("errors/")||e.name.startsWith("icons/"),"invalid data asset");
            Path p=root.resolve(e.name).normalize();require(p.startsWith(root),"asset escaped root");Files.createDirectories(p.getParent());
            try(InputStream in=assets.open("data/"+e.name);OutputStream out=Files.newOutputStream(p,StandardOpenOption.CREATE_NEW)){
                byte[] b=new byte[8192];long total=0;for(int n;(n=in.read(b))!=-1;){total+=n;require(total<=e.bytes,"asset too long");out.write(b,0,n);}
            }e.verify(p);require(!Files.isExecutable(p),"data asset executable");
        }
        require(Files.isRegularFile(root.resolve("mime.conf"))&&Files.isRegularFile(root.resolve("errors/ERR_ACCESS_DENIED"))&&Files.isDirectory(root.resolve("icons")),"required Squid data missing");
    }
    static String path(Path p)throws IOException{String s=p.toAbsolutePath().toString();require(s.matches("/[A-Za-z0-9_+./-]+"),"unsafe test path");return s;}
    static int freePort()throws IOException{try(ServerSocket s=new ServerSocket(0,1,LOOP)){return s.getLocalPort();}}
    static String configuration(Path work,Path data,int proxyPort,int originPort,String nonce)throws IOException{
        require(proxyPort>1023&&originPort>1023&&proxyPort!=originPort&&nonce.matches("[0-9a-f]{32}"),"unsafe test scope");
        String w=path(work),d=path(data);
        return "http_port 127.0.0.1:"+proxyPort+"\n"+
          // -N still guarantees non-daemon/no-SMP in Squid tools.cc.
          // The actual 7.8 CollapsedForwarding queue constructor requires
          // Config.workers > 0 even in the single-process startup path.
          "visible_hostname max-review.invalid\nworkers 1\n"+
          "acl review_client src 127.0.0.1/32\nacl review_origin dst 127.0.0.1/32\nacl review_port port "+originPort+"\n"+
          "acl review_get method GET\nacl review_path urlpath_regex ^/max-review/"+nonce+"/(cached|uncached)$\n"+
          "http_access allow review_client review_port review_origin review_get review_path\nhttp_access deny all\n"+
          "cache_mem 1 MB\nmaximum_object_size_in_memory 1 KB\nmaximum_object_size 1 MB\n"+
          "cache_dir ufs "+w+"/cache 32 2 2\n"+
          "pid_filename "+w+"/squid.pid\ncache_log "+w+"/cache.log\n"+
          "access_log stdio:"+w+"/access.log squid\nbuffered_logs off\nlogfile_rotate 0\nshutdown_lifetime 1 seconds\n"+
          "coredump_dir "+w+"\nmime_table "+d+"/mime.conf\nerror_directory "+d+"/errors\nicon_directory "+d+"/icons\n"+
          "hosts_file "+w+"/hosts\ndns_nameservers 127.0.0.1\n";
    }
    static Process start(Path exe,Path work,String...args)throws IOException{
        List<String> cmd=new ArrayList<>();cmd.add(exe.toString());Collections.addAll(cmd,args);
        ProcessBuilder b=new ProcessBuilder(cmd);b.directory(work.toFile());b.redirectErrorStream(true);b.redirectOutput(ProcessBuilder.Redirect.appendTo(work.resolve("process.log").toFile()));
        // Android's DT_RUNPATH lookup is per requesting object, not a
        // transitive search path. Real review55 failed to locate libffi.so
        // requested by libp11-kit.so (which has no RUNPATH) despite exact
        // installation. Use only the already hash-verified, package-manager
        // protected installed directory for this owned child process.
        String installed=exe.getParent().toRealPath().toString();
        require(installed.startsWith("/data/app/")&&!installed.contains(":")&&!installed.contains("\n")&&!installed.contains("\r")&&!Files.isWritable(exe.getParent()),"unsafe child library directory");
        b.environment().remove("LD_PRELOAD");b.environment().remove("LD_LIBRARY_PATH");
        b.environment().put("LD_LIBRARY_PATH",installed);
        b.environment().put("TMPDIR",work.toString());return b.start();
    }
    static void requireExit(Process p,int seconds)throws Exception{
        if(!p.waitFor(seconds,TimeUnit.SECONDS)){p.destroyForcibly();p.waitFor(5,TimeUnit.SECONDS);throw new IOException("Squid command timed out");}
        require(p.exitValue()==0,"Squid command exited "+p.exitValue());
    }
    static void stop(Process p)throws Exception{require(p.isAlive(),"Squid exited before stop");p.destroy();requireExit(p,15);}
    static void cleanup(Process p){if(p!=null&&p.isAlive()){p.destroy();try{if(!p.waitFor(5,TimeUnit.SECONDS)){p.destroyForcibly();p.waitFor(5,TimeUnit.SECONDS);}}catch(InterruptedException e){p.destroyForcibly();Thread.currentThread().interrupt();}}}
    static void ready(Process p,int port)throws Exception{
        long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(25);
        while(System.nanoTime()<deadline){require(p.isAlive(),"Squid failed before listening");try(Socket s=new Socket()){s.connect(new InetSocketAddress(LOOP,port),250);return;}catch(IOException e){Thread.sleep(100);}}
        throw new IOException("Squid listener did not become ready");
    }
    static int rebuildCount(Path file)throws Exception{
        if(!Files.isRegularFile(file))return 0;
        String text;try(InputStream in=Files.newInputStream(file)){text=new String(readBounded(in,MAX_LOG),StandardCharsets.UTF_8);}
        int count=0,from=0;String marker="Finished rebuilding storage from disk.";
        while((from=text.indexOf(marker,from))>=0){count++;from+=marker.length();}return count;
    }
    static void rebuilt(Process p,Path log,int previous)throws Exception{
        long end=System.nanoTime()+TimeUnit.SECONDS.toNanos(25);
        while(System.nanoTime()<end){require(p.isAlive(),"Squid exited while rebuilding");if(rebuildCount(log)>previous)return;Thread.sleep(100);}
        throw new IOException("no new actual UFS rebuild completion record");
    }
    static String pid(Path p)throws Exception{
        byte[] b;try(InputStream in=Files.newInputStream(p)){b=readBounded(in,100);}
        String s=new String(b,StandardCharsets.US_ASCII).trim();require(s.matches("[1-9][0-9]{0,9}"),"invalid Squid pid receipt");return s;
    }
    static void unreachable(int port)throws Exception{
        try(Socket s=new Socket()){try{s.connect(new InetSocketAddress(LOOP,port),400);throw new IOException("Origin is still reachable");}
            catch(ConnectException expected){/* real failed TCP connection */}}
    }
    static String line(InputStream in,int max)throws IOException{
        ByteArrayOutputStream b=new ByteArrayOutputStream();for(int x;(x=in.read())!=-1;){if(x=='\n'){byte[] a=b.toByteArray();require(a.length>0&&a[a.length-1]=='\r',"non-CRLF HTTP line");return new String(a,0,a.length-1,StandardCharsets.US_ASCII);}require(b.size()<max,"HTTP line too long");b.write(x);}throw new EOFException("truncated headers");
    }
    static final class Reply { final int status; final byte[] body; Reply(int s,byte[] b){status=s;body=b;} }
    static Reply request(int proxy,int origin,String target,boolean cacheOnly)throws Exception{
        try(Socket s=new Socket()){
            s.connect(new InetSocketAddress(LOOP,proxy),2000);s.setSoTimeout(12000);
            String host="127.0.0.1:"+origin;
            String req="GET http://"+host+target+" HTTP/1.1\r\nHost: "+host+"\r\nConnection: close\r\n"+(cacheOnly?"Cache-Control: only-if-cached\r\n":"")+"\r\n";
            s.getOutputStream().write(req.getBytes(StandardCharsets.US_ASCII));s.getOutputStream().flush();
            InputStream in=s.getInputStream();String first=line(in,1024);require(first.matches("HTTP/1\\.[01] [0-9]{3}( .*)?"),"invalid proxy response");
            int status=Integer.parseInt(first.substring(9,12)),length=-1;boolean chunked=false;int headers=0;
            for(String h;!(h=line(in,8192)).isEmpty();){require(++headers<=64,"too many HTTP headers");String lower=h.toLowerCase(Locale.ROOT);
                if(lower.startsWith("content-length:")){require(length<0,"duplicate Content-Length");length=Integer.parseInt(h.substring(15).trim());require(length>=0&&length<=MAX_RESPONSE,"response length");}
                if(lower.startsWith("transfer-encoding:")){require(!chunked&&h.substring(18).trim().equalsIgnoreCase("chunked"),"unexpected transfer encoding");chunked=true;}}
            require(!(chunked&&length>=0),"ambiguous response framing");ByteArrayOutputStream body=new ByteArrayOutputStream();
            if(chunked){while(true){String n=line(in,128);require(n.matches("[0-9a-fA-F]+"),"unexpected chunk extension");int count=Integer.parseUnsignedInt(n,16);if(count==0){require(line(in,1024).isEmpty(),"unexpected trailers");break;}require(count<=MAX_RESPONSE-body.size(),"response too large");byte[] b=new byte[count];new DataInputStream(in).readFully(b);body.write(b);require(line(in,2).isEmpty(),"missing chunk ending");}}
            else if(length>=0){byte[] b=new byte[length];new DataInputStream(in).readFully(b);body.write(b);}
            else body.write(readBounded(in,MAX_RESPONSE));
            return new Reply(status,body.toByteArray());
        }
    }
    static final class Origin implements AutoCloseable {
        final ServerSocket server;final Thread thread;final byte[] body;final String cached;final AtomicInteger requests=new AtomicInteger();final AtomicReference<Exception> failure=new AtomicReference<>();
        Origin(String target,byte[] bytes)throws IOException{
            cached=target;body=bytes;server=new ServerSocket(0,1,LOOP);
            thread=new Thread(()->{try{while(!server.isClosed()){
                try(Socket c=server.accept()){c.setSoTimeout(3000);InputStream in=c.getInputStream();String first=line(in,2048);for(int n=0;;n++){require(n<64,"origin header bound");if(line(in,8192).isEmpty())break;}
                    require(first.equals("GET "+cached+" HTTP/1.1")||first.equals("GET "+cached+" HTTP/1.0"),"unexpected origin request");
                    require(requests.incrementAndGet()==1,"unexpected duplicate origin fetch");
                    String date=DateTimeFormatter.RFC_1123_DATE_TIME.format(ZonedDateTime.now(ZoneOffset.UTC));
                    String h="HTTP/1.1 200 OK\r\nDate: "+date+"\r\nCache-Control: public, max-age=3600\r\nContent-Type: application/octet-stream\r\nContent-Length: "+body.length+"\r\nConnection: close\r\n\r\n";
                    c.getOutputStream().write(h.getBytes(StandardCharsets.US_ASCII));c.getOutputStream().write(body);c.getOutputStream().flush();
                }} }catch(Exception e){if(!server.isClosed())failure.set(e);}},"MAX-review-loopback-origin");thread.setDaemon(true);thread.start();
        }
        int port(){return server.getLocalPort();}
        public void close()throws Exception{server.close();thread.join(5000);require(!thread.isAlive()&&failure.get()==null,"origin did not cleanly stop");}
    }
    static void hasLog(Path log,String token,String tag)throws Exception{
        long end=System.nanoTime()+TimeUnit.SECONDS.toNanos(8);
        while(System.nanoTime()<end){if(Files.isRegularFile(log)){String s;try(InputStream in=Files.newInputStream(log)){s=new String(readBounded(in,MAX_LOG),StandardCharsets.UTF_8);}
            for(String l:s.split("\n"))if(l.contains(token)&&l.contains(" "+tag+" "))return;}Thread.sleep(100);}
        throw new IOException("missing actual Squid access receipt "+tag);
    }
    static Map<String,String> run(File nativeDir,File appTestRoot,AssetReader assets,String abi)throws Exception{
        require(abi.equals("arm64-v8a")||abi.equals("x86_64"),"unsupported proof ABI");
        List<Entry> libs,resources;try(InputStream in=assets.open("native-"+abi+".sha256")){libs=manifest(in);}
        try(InputStream in=assets.open("data.sha256")){resources=manifest(in);}
        Path exe=checkedNative(nativeDir,libs);
        byte[] random=new byte[16];SecureRandom rng=new SecureRandom();rng.nextBytes(random);String nonce=hex(random);
        Path work=Files.createDirectory(appTestRoot.toPath().resolve("squid-review-"+nonce));
        Path data=work.resolve("data");installData(data,assets,resources);Files.createDirectory(work.resolve("cache"));
        Files.write(work.resolve("hosts"),"127.0.0.1 localhost\n".getBytes(StandardCharsets.US_ASCII),StandardOpenOption.CREATE_NEW);
        byte[] body=new byte[BODY_BYTES];rng.nextBytes(body);String expected=sha(body);
        String cached="/max-review/"+nonce+"/cached",uncached="/max-review/"+nonce+"/uncached";
        Process first=null,second=null;Origin origin=new Origin(cached,body);
        int originPort=origin.port(),proxy=freePort();Path conf=work.resolve("squid.conf"),access=work.resolve("access.log"),cacheLog=work.resolve("cache.log");
        try{
            Files.write(conf,configuration(work,data,proxy,originPort,nonce).getBytes(StandardCharsets.US_ASCII),StandardOpenOption.CREATE_NEW);
            requireExit(start(exe,work,"-N","-f",path(conf),"-k","parse"),15);
            requireExit(start(exe,work,"-N","-f",path(conf),"-z"),25);
            int beforeRebuild=rebuildCount(cacheLog);first=start(exe,work,"-N","-F","-f",path(conf));ready(first,proxy);rebuilt(first,cacheLog,beforeRebuild);String firstPid=pid(work.resolve("squid.pid"));
            Reply before=request(proxy,originPort,cached,false);
            require(before.status==200&&sha(before.body).equals(expected)&&origin.requests.get()==1,"first origin fetch mismatch");
            hasLog(access,cached,"TCP_MISS/200");
            stop(first);require(!first.isAlive(),"first process survived");first=null;
            Path swap=work.resolve("cache/swap.state");require(Files.isRegularFile(swap)&&Files.size(swap)>0,"no durable UFS index");
            origin.close();unreachable(originPort);
            // Same private directory; no -z, no new origin, no Java/MAX object store.
            int beforeSecond=rebuildCount(cacheLog);second=start(exe,work,"-N","-F","-f",path(conf));ready(second,proxy);rebuilt(second,cacheLog,beforeSecond);String secondPid=pid(work.resolve("squid.pid"));
            require(!firstPid.equals(secondPid),"PID not distinct");
            Reply after=request(proxy,originPort,cached,true);
            require(after.status==200&&sha(after.body).equals(expected)&&origin.requests.get()==1,"offline exact cache body mismatch");
            hasLog(access,cached,"TCP_HIT/200");
            Reply absent=request(proxy,originPort,uncached,true);require(absent.status==504,"uncached only-if-cached request did not return 504");
            unreachable(originPort);stop(second);second=null;
            Map<String,String> receipt=new LinkedHashMap<>();receipt.put("status","actual_squid_ufs_restart_passed");receipt.put("abi",abi);receipt.put("body_sha256",expected);receipt.put("body_bytes",Integer.toString(body.length));receipt.put("first_pid",firstPid);receipt.put("second_pid",secondPid);receipt.put("origin_requests",Integer.toString(origin.requests.get()));receipt.put("uncached_status",Integer.toString(absent.status));receipt.put("swap_bytes",Long.toString(Files.size(swap)));return receipt;
        }finally{cleanup(first);cleanup(second);origin.close();}
    }
}
