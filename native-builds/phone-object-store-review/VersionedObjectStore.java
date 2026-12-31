// Local storage only. No networking, peer authority, executable dispatch, or
// payment. A caller must supply an independently trusted manifest digest.
package com.backupstrats.telemetry;
import java.io.*;
import java.nio.*;
import java.nio.channels.*;
import java.nio.charset.*;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import java.math.BigDecimal;

final class VersionedObjectStore {
    static final int BUFFER=8192;
    static void need(boolean ok,String error)throws IOException{if(!ok)throw new IOException(error);}
    static boolean hex64(String s){return s!=null&&s.matches("[0-9a-f]{64}");}
    static MessageDigest digest(){try{return MessageDigest.getInstance("SHA-256");}catch(NoSuchAlgorithmException e){throw new IllegalStateException(e);}}
    static String hex(byte[] bytes){StringBuilder b=new StringBuilder(bytes.length*2);for(byte x:bytes)b.append(String.format(Locale.ROOT,"%02x",x&255));return b.toString();}
    static String sha(byte[] bytes){return hex(digest().digest(bytes));}
    static String utf8(byte[] bytes)throws IOException{
        try{return StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString();}
        catch(CharacterCodingException e){throw new IOException("Invalid UTF-8 manifest",e);}
    }
    static boolean safePath(String s){
        if(s==null||!s.matches("/[A-Za-z0-9_./-]+"))return false;
        for(String x:s.substring(1).split("/",-1))if(x.isEmpty()||x.equals(".")||x.equals(".."))return false;
        return true;
    }
    // Strict small JSON reader, used only to derive the existing public files
    // table from independently pinned bytes. Duplicate keys are rejected.
    static final class Json {
        final String text;final int depthLimit;int at;
        Json(String s,int depth){text=s;depthLimit=depth;}
        void ws(){while(at<text.length()&&" \t\r\n".indexOf(text.charAt(at))>=0)at++;}
        boolean take(char c){ws();if(at<text.length()&&text.charAt(at)==c){at++;return true;}return false;}
        void expect(char c)throws IOException{need(take(c),"Invalid manifest JSON syntax");}
        Object read(int depth)throws IOException{
            need(depth<=depthLimit,"Manifest nesting limit exceeded");ws();need(at<text.length(),"Truncated JSON");
            char c=text.charAt(at);
            if(c=='{'){
                at++;Map<String,Object> map=new LinkedHashMap<>();if(take('}'))return map;
                do{String k=string();need(!map.containsKey(k),"Duplicate JSON key");expect(':');map.put(k,read(depth+1));}while(take(','));expect('}');return map;
            }
            if(c=='['){at++;List<Object> a=new ArrayList<>();if(take(']'))return a;do{a.add(read(depth+1));}while(take(','));expect(']');return a;}
            if(c=='"')return string();
            if(text.startsWith("true",at)){at+=4;return Boolean.TRUE;}
            if(text.startsWith("false",at)){at+=5;return Boolean.FALSE;}
            if(text.startsWith("null",at)){at+=4;return null;}
            int start=at;if(c=='-')at++;
            need(at<text.length(),"Invalid number");char n=text.charAt(at);
            if(n=='0')at++;else{need(n>='1'&&n<='9',"Invalid number");while(at<text.length()&&digit(text.charAt(at)))at++;}
            if(at<text.length()&&text.charAt(at)=='.'){at++;int before=at;while(at<text.length()&&digit(text.charAt(at)))at++;need(at>before,"Invalid fraction");}
            if(at<text.length()&&"eE".indexOf(text.charAt(at))>=0){at++;if(at<text.length()&&"+-".indexOf(text.charAt(at))>=0)at++;int before=at;while(at<text.length()&&digit(text.charAt(at)))at++;need(at>before,"Invalid exponent");}
            try{return new BigDecimal(text.substring(start,at));}catch(NumberFormatException e){throw new IOException("Invalid number",e);}
        }
        static boolean digit(char c){return c>='0'&&c<='9';}
        String string()throws IOException{
            expect('"');StringBuilder b=new StringBuilder();
            while(at<text.length()){
                char c=text.charAt(at++);if(c=='"')return b.toString();need(c>=32,"Unescaped control character");
                if(c!='\\'){b.append(c);continue;}
                need(at<text.length(),"Truncated escape");char e=text.charAt(at++);
                switch(e){
                    case '"':case '\\':case '/':b.append(e);break;
                    case 'b':b.append('\b');break;case 'f':b.append('\f');break;case 'n':b.append('\n');break;case 'r':b.append('\r');break;case 't':b.append('\t');break;
                    case 'u':need(at+4<=text.length(),"Truncated codepoint");int v=0;for(int i=0;i<4;i++){char q=text.charAt(at++);int x=q>='0'&&q<='9'?q-'0':q>='a'&&q<='f'?q-'a'+10:q>='A'&&q<='F'?q-'A'+10:-1;need(x>=0,"Invalid codepoint");v=v*16+x;}b.append((char)v);break;
                    default:throw new IOException("Invalid JSON escape");
                }
            }
            throw new IOException("Unterminated string");
        }
        Object complete()throws IOException{Object value=read(0);ws();need(at==text.length(),"Trailing JSON");return value;}
    }
    static final class Entry {
        final String path,hash;final long bytes;
        Entry(String p,String h,long n){path=p;hash=h;bytes=n;}
    }
    static final class Manifest {
        final String version;private final byte[] raw;
        private final Map<String,Entry> objects;
        private Manifest(String v,byte[] r,Map<String,Entry> o){version=v;raw=r.clone();objects=Collections.unmodifiableMap(new TreeMap<>(o));}
        int count(){return objects.size();}
        Entry entry(String path)throws IOException{Entry e=objects.get(path);need(e!=null,"Unknown manifest object path");return e;}
        Collection<Entry> entries(){return objects.values();}
    }
    static Manifest verifyManifest(byte[] supplied,String independentlyTrustedVersion,long maxBytes,int maxDepth)throws IOException{
        need(supplied!=null&&supplied.length<=maxBytes&&hex64(independentlyTrustedVersion)&&maxDepth>0,"Manifest bound or trusted digest missing");
        byte[] exact=supplied.clone();need(sha(exact).equals(independentlyTrustedVersion),"Manifest digest mismatch");
        Object root=new Json(utf8(exact),maxDepth).complete();need(root instanceof Map,"Invalid manifest");
        Object files=((Map<?,?>)root).get("files");need(files instanceof Map,"Manifest files missing");Map<String,Entry> index=new TreeMap<>();Map<String,Long> sizes=new HashMap<>();
        for(Map.Entry<?,?> raw:((Map<?,?>)files).entrySet()){
            need(raw.getKey() instanceof String&&safePath((String)raw.getKey())&&raw.getValue() instanceof Map,"Invalid object path or record");
            Map<?,?> m=(Map<?,?>)raw.getValue();Object integrity=m.get("integrity"),size=m.get("bytes");
            need(integrity instanceof String&&size instanceof BigDecimal,"Invalid object metadata");
            String i=(String)integrity;need(i.matches("sha256-[A-Za-z0-9+/]{43}="),"Invalid integrity");
            byte[] h=Base64.getDecoder().decode(i.substring(7));need(h.length==32&&Base64.getEncoder().encodeToString(h).equals(i.substring(7)),"Noncanonical integrity");
            long n;try{n=((BigDecimal)size).longValueExact();}catch(ArithmeticException e){throw new IOException("Invalid object size",e);}
            need(n>=0&&n<=9007199254740991L,"Object size exceeds exact TextMe integer range");
            String hash=hex(h);Long previous=sizes.putIfAbsent(hash,n);need(previous==null||previous==n,"Conflicting object size for one hash");
            String p=(String)raw.getKey();index.put(p,new Entry(p,hash,n));
        }
        return new Manifest(independentlyTrustedVersion,exact,index);
    }
    private final Path root;private final long reserveBytes;
    VersionedObjectStore(Path existingPrivateRoot,long minimumFreeReserve)throws IOException{
        need(minimumFreeReserve>=0&&Files.isDirectory(existingPrivateRoot,LinkOption.NOFOLLOW_LINKS),"Private store directory/reserve required");
        root=existingPrivateRoot.toRealPath();reserveBytes=minimumFreeReserve;
    }
    interface Work<T>{T run()throws IOException;}
    private synchronized <T>T locked(Work<T> work)throws IOException{
        Path p=root.resolve(".object-store.lock");
        try(FileChannel ch=FileChannel.open(p,StandardOpenOption.CREATE,StandardOpenOption.WRITE,LinkOption.NOFOLLOW_LINKS)){
            FileLock got;try{got=ch.tryLock();}catch(OverlappingFileLockException e){throw new IOException("Object store already has an owner",e);}
            need(got!=null,"Object store already has an owner");
            try(FileLock lock=got){return work.run();}
        }
    }
    private void space(long requested)throws IOException{
        // Android's Files.getFileStore always throws SecurityException (SELinux
        // hides mount topology); File.getUsableSpace directly queries the private
        // path. Zero means unavailable/full; reject rather than waive reserve.
        long usable;try{usable=root.toFile().getUsableSpace();}catch(SecurityException e){throw new IOException("Private path usable-space query failed",e);}
        need(usable>0&&usable>=reserveBytes&&requested<=usable-reserveBytes,"Insufficient free space with caller reserve");
    }
    private static byte[] boundedRead(Path p,long size)throws IOException{
        need(Files.isRegularFile(p,LinkOption.NOFOLLOW_LINKS)&&Files.size(p)==size&&size<=Integer.MAX_VALUE,"Manifest file differs");
        try(InputStream in=Files.newInputStream(p,LinkOption.NOFOLLOW_LINKS)){
            ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[BUFFER];long remaining=size;
            while(remaining>0){int n=in.read(b,0,(int)Math.min(remaining,b.length));need(n>0,"Truncated manifest");out.write(b,0,n);remaining-=n;}need(in.read()==-1,"Extended manifest");return out.toByteArray();
        }
    }
    private Path versionDir(Manifest m)throws IOException{
        Path p=root.resolve(m.version);need(Files.isDirectory(p,LinkOption.NOFOLLOW_LINKS)&&p.toRealPath().getParent().equals(root),"Retained version missing/unsafe");
        byte[] b=boundedRead(p.resolve("manifest.json"),m.raw.length);
        need(Arrays.equals(b,m.raw)&&sha(b).equals(m.version),"Retained manifest changed");
        Path objects=p.resolve("objects");need(Files.isDirectory(objects,LinkOption.NOFOLLOW_LINKS)&&objects.toRealPath().getParent().equals(p),"Unsafe object directory");return objects;
    }
    void retainManifest(Manifest m)throws IOException{locked(()->{
        Path version=root.resolve(m.version);
        if(Files.exists(version,LinkOption.NOFOLLOW_LINKS)){versionDir(m);return null;}
        space(m.raw.length);Path stage=Files.createTempDirectory(root,".version-stage-");
        try{
            Files.createDirectory(stage.resolve("objects"));
            Path manifest=stage.resolve("manifest.json");
            try(FileChannel ch=FileChannel.open(manifest,StandardOpenOption.CREATE_NEW,StandardOpenOption.WRITE)){
                ByteBuffer b=ByteBuffer.wrap(m.raw);while(b.hasRemaining())ch.write(b);ch.force(true);
            }
            need(Arrays.equals(boundedRead(manifest,m.raw.length),m.raw),"Manifest stage verification failed");
            need(!Files.exists(version,LinkOption.NOFOLLOW_LINKS),"Version appeared during commit");
            Files.move(stage,version,StandardCopyOption.ATOMIC_MOVE);
        }finally{if(Files.exists(stage,LinkOption.NOFOLLOW_LINKS)){Files.deleteIfExists(stage.resolve("manifest.json"));Files.deleteIfExists(stage.resolve("objects"));Files.deleteIfExists(stage);}}
        versionDir(m);return null;
    });}
    private Entry exact(Manifest m,String path,String hash,long bytes)throws IOException{
        Entry e=m.entry(path);need(e.hash.equals(hash)&&e.bytes==bytes,"Object does not match trusted manifest");return e;
    }
    static final class Receipt {
        final String version,path,hash;final long bytes;final boolean alreadyRetained;
        Receipt(Manifest m,Entry e,boolean existing){version=m.version;path=e.path;hash=e.hash;bytes=e.bytes;alreadyRetained=existing;}
    }
    private static void validateFile(Path p,Entry e)throws IOException{
        need(Files.isRegularFile(p,LinkOption.NOFOLLOW_LINKS)&&Files.size(p)==e.bytes,"Object unavailable or length differs");
        try(InputStream in=Files.newInputStream(p,LinkOption.NOFOLLOW_LINKS)){transfer(in,null,e);}
    }
    // Consume exactly the declared count (plus one EOF check), hash the same
    // bytes we write, do not read all objects into RAM or silently truncate.
    private static void transfer(InputStream in,FileChannel out,Entry e)throws IOException{
        byte[] b=new byte[BUFFER];long remaining=e.bytes;MessageDigest d=digest();
        while(remaining>0){
            int n=in.read(b,0,(int)Math.min(remaining,b.length));need(n>0,"Truncated object or non-progressing input");
            d.update(b,0,n);if(out!=null){ByteBuffer q=ByteBuffer.wrap(b,0,n);while(q.hasRemaining())out.write(q);}
            remaining-=n;
        }
        need(in.read()==-1,"Object exceeds declared length");need(hex(d.digest()).equals(e.hash),"Object SHA-256 mismatch");
        if(out!=null)out.force(true);
    }
    Receipt retain(Manifest m,String path,String hash,long bytes,InputStream source)throws IOException{return locked(()->{
        Entry e=exact(m,path,hash,bytes);Path objects=versionDir(m),dest=objects.resolve(e.hash);
        if(Files.exists(dest,LinkOption.NOFOLLOW_LINKS)){validateFile(dest,e);return new Receipt(m,e,true);}
        need(source!=null,"Object source required");space(e.bytes);
        Path pending=Files.createTempFile(objects,".object-stage-",".tmp");
        try{
            try(FileChannel out=FileChannel.open(pending,StandardOpenOption.WRITE,LinkOption.NOFOLLOW_LINKS)){transfer(source,out,e);}
            validateFile(pending,e);need(!Files.exists(dest,LinkOption.NOFOLLOW_LINKS),"Object appeared during commit");
            Files.move(pending,dest,StandardCopyOption.ATOMIC_MOVE);
        }finally{Files.deleteIfExists(pending);}
        return new Receipt(m,e,false);
    });}
    List<Receipt> available(Manifest m)throws IOException{return locked(()->{
        Path objects=versionDir(m);List<Receipt> r=new ArrayList<>();
        for(Entry e:m.entries())try{validateFile(objects.resolve(e.hash),e);r.add(new Receipt(m,e,true));}catch(IOException unavailable){/* only verified bytes are advertised */}
        return Collections.unmodifiableList(r);
    });}
    static final class Snapshot implements AutoCloseable {
        final Receipt receipt;final InputStream bytes;private final Path temp;
        Snapshot(Receipt r,InputStream in,Path p){receipt=r;bytes=in;temp=p;}
        @Override public void close()throws IOException{try{bytes.close();}finally{Files.deleteIfExists(temp);}}
    }
    // Return only a private verified snapshot, not a second read of a mutable
    // original path. This is a local read receipt, not a peer delivery receipt.
    Snapshot openSnapshot(Manifest m,String path,String hash,long bytes)throws IOException{return locked(()->{
        Entry e=exact(m,path,hash,bytes);Path object=versionDir(m).resolve(e.hash);
        need(Files.isRegularFile(object,LinkOption.NOFOLLOW_LINKS),"Object not retained");space(e.bytes);
        Path temp=Files.createTempFile(root,".read-snapshot-",".tmp");boolean owned=false;
        try{
            try(InputStream in=Files.newInputStream(object,LinkOption.NOFOLLOW_LINKS);FileChannel out=FileChannel.open(temp,StandardOpenOption.WRITE,LinkOption.NOFOLLOW_LINKS)){transfer(in,out,e);}
            InputStream verified=Files.newInputStream(temp,LinkOption.NOFOLLOW_LINKS);owned=true;
            return new Snapshot(new Receipt(m,e,true),verified,temp);
        }finally{if(!owned)Files.deleteIfExists(temp);}
    });}
}
