package com.backupstrats.telemetry;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.pm.PackageManager;
import android.net.*;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.net.wifi.WifiNetworkSpecifier;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.security.NetworkSecurityPolicy;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.Consumer;
import org.json.JSONObject;

/** Own an app-local Wi-Fi request. Only World Trails sockets use the returned network. */
final class CommaConnection {
    static final int PERMISSION=72;
    private final CommaScanner scanner=new CommaScanner();
    private final MainActivity activity;
    private final Consumer<JSONObject> send;
    private final ConnectivityManager connectivity;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService io=Executors.newSingleThreadExecutor(r->new Thread(r,"MAX Comma observations"));
    private final Map<Network,NetworkCapabilities> wifi=new LinkedHashMap<>();
    private final Set<Network> local=new HashSet<>();
    private static final int APPROVAL_MS=60_000;
    private static final int INTERRUPTION_MS=15_000;
    // The exact request is private to this page's lifetime. No credential
    // passes through the WebView, an Intent, preferences, files or logs.
    private NetworkRequest privateRequest;
    private String expected;
    private int visit;
    private boolean scanAfterGrant,scanning,awaitingApproval;
    private final Runnable expired=()->{if(awaitingApproval)failed();};
    private long retainUntil;
    private final Runnable releaseRetained=()->{if(retainUntil!=0)stopObserving();};
    private Observer observer;
    private Network selected;
    private CommaReader reader;
    private boolean enabled,foreground,details,permissionPrompt;

    CommaConnection(MainActivity activity,Consumer<JSONObject> send){
        this.activity=activity;this.send=send;
        connectivity=activity.getSystemService(ConnectivityManager.class);
    }

    static NetworkRequest.Builder localRequest(){
        return new NetworkRequest.Builder()
            .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
            .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
    }

    void watch(boolean next,boolean more){
        if(enabled==next && details==more)return;
        if(!next && foreground){disconnect();return;}
        enabled=next;
        if(more!=details){details=more;stopReader();}
        observe();
    }

    void resume(){
        foreground=true;
        // WebView owns public traffic on Android's normal connection. Only
        // the local observation reader ever uses a network-specific socket.
        observe();
    }

    void pause(){
        foreground=false;suspend();
    }
    void disconnect(){
        ++visit;
        if(scanning)scanner.cancel(activity);
        enabled=details=permissionPrompt=scanAfterGrant=scanning=false;
        forgetRequest();
    }
    void destroy(){disconnect();foreground=false;io.shutdownNow();}

    private void suspend(){
        // Android can publish the grant before a chooser covers MAX.
        // Stop telemetry immediately. Keep only the existing app request
        // through a short interruption, without extending the grant timer.
        if(observer==null || privateRequest==null){stopObserving();return;}
        stopReader();
        if(!awaitingApproval && retainUntil==0){
            retainUntil=SystemClock.elapsedRealtime()+INTERRUPTION_MS;
            main.postDelayed(releaseRetained,INTERRUPTION_MS);
        }
    }
    private void cancelRetention(){
        main.removeCallbacks(releaseRetained);
        retainUntil=0;
    }

    private void unregister(ConnectivityManager.NetworkCallback listener){
        if(listener!=null)try{connectivity.unregisterNetworkCallback(listener);}
        catch(RuntimeException ignored){}
    }

    private void stopReader(){
        if(reader!=null)reader.close();
        reader=null;selected=null;
    }
    private void stopObserving(){
        stopReader();
        cancelRetention();
        Observer old=observer;observer=null;unregister(old);
        main.removeCallbacks(expired);awaitingApproval=false;
        wifi.clear();local.clear();
    }
    private void forgetRequest(){stopObserving();privateRequest=null;expected=null;}
    private void failed(){
        // A failed request must never select a different nearby Comma.
        stopObserving();privateRequest=null;
        if(foreground && enabled)observe();
    }
    private void waitForLink(){
        if(awaitingApproval)return;
        awaitingApproval=true;
        main.postDelayed(expired,APPROVAL_MS);
    }

