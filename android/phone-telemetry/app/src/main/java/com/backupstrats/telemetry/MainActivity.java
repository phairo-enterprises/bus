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
import java.util.*;

/** MAX owns the only application screen. Android supplies sensors, files and media. */
public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://backupstrats.com";
    private static final String ENTRY = ORIGIN + "/";
    private static final Uri TARGET = Uri.parse(ORIGIN);
    private static final int IMPORT = 71;
    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView game;
    private LegacyStorage storage;
    private EntryReconnect reconnect;
    private boolean failedPage;
    private WebMessagePort channel;
    private int bridgePageSequence;
    // Review-only markers. Never log URL, payload, sensor reading, or private state.
    private void bridgeTrace(String stage){
        if(BuildConfig.DEBUG)android.util.Log.w("MAX-WebView","bridge page="+bridgePageSequence+" "+stage);
    }
    private ValueCallback<Uri[]> picker;
    private RecorderController recorder;
    private AtlasController atlas;
    // The WebView's background resource callback serves only private previews.
    private volatile boolean foreground, connected;
    private volatile NativePanel panel=NativePanel.CLOSED;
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
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setSupportMultipleWindows(false);
        game.setWebViewClient(new HostedGame());
        game.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage message){
                if(BuildConfig.DEBUG && message.message()!=null && message.message().startsWith("Android connection unavailable."))
                    bridgeTrace("web-import-or-bind-error");
                return super.onConsoleMessage(message);
            }
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> cb,FileChooserParams p) {
                if(!foreground || !title(view.getUrl()))return false;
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
            if(!canSend())return;
            try{channel.postMessage(new WebMessage(new JSONObject().put("car",payload).toString()));}
            catch(JSONException|IllegalStateException ignored){}
        });
        storage = new LegacyStorage(this, ORIGIN, () -> {
            reconnect = new EntryReconnect(getSystemService(ConnectivityManager.class), main,
                () -> foreground && !isFinishing() && !isDestroyed(), this::loadEntry);
            loadEntry();
        });
        storage.start();
    }

    private void loadEntry() {
        // Only the entry requires revalidation. The same site worker as a
        // browser handles verified game asset reuse and replacement.
        Map<String,String> headers=new HashMap<>();
        headers.put("Cache-Control","no-cache");
        game.loadUrl(ENTRY,headers);
    }

    private void finishEntry() {
        if(reconnect!=null){reconnect.close();reconnect=null;}
    }

    private static boolean hosted(Uri u) {
        return u!=null && "https".equals(u.getScheme()) && TARGET.getAuthority().equals(u.getEncodedAuthority());
    }

    private static boolean title(String url) {
        if(url==null)return false;
        Uri u=Uri.parse(url);
        return hosted(u) && ("/".equals(u.getEncodedPath()) || "/index.html".equals(u.getEncodedPath()));
    }

    private static boolean fromTitle(WebResourceRequest request) {
        for(Map.Entry<String,String> header:request.getRequestHeaders().entrySet())
            if("Referer".equalsIgnoreCase(header.getKey()))return title(header.getValue());
        return false;
    }

    private final class HostedGame extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u=request.getUrl();
            if(request.isForMainFrame() && request.isRedirect())finishEntry();
            if(hosted(u)) return false;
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
            if(request.isForMainFrame() && !hosted(u))return preview(null);
            String path=u.getEncodedPath();
            if(path==null || !path.startsWith("/__android/"))return null;
            // Never send a preview URL to the public origin. Only a current
            // foreground title can request a private thumbnail by its nonce.
            NativePanel current=panel;
            if(!hosted(u) || !connected || !foreground || !current.atlas() || request.isForMainFrame() ||
               !"GET".equals(request.getMethod()) || !fromTitle(request) ||
               !path.matches("/__android/atlas/[0-9a-f]{32}\\.jpg"))return preview(null);
            byte[] bytes=atlas.preview(path.substring(path.lastIndexOf('/')+1,path.length()-4));
            return preview(connected && foreground && current==panel ? bytes : null);
        }
        @Override public void onPageStarted(WebView view,String url,android.graphics.Bitmap icon){
            if(failedPage && url!=null && url.startsWith("chrome-error:"))return;
            if(BuildConfig.DEBUG){bridgePageSequence++;bridgeTrace("start title="+title(url));}
            if(!ENTRY.equals(url) || failedPage)finishEntry();
            failedPage=false;
            disconnect();
        }
        @Override public void onReceivedError(WebView view,WebResourceRequest request,WebResourceError error){
            if(!request.isForMainFrame())return;
            failedPage=true;
            int code=error.getErrorCode();
            if(BuildConfig.DEBUG)android.util.Log.w("MAX-WebView","main load error="+code);
            if(reconnect!=null && !request.isRedirect() && "GET".equals(request.getMethod()) &&
                ENTRY.equals(request.getUrl().toString()) &&
                (code==ERROR_HOST_LOOKUP || code==ERROR_CONNECT || code==ERROR_TIMEOUT)){
                reconnect.awaitRoute();
            }else finishEntry();
        }
        @Override public void onReceivedHttpError(WebView view,WebResourceRequest request,WebResourceResponse response){
            if(!request.isForMainFrame())return;
            failedPage=true;
            if(BuildConfig.DEBUG)android.util.Log.w("MAX-WebView","main HTTP status="+response.getStatusCode());
            finishEntry();
        }
        @Override public void doUpdateVisitedHistory(WebView view,String url,boolean reload){
            if(!title(url))disconnect();
        }
        @Override public void onPageFinished(WebView view,String url){
            if(BuildConfig.DEBUG)bridgeTrace("finish failed="+failedPage+" title="+title(url)+
                " current="+Objects.equals(url,view.getUrl())+" existing="+(channel!=null));
            if(failedPage || !title(url) || !url.equals(view.getUrl()) || channel!=null)return;
            finishEntry();
            WebMessagePort[] pair=view.createWebMessageChannel();
            channel=pair[0];
            channel.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                @Override public void onMessage(WebMessagePort port, WebMessage m){
                    if(port!=channel || !title(view.getUrl()) || m.getData()==null || m.getData().length()>65536)return;
                    if("ready".equals(m.getData())){connected=true;bridgeTrace("ready-ack");return;}
                    if(!connected)return;
                    try {
                        JSONObject data=new JSONObject(m.getData());
                        String action=data.getString("action");
                        JSONObject args=data.getJSONObject("args");
                        if(action.equals("native.view")){
                            NativePanel next=panel.select(args.getString("panel"),data.getInt("visit"));
                            if(panel==next)return;
                            panel=next;lastRecorder="";lastAtlas=null;
                        }else if(action.equals("car.watch")){
                            // Visibility callbacks may race Activity.onResume.
                            // The reader starts only in the foreground.
                            car.watch(args.optBoolean("enabled",false),args.optBoolean("details",false));
                            return;
                        }else if(!foreground){
                            return;
                        }else if(action.equals("car.permission")){
                            car.authorize();
                            return;
                        }else if(!panel.accepts(action,data.getInt("visit"))){
                            return;
                        }else if(panel.atlas()){
                            if(!RecorderController.erasing())atlas.command(action,args);
                        } else recorder.command(action,args);
                        refreshEngine();
                    }catch(JSONException ignored){}
                }
            });
            view.postWebMessage(new WebMessage("max.android.v1",new WebMessagePort[]{pair[1]}),TARGET);
            bridgeTrace("posted-port");
        }
    }
    private static WebResourceResponse preview(byte[] bytes){
        Map<String,String> headers=new HashMap<>();
        headers.put("Cache-Control","no-store");
        headers.put("X-Content-Type-Options","nosniff");
        headers.put("Referrer-Policy","no-referrer");
        headers.put("Cross-Origin-Resource-Policy","same-origin");
        return new WebResourceResponse("image/jpeg",null,bytes==null?404:200,
            bytes==null?"Not found":"OK",headers,new ByteArrayInputStream(bytes==null?new byte[0]:bytes));
    }

    private final Runnable update=new Runnable(){
        @Override public void run(){
            if(!panel.active() || !canSend())return;
            try {
                JSONObject next=panel.atlas()?atlas.snapshot():recorder.snapshot();
                String serialized=panel.atlas()?null:next.toString();
                if(panel.atlas()?next!=lastAtlas:!serialized.equals(lastRecorder)){
                    JSONObject changed=new JSONObject().put("visit",panel.visit).put(panel.name,next);
                    channel.postMessage(new WebMessage(changed.toString()));
                    if(panel.atlas())lastAtlas=next;
                    else lastRecorder=serialized;
                }
            }catch(JSONException|IllegalStateException ignored){}
            // Atlas publishes on changes. Only the visible walking display
            // polls an independently running native recorder.
            if(!panel.atlas())main.postDelayed(this,600);
        }
    };
    private boolean canSend(){return connected && foreground && channel!=null && title(game.getUrl());}
    void refreshEngine(){main.removeCallbacks(update);if(panel.active() && canSend())main.post(update);}
    boolean resetAtlas(){return atlas.reset();}
    private void disconnect(){
        if(BuildConfig.DEBUG && channel!=null)bridgeTrace("disconnect connected="+connected);
        connected=false;panel=NativePanel.CLOSED;main.removeCallbacks(update);
        if(car!=null)car.disconnect();
        if(channel!=null){channel.close();channel=null;}
        if(picker!=null){picker.onReceiveValue(null);picker=null;}
        lastRecorder="";lastAtlas=null;
    }
    @Override protected void onResume(){
        super.onResume();foreground=true;game.onResume();refreshEngine();
        if(reconnect!=null)reconnect.resume();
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
        if(r==CommaScanner.CAPTURE){car.scanResult(code);return;}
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
        if(u!=null && "content".equals(u.getScheme()) && !(getPackageName()+".atlas.capture").equals(u.getAuthority())
                && !(getPackageName()+".comma.scan").equals(u.getAuthority()))
            out.add(u);
    }
    @Override protected void onDestroy(){
        storage.cancel();
        finishEntry();
        disconnect();
        car.destroy();
        recorder.destroy();atlas.destroy();
        ((ViewGroup)game.getParent()).removeView(game);game.destroy();
        super.onDestroy();
    }
}
