package com.backupstrats.telemetry;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.*;
import android.content.pm.ApplicationInfo;
import android.graphics.Insets;
import android.net.*;
import android.os.*;
import android.view.*;
import android.webkit.*;

import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.zip.ZipFile;

/** MAX owns the only application screen. Android supplies sensors, files and media. */
public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final Uri TARGET = Uri.parse(ORIGIN);
    private static final int IMPORT = 71;
    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView game;
    private WebMessagePort channel;
    private ValueCallback<Uri[]> picker;
    private RecorderController recorder;
    private AtlasController atlas;
    private ZipFile engine;
    private boolean foreground, connected;
    private String lastRecorder = "";
    private JSONObject lastAtlas;
    private CommaConnection car;

    @Override @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        recorder = new RecorderController(this);
        atlas = new AtlasController(this);
        recorder.restore(state,getIntent());
        atlas.restore(state);
        engine = EngineStore.open(this);
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0)
            WebView.setWebContentsDebuggingEnabled(true);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        game = new WebView(this);
        ViewGroup frame = new android.widget.FrameLayout(this);
        frame.addView(game, new ViewGroup.LayoutParams(-1,-1));
        if (Build.VERSION.SDK_INT >= 30) {
            frame.setOnApplyWindowInsetsListener((v,insets)->{
                Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(frame);
        game.setBackgroundColor(android.graphics.Color.BLACK);
        WebSettings s=game.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowContentAccess(false);
        s.setAllowFileAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setSupportMultipleWindows(false);
        game.setWebViewClient(new LocalGame());
        game.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> cb,FileChooserParams p) {
                if (picker != null) picker.onReceiveValue(null);
                picker=cb;
                Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*")
                    .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_LOCAL_ONLY,true);
                if(p.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE)pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
                try { startActivityForResult(pick,IMPORT); }
                catch(ActivityNotFoundException ex) { picker=null;cb.onReceiveValue(null); }
                return true;
            }
        });
        car=new CommaConnection(this,payload->{
            if(!connected||!foreground||channel==null)return;
            try{channel.postMessage(new WebMessage(new JSONObject().put("car",payload).toString()));}
            catch(JSONException|IllegalStateException ignored){}
        });
        game.loadUrl(ORIGIN+"/");
    }

    private static boolean local(Uri u) {
        return u!=null && "https".equals(u.getScheme()) && TARGET.getAuthority().equals(u.getEncodedAuthority());
    }

    private final class LocalGame extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u=request.getUrl();
            if(local(u)) return false;
            if (request.isForMainFrame() && request.hasGesture()) {
                Intent i=new Intent(Intent.ACTION_VIEW,u);
                if (CommaHandoff.from(i)!=null) {
                    setIntent(i);recorder.receive(i);
                } else if ("https".equals(u.getScheme())) {
                    try {startActivity(i);}catch(ActivityNotFoundException ignored){}
                }
            }
            return true;
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u=request.getUrl();
            if(!local(u)||!"GET".equals(request.getMethod()))return response(null,"text/plain");
            String path=u.getPath();
            if(path==null || path.contains("..") || path.indexOf('\\')>=0 || !path.startsWith("/"))
                return response(null,"text/plain");
            try {
                if(path.equals("/__android/native-max.js"))
                    return response(getAssets().open("native-max.js"),"text/javascript");
                if(path.matches("/__android/atlas/[0-9a-f]{32}\\.jpg")){
                    String id=path.substring(path.lastIndexOf('/')+1,path.length()-4);
                    byte[] bytes=atlas.preview(id);
                    return response(bytes==null?null:new ByteArrayInputStream(bytes),"image/jpeg");
                }
                if(path.endsWith("/"))path+="index.html";
                if(path.equals("/index.html")){
                    String html=new String(EngineStore.bytes(engine,"assets/max/index.html",1024*1024),StandardCharsets.UTF_8);
                    String init="<script src=\"/__android/native-max.js\"></script>";
                    return response(new ByteArrayInputStream(html.replace("<head>","<head>"+init).getBytes(StandardCharsets.UTF_8)),"text/html");
                }
                java.util.zip.ZipEntry entry=engine.getEntry("assets/max"+path);
                return response(entry==null?null:engine.getInputStream(entry),mime(path));
            }catch(IOException|IllegalStateException e){return response(null,"text/plain");}
        }
        @Override public void onPageStarted(WebView view,String url,android.graphics.Bitmap icon){disconnect();}
        @Override public void onPageFinished(WebView view,String url){
            Uri u=Uri.parse(url);
            if(!local(u) || !("/".equals(u.getPath())||"/index.html".equals(u.getPath())) || channel!=null)return;
            WebMessagePort[] pair=view.createWebMessageChannel();
            channel=pair[0];
            channel.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                @Override public void onMessage(WebMessagePort port, WebMessage m){
                    if(port!=channel || m.getData()==null || m.getData().length()>65536)return;
                    if("ready".equals(m.getData())){connected=true;refreshEngine();return;}
                    if(!foreground||!connected)return;
                    try {
                        JSONObject data=new JSONObject(m.getData());
                        String action=data.getString("action");
                        JSONObject args=data.getJSONObject("args");
                        if(action.equals("car.watch")){
                            car.watch(args.optBoolean("enabled",false),args.optBoolean("details",false));
                        }else if(action.equals("car.permission")){
                            car.authorize();
                        }else if(action.startsWith("atlas.")){
                            if(!RecorderController.erasing())atlas.command(action,args);
                        } else recorder.command(action,args);
                        refreshEngine();
                    }catch(JSONException ignored){}
                }
            });
            view.postWebMessage(new WebMessage("max.android.v1",new WebMessagePort[]{pair[1]}),TARGET);
        }
    }
    private static String mime(String path){
        String ext=path.substring(path.lastIndexOf('.')+1).toLowerCase(Locale.ROOT);
        switch(ext){
            case "js":case "mjs":return "text/javascript";
            case "json":case "webmanifest":return "application/json";
            case "css":return "text/css";
            case "html":return "text/html";
            case "wasm":return "application/wasm";
            default:String value=MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                return value==null?"application/octet-stream":value;
        }
    }
    private static WebResourceResponse response(InputStream body,String type){
        Map<String,String> headers=new HashMap<>();
        headers.put("Cache-Control","no-store");
        headers.put("X-Content-Type-Options","nosniff");
        headers.put("Referrer-Policy","no-referrer");
        if(type.equals("text/html"))headers.put("Content-Security-Policy",
                "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "+
                "img-src 'self' blob: data:; media-src 'self' blob: data:; worker-src 'self' blob:; "+
                "font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'self'");
        return new WebResourceResponse(type,type.startsWith("text/")?"UTF-8":null,body==null?404:200,
            body==null?"Not found":"OK",headers,body==null?new ByteArrayInputStream(new byte[0]):body);
    }

    private final Runnable update=new Runnable(){
        @Override public void run(){
            if(!connected||!foreground||channel==null)return;
            try {
                JSONObject next=recorder.snapshot(), media=atlas.snapshot();
                String serialized=next.toString();
                JSONObject changed=new JSONObject();
                if(!serialized.equals(lastRecorder))changed.put("recorder",next);
                if(media!=lastAtlas)changed.put("atlas",media);
                if(changed.length()>0)channel.postMessage(new WebMessage(changed.toString()));
                lastRecorder=serialized;lastAtlas=media;
            }catch(JSONException|IllegalStateException ignored){}
            main.postDelayed(this,600);
        }
    };
    void refreshEngine(){main.removeCallbacks(update);if(foreground&&connected)main.post(update);}
    boolean resetAtlas(){return atlas.reset();}
    private void disconnect(){
        connected=false;main.removeCallbacks(update);
        if(car!=null)car.watch(false,false);
        if(channel!=null){channel.close();channel=null;}
        lastRecorder="";lastAtlas=null;
    }
    @Override protected void onResume(){
        super.onResume();foreground=true;game.onResume();refreshEngine();
        car.resume();
    }
    @Override protected void onPause(){
        foreground=false;main.removeCallbacks(update);
        car.pause();
        game.onPause();super.onPause();
    }
    @Override protected void onNewIntent(Intent i){
        super.onNewIntent(i);
        if(CommaHandoff.from(i)!=null){setIntent(i);recorder.receive(i);}
    }
    @Override protected void onSaveInstanceState(Bundle out){
        super.onSaveInstanceState(out);recorder.save(out);atlas.save(out);
    }
    @Override public void onRequestPermissionsResult(int r,String[] p,int[] g){
        super.onRequestPermissionsResult(r,p,g);car.permissions(r);recorder.permissions(r,p,g);refreshEngine();
    }
    @Override protected void onActivityResult(int r,int code,Intent data){
        super.onActivityResult(r,code,data);
        if(r==IMPORT&&picker!=null){
            ArrayList<Uri> selected=new ArrayList<>();
            if(code==RESULT_OK&&data!=null){
                if(data.getClipData()!=null){
                    ClipData clips=data.getClipData();
                    for(int i=0;i<clips.getItemCount();i++)addDocument(selected,clips.getItemAt(i).getUri());
                }else addDocument(selected,data.getData());
            }
            picker.onReceiveValue(selected.isEmpty()?null:selected.toArray(new Uri[0]));picker=null;
        }
        recorder.result(r,code,data);atlas.result(r,code,data);refreshEngine();
    }
    private void addDocument(List<Uri> out,Uri u){
        if(u!=null && "content".equals(u.getScheme()) && !(getPackageName()+".atlas.capture").equals(u.getAuthority()))
            out.add(u);
    }
    @Override protected void onDestroy(){
        disconnect();
        car.destroy();
        if(picker!=null)picker.onReceiveValue(null);
        recorder.destroy();atlas.destroy();
        ((ViewGroup)game.getParent()).removeView(game);game.destroy();
        try{engine.close();}catch(IOException ignored){}
        super.onDestroy();
    }
}