    private boolean fine(){
        return activity.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;
    }
    private boolean nearby(){
        return Build.VERSION.SDK_INT<33 ||
            activity.checkSelfPermission(Manifest.permission.NEARBY_WIFI_DEVICES)==PackageManager.PERMISSION_GRANTED;
    }
    private boolean independentDefault(){
        try{
            Network n=connectivity.getActiveNetwork();
            if(n==null || local.contains(n))return false;
            NetworkCapabilities caps=connectivity.getNetworkCapabilities(n);
            return caps!=null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        }catch(RuntimeException unavailable){return false;}
    }
    void authorize(){
        if(permissionPrompt || scanning || awaitingApproval || !enabled || !foreground || connectivity==null)return;
        // A manual join with missing SSID permission can still be discovered.
        // A missing link, or a Comma displacing internet, needs an exact request.
        scanAfterGrant=local.isEmpty() || !independentDefault() || fine();
        List<String> required=new ArrayList<>();
        if(!fine()){
            required.add(Manifest.permission.ACCESS_COARSE_LOCATION);
            required.add(Manifest.permission.ACCESS_FINE_LOCATION);
        }
        if(Build.VERSION.SDK_INT>=33 && !nearby())
            required.add(Manifest.permission.NEARBY_WIFI_DEVICES);
        forgetRequest();
        if(required.isEmpty()){observe();return;}
        permissionPrompt=true;
        try{activity.requestPermissions(required.toArray(new String[0]),PERMISSION);}
        catch(RuntimeException denied){permissionPrompt=scanAfterGrant=false;observe();}
    }
    void permissions(int request){
        if(request!=PERMISSION || !permissionPrompt)return;
        permissionPrompt=false;
        if(!fine() || !nearby())scanAfterGrant=false;
        observe();
    }

    void scanResult(int code){scanner.finish(activity,code);}
    private void scan(){
        scanAfterGrant=false;
        scanning=true;
        int origin=visit;
        try{
            scanner.start(activity,pair->{
                if(origin!=visit || !scanning)return;
                scanning=false;
                if(pair!=null && fine() && nearby()){
                    try{
                        WifiNetworkSpecifier spec=new WifiNetworkSpecifier.Builder()
                            .setSsid(pair.ssid).setWpa2Passphrase(pair.passphrase).build();
                        privateRequest=localRequest().setNetworkSpecifier(spec).build();
                        expected=pair.ssid;
                    }catch(RuntimeException invalid){forgetRequest();}
                }
                observe();
            });
        }catch(RuntimeException unavailable){scanning=false;failed();}
    }

    private void observe(){
        if(!foreground || !enabled || connectivity==null){suspend();return;}
        if(permissionPrompt || scanning)return;
        if(scanAfterGrant){scan();return;}
        if(privateRequest!=null && (!fine() || !nearby())){failed();return;}
        if(retainUntil!=0){
            // Handler delays exclude deep sleep. Never resume an expired hold.
            if(SystemClock.elapsedRealtime()>=retainUntil)stopObserving();
            else{
                cancelRetention();
                send.accept(CommaReader.status("stale"));
            }
        }
        if(observer!=null){choose();return;}
        // A route lost while the activity was paused generates no callback
        // after resuming. Retire the old observation until a new read succeeds.
        send.accept(CommaReader.status(privateRequest==null?"permission":"disconnected"));
        try{
            observer=Build.VERSION.SDK_INT>=31 && fine()
                ?new Observer(ConnectivityManager.NetworkCallback.FLAG_INCLUDE_LOCATION_INFO):new Observer();
            if(privateRequest==null)connectivity.registerNetworkCallback(localRequest().build(),observer,main);
            else{
                waitForLink();
                connectivity.requestNetwork(privateRequest,observer,main,APPROVAL_MS);
            }
        }catch(RuntimeException denied){
            if(privateRequest!=null)failed();
            else{stopObserving();send.accept(CommaReader.status("permission"));}
        }
    }

