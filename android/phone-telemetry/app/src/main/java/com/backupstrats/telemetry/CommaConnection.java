package com.backupstrats.telemetry;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.pm.PackageManager;
import android.net.*;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.net.wifi.WifiNetworkSpecifier;
import android.net.wifi.ScanResult;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.security.NetworkSecurityPolicy;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.Consumer;
import org.json.JSONObject;

/** Observe manual Comma associations without taking the app or other apps off the public network. */
final class CommaConnection {
    static final int PERMISSION=72;
    private final MainActivity activity;
    private final Consumer<JSONObject> send;
    private final ConnectivityManager connectivity;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService io=Executors.newSingleThreadExecutor(r->new Thread(r,"MAX Comma observations"));
    private final Map<Network,NetworkCapabilities> wifi=new LinkedHashMap<>();
    private final Set<Network> local=new HashSet<>();
    private ConnectivityManager.NetworkCallback retainedWifi;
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
        foreground=false;stopObserving();
    }
    void destroy(){pause();io.shutdownNow();}

    private void unregister(ConnectivityManager.NetworkCallback listener){
        if(listener!=null)try{connectivity.unregisterNetworkCallback(listener);}
        catch(RuntimeException ignored){}
    }

    private void stopReader(){
        if(reader!=null)reader.close();
        reader=null;selected=null;
        releaseWifi();
    }
    private void stopObserving(){
        stopReader();unregister(observer);observer=null;
        wifi.clear();local.clear();
    }

    private boolean fine(){
        return activity.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;
    }
    void authorize(){
        if(permissionPrompt || !enabled || !foreground || !possibleRoute())return;
        List<String> required=new ArrayList<>();
        if(!fine()){
            required.add(Manifest.permission.ACCESS_COARSE_LOCATION);
            required.add(Manifest.permission.ACCESS_FINE_LOCATION);
        }
        if(Build.VERSION.SDK_INT>=33 &&
            activity.checkSelfPermission(Manifest.permission.NEARBY_WIFI_DEVICES)!=PackageManager.PERMISSION_GRANTED)
            required.add(Manifest.permission.NEARBY_WIFI_DEVICES);
        if(required.isEmpty()){stopObserving();observe();return;}
        permissionPrompt=true;
        try{activity.requestPermissions(required.toArray(new String[0]),PERMISSION);}
        catch(RuntimeException denied){permissionPrompt=false;send.accept(CommaReader.status("permission"));}
    }
    void permissions(int request){
        if(request!=PERMISSION)return;
        permissionPrompt=false;stopObserving();observe();
    }
    private boolean possibleRoute(){return !local.isEmpty();}

    private void observe(){
        if(!foreground || !enabled || connectivity==null){stopObserving();return;}
        if(observer!=null){choose();return;}
        // A route lost while the activity was paused generates no callback
        // after resuming. Retire the old observation until a new read succeeds.
        send.accept(CommaReader.status("disconnected"));
        try{
            observer=Build.VERSION.SDK_INT>=31 && fine()
                ?new Observer(ConnectivityManager.NetworkCallback.FLAG_INCLUDE_LOCATION_INFO):new Observer();
            connectivity.registerNetworkCallback(localRequest().build(),observer,main);
        }catch(RuntimeException denied){observer=null;send.accept(CommaReader.status("disconnected"));}
    }

    private final class Observer extends ConnectivityManager.NetworkCallback {
        Observer(){super();}
        @android.annotation.TargetApi(31)
        Observer(int flags){super(flags);}
        @Override public void onCapabilitiesChanged(Network n,NetworkCapabilities caps){
            if(this!=observer)return;
            wifi.put(n,caps);choose();
        }
        @Override public void onLinkPropertiesChanged(Network n,LinkProperties props){
            if(this!=observer)return;
            boolean match=false;
            for(LinkAddress address:props.getLinkAddresses())
                if(CommaHttp.subnet(address.getAddress().getAddress(),address.getPrefixLength())){match=true;break;}
            if(match)local.add(n);else local.remove(n);
            choose();
        }
        @Override public void onLost(Network n){
            if(this!=observer)return;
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
        boolean unknown=false;
        for(Map.Entry<Network,NetworkCapabilities> entry:wifi.entrySet()){
            Network net=entry.getKey();NetworkCapabilities caps=entry.getValue();
            if(!local.contains(net) || !caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    || caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN))continue;
            try{
                WifiInfo info=connectionInfo(caps);
                if(info==null || info.getSSID()==null || WifiManager.UNKNOWN_SSID.equals(info.getSSID())){
                    unknown=true;continue;
                }
                if(!CommaHttp.dedicated(info.getSSID()))continue;
                if(Build.VERSION.SDK_INT>=31 && info.getCurrentSecurityType()!=WifiInfo.SECURITY_TYPE_PSK)continue;
                chosen=net;
                if(net.equals(selected))break;
            }catch(SecurityException denied){unknown=true;}
        }
        if(chosen==null){
            stopReader();
            send.accept(CommaReader.status(unknown?"permission":"disconnected"));
            return;
        }
        if(chosen.equals(selected))return;
        stopReader();
        try{
            if(!NetworkSecurityPolicy.getInstance().isCleartextTrafficPermitted(CommaHttp.ADDRESS))
                throw new SecurityException("Direct access unavailable");
            selected=chosen;
            reader=new CommaReader(new CommaHttp(chosen.getSocketFactory()),io,main,details,send);
            reader.poll();
            retainAssociation(chosen,wifi.get(chosen));
        }catch(RuntimeException denied){stopReader();send.accept(CommaReader.status("disconnected"));}
    }

    // The Comma access point uses the 2.4 GHz band and a device-generated
    // WPA2 key. Supported Android 12+ devices can retain a matching link by
    // band without extracting the saved password or requesting an open AP.
    // Never use a replacement network without rechecking its identity.
    private void retainAssociation(Network authorized,NetworkCapabilities caps){
        if(Build.VERSION.SDK_INT<31)return;
        if(Build.VERSION.SDK_INT>=33 &&
            activity.checkSelfPermission(Manifest.permission.NEARBY_WIFI_DEVICES)!=PackageManager.PERMISSION_GRANTED)return;
        try{
            WifiNetworkSpecifier spec=new WifiNetworkSpecifier.Builder()
                .setBand(ScanResult.WIFI_BAND_24_GHZ).build();
            NetworkRequest request=localRequest().setNetworkSpecifier(spec).build();
            if(!request.canBeSatisfiedBy(caps))return;
            retainedWifi=new ConnectivityManager.NetworkCallback(){
                @Override public void onAvailable(Network net){
                    if(this==retainedWifi && !authorized.equals(net))releaseWifi();
                }
                @Override public void onLost(Network net){if(this==retainedWifi)releaseWifi();}
                @Override public void onUnavailable(){if(this==retainedWifi)retainedWifi=null;}
            };
            connectivity.requestNetwork(request,retainedWifi,main);
        }catch(RuntimeException unsupported){releaseWifi();}
    }
    private void releaseWifi(){unregister(retainedWifi);retainedWifi=null;}
}