    private final class Observer extends ConnectivityManager.NetworkCallback {
        private Network granted;
        Observer(){super();}
        @android.annotation.TargetApi(31)
        Observer(int flags){super(flags);}
        @Override public void onAvailable(Network n){
            if(this!=observer || privateRequest==null)return;
            if(!n.equals(granted)){
                stopReader();wifi.clear();local.clear();
                waitForLink();
                granted=n;
            }
        }
        @Override public void onUnavailable(){
            if(this==observer && privateRequest!=null)failed();
        }
        private boolean current(Network n){
            return this==observer && (privateRequest==null || n.equals(granted));
        }
        @Override public void onCapabilitiesChanged(Network n,NetworkCapabilities caps){
            if(!current(n))return;
            wifi.put(n,caps);choose();
        }
        @Override public void onLinkPropertiesChanged(Network n,LinkProperties props){
            if(!current(n))return;
            boolean match=false;
            for(LinkAddress address:props.getLinkAddresses())
                if(CommaHttp.subnet(address.getAddress().getAddress(),address.getPrefixLength())){match=true;break;}
            if(match)local.add(n);else local.remove(n);
            choose();
        }
        @Override public void onLost(Network n){
            if(!current(n))return;
            if(privateRequest!=null){
                // Loss of the current grant is final. Late callbacks for a
                // replaced network are ignored by current(n) above.
                failed();
                return;
            }
            wifi.remove(n);local.remove(n);choose();
        }
    }

    @SuppressWarnings("deprecation")
    @SuppressLint("MissingPermission")
    private WifiInfo connectionInfo(NetworkCapabilities caps){
        if(caps.getTransportInfo() instanceof WifiInfo)return (WifiInfo)caps.getTransportInfo();
        if(Build.VERSION.SDK_INT>=31)return null;
        WifiManager manager=activity.getApplicationContext().getSystemService(WifiManager.class);
        return manager==null?null:manager.getConnectionInfo();
    }

    private void choose(){
        if(!foreground || !enabled)return;
        Network chosen=null;
        for(Map.Entry<Network,NetworkCapabilities> entry:wifi.entrySet()){
            Network net=entry.getKey();NetworkCapabilities caps=entry.getValue();
            if(!local.contains(net) || !caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    || caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN))continue;
            try{
                WifiInfo info=connectionInfo(caps);
                if(info==null || info.getSSID()==null || WifiManager.UNKNOWN_SSID.equals(info.getSSID())){
                    continue;
                }
                if(!CommaHttp.dedicated(info.getSSID()))continue;
                if(expected!=null && !CommaJoin.matches(expected,info.getSSID()))continue;
                if(Build.VERSION.SDK_INT>=31 && info.getCurrentSecurityType()!=WifiInfo.SECURITY_TYPE_PSK)continue;
                chosen=net;
                if(net.equals(selected))break;
            }catch(SecurityException denied){continue;}
        }
        if(chosen==null){
            stopReader();
            if(!awaitingApproval && privateRequest!=null){failed();return;}
            send.accept(CommaReader.status(awaitingApproval?"disconnected":"permission"));
            return;
        }
        if(chosen.equals(selected))return;
        stopReader();
        try{
            if(!NetworkSecurityPolicy.getInstance().isCleartextTrafficPermitted(CommaHttp.ADDRESS))
                throw new SecurityException("Direct access unavailable");
            selected=chosen;
            main.removeCallbacks(expired);awaitingApproval=false;
            reader=new CommaReader(new CommaHttp(chosen.getSocketFactory()),io,main,details,this::reading);
            reader.poll();
        }catch(RuntimeException denied){
            if(privateRequest!=null)failed();
            else{stopReader();send.accept(CommaReader.status("permission"));}
        }
    }

    private void reading(JSONObject data){
        if(!foreground || !enabled || selected==null)return;
        // Keep the existing pairing action reachable on a Settings join
        // with no independent internet. Never suppress a measured frame.
        String state=data.optString("state");
        if(privateRequest==null && ("waiting".equals(state) || "disconnected".equals(state))
                && !independentDefault())send.accept(CommaReader.status("permission"));
        else send.accept(data);
    }
}
