// Private typed native-host adapter, C#5. This file DOES NOT construct an
// ADB adapter, bind WebView events, start a server, connect a socket or
// enable the separately reviewed native startup gate.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace MAX.PrivatePhoneProof {

// All five fields come from a trusted native WebView host, NOT its JSON
// message. Native document object must be replaced on each navigation.
internal sealed class HostDocumentContext {
    internal readonly object DocumentIdentity;
    internal readonly long Navigation;
    internal readonly string Source, CurrentTopLevelSource;
    internal readonly bool IsTopLevel;
    internal HostDocumentContext(object identity,long navigation,string source,string currentSource,bool topLevel){
        DocumentIdentity=identity;Navigation=navigation;Source=source;
        CurrentTopLevelSource=currentSource;IsTopLevel=topLevel;
    }
}
internal enum ViewVerb { Discover=1, StartView=2, Read=3, Stop=4 }
internal sealed class ViewBridgeRequest {
    // This is a typed DTO only. Event JSON parser is intentionally not wired.
    internal readonly long Sequence;
    internal readonly ViewVerb Verb;
    internal readonly string OfferId,SessionId,GestureCapability;
    internal ViewBridgeRequest(long sequence,ViewVerb verb,string offerId=null,string sessionId=null,string gestureCapability=null){
        Sequence=sequence;Verb=verb;OfferId=offerId;SessionId=sessionId;GestureCapability=gestureCapability;
    }
}
internal sealed class ViewBridgeReply {
    public long Sequence {get;private set;}
    public string State {get;private set;}
    public DeviceOffer[] Offers {get;private set;}
    public string SessionId {get;private set;}
    public string ChunkBase64 {get;private set;}
    public int ByteLength {get;private set;}
    internal ViewBridgeReply(long sequence,string state,DeviceOffer[] offers=null,string sessionId=null,string chunk=null,int byteLength=0){
        Sequence=sequence;State=state;Offers=offers;SessionId=sessionId;ChunkBase64=chunk;ByteLength=byteLength;
    }
}

// This exact authority instance must also have been injected when the
// reviewed host created its ViewTransport. A WebView cannot arm it directly.
internal sealed class BridgedGestureAuthority : IViewAuthority {
    readonly object gate=new object();
    readonly Func<string,CancellationToken,Task<bool>> confirmNativeView;
    string armed;
    bool invalidated;
    internal BridgedGestureAuthority(Func<string,CancellationToken,Task<bool>> nativeConfirmation){
        if(nativeConfirmation==null)throw new ArgumentNullException("nativeConfirmation");
        confirmNativeView=nativeConfirmation;
    }
    internal bool ArmTransportStart(string offerId){
        lock(gate){
            if(invalidated||armed!=null)return false;
            armed=offerId;return true;
        }
    }
    public bool ConsumeGesture(string offerId){
        lock(gate){
            if(invalidated||armed==null||armed!=offerId)return false;
            armed=null;return true;
        }
    }
    internal void Disarm(string offerId){lock(gate){if(armed==offerId)armed=null;}}
    internal void Invalidate(){lock(gate){invalidated=true;armed=null;}}
    public async Task<bool> ConfirmViewAsync(string label,CancellationToken token){
        lock(gate){if(invalidated)return false;}
        token.ThrowIfCancellationRequested();
        bool allowed=await confirmNativeView(label,token);
        token.ThrowIfCancellationRequested();
        lock(gate){return allowed&&!invalidated;}
    }
}

internal sealed class TrustedViewBridge {
    const long MaxSequence=9007199254740991L; // JS exact integer ceiling
    const int MaxOffers=64, MaxViews=16, MaxChunk=64*1024;
    static readonly long PermitLifetime=TimeSpan.FromSeconds(10).Ticks;
    readonly object gate=new object();
    readonly HostDocumentContext bound;
    readonly string boundSource;
    readonly ViewTransport transport;
    readonly BridgedGestureAuthority authority;
    // Native callbacks, not flags supplied by website script. The first
    // re-reads the current UI/top-level navigation; the second consumes an
    // actual one-use native user gesture for the indicated choice.
    readonly Func<HostDocumentContext,bool> nativeCurrent;
    readonly Func<HostDocumentContext,ViewVerb,string,bool> consumeNativeGesture;
    readonly Func<long> now;
    readonly CancellationTokenSource documentStop=new CancellationTokenSource();
    readonly Dictionary<string,Permit> permits=new Dictionary<string,Permit>();
    readonly HashSet<string> offers=new HashSet<string>();
    readonly Dictionary<string,Lease> views=new Dictionary<string,Lease>();
    long lastSequence;
    bool closed,discoverBusy,startBusy;
    Task<ViewReceipt[]> invalidating;

    sealed class Permit {
        internal readonly ViewVerb Verb;
        internal readonly string Offer;
        internal readonly long Expiry;
        internal Permit(ViewVerb verb,string offer,long expiry){Verb=verb;Offer=offer;Expiry=expiry;}
    }
    sealed class Lease {
        internal bool Reading;
    }
    internal TrustedViewBridge(HostDocumentContext document,ViewTransport injectedTransport,BridgedGestureAuthority sharedAuthority,
        Func<HostDocumentContext,bool> currentTopLevelNativeDocument,
        Func<HostDocumentContext,ViewVerb,string,bool> consumeVerifiedNativeGesture,
        Func<long> monotonicTicks=null){
        if(document==null||document.DocumentIdentity==null||document.Navigation<=0||!document.IsTopLevel||
           !TrustedLocation(document.Source)||!TrustedLocation(document.CurrentTopLevelSource)||
           !SameLocation(document.Source,document.CurrentTopLevelSource))
            throw new InvalidOperationException("A trusted top-level MAX document is required.");
        if(injectedTransport==null||sharedAuthority==null||!injectedTransport.UsesAuthority(sharedAuthority)||
           currentTopLevelNativeDocument==null||consumeVerifiedNativeGesture==null)
            throw new InvalidOperationException("The reviewed host must inject its exact transport, authority, and native gates.");
        bound=document;boundSource=Canonical(document.Source);transport=injectedTransport;authority=sharedAuthority;
        nativeCurrent=currentTopLevelNativeDocument;consumeNativeGesture=consumeVerifiedNativeGesture;
        now=monotonicTicks??MonotonicTicks;
        if(!nativeCurrent(document))throw new InvalidOperationException("The native document is stale.");
    }
    static long MonotonicTicks(){return (long)(Stopwatch.GetTimestamp()*(TimeSpan.TicksPerSecond/(double)Stopwatch.Frequency));}
    static string Canonical(string value){return new Uri(value,UriKind.Absolute).AbsoluteUri;}
    static bool SameLocation(string a,string b){return String.Equals(Canonical(a),Canonical(b),StringComparison.Ordinal);}
    static bool TrustedLocation(string source){
        Uri uri;
        return Uri.TryCreate(source,UriKind.Absolute,out uri)&&
          uri.Scheme==Uri.UriSchemeHttps&&String.Equals(uri.IdnHost,"backupstrats.com",StringComparison.OrdinalIgnoreCase)&&
          uri.Port==443&&uri.UserInfo.Length==0&&
          (uri.AbsolutePath=="/"||uri.AbsolutePath=="/index.html");
    }
    static bool Opaque(string id){return id!=null&&Regex.IsMatch(id,@"\A[a-f0-9]{32}\z");}
    bool CurrentLocked(HostDocumentContext message){
        return !closed&&message!=null&&message.IsTopLevel&&Object.ReferenceEquals(message.DocumentIdentity,bound.DocumentIdentity)&&
          message.Navigation==bound.Navigation&&TrustedLocation(message.Source)&&TrustedLocation(message.CurrentTopLevelSource)&&
          Canonical(message.Source)==boundSource&&Canonical(message.CurrentTopLevelSource)==boundSource&&nativeCurrent(message);
    }
    bool Current(HostDocumentContext message){lock(gate){return CurrentLocked(message);}}
    void PurgeExpired(long timestamp){
        foreach(var id in permits.Where(pair=>pair.Value.Expiry<=timestamp).Select(pair=>pair.Key).ToArray())permits.Remove(id);
    }
    // NOT a request verb. A separate native gesture router can issue this
    // only after its actual trusted gesture callback consumes the event.
    // No read/stop requires another prompt; they act solely on live leases.
    internal string IssueNativeGestureCapability(HostDocumentContext message,ViewVerb verb,string offerId=null){
        lock(gate){
            if(!CurrentLocked(message))return null;
            if(verb==ViewVerb.Discover){if(offerId!=null)return null;}
            else if(verb==ViewVerb.StartView){if(!Opaque(offerId)||!offers.Contains(offerId))return null;}
            else return null;
            if(!consumeNativeGesture(message,verb,offerId)||!CurrentLocked(message))return null;
            long timestamp=now();PurgeExpired(timestamp);
            // Replace the previous permit for this exact choice, and bound
            // total retained permits even if many offers remain unused.
            foreach(var id in permits.Where(pair=>pair.Value.Verb==verb&&pair.Value.Offer==offerId).Select(pair=>pair.Key).ToArray())permits.Remove(id);
            if(permits.Count>=MaxOffers+1||timestamp<0||timestamp>long.MaxValue-PermitLifetime)return null;
            string token=Guid.NewGuid().ToString("N");
            permits.Add(token,new Permit(verb,offerId,timestamp+PermitLifetime));return token;
        }
    }
    bool ConsumePermitLocked(ViewBridgeRequest request){
        long timestamp=now();PurgeExpired(timestamp);Permit permit;
        if(!Opaque(request.GestureCapability)||!permits.TryGetValue(request.GestureCapability,out permit))return false;
        // One attempt burns the capability, including wrong choice/verb.
        permits.Remove(request.GestureCapability);
        return permit.Expiry>timestamp&&permit.Verb==request.Verb&&permit.Offer==request.OfferId;
    }
    static bool Shape(ViewBridgeRequest r){
        switch(r.Verb){
            case ViewVerb.Discover:return r.OfferId==null&&r.SessionId==null&&Opaque(r.GestureCapability);
            case ViewVerb.StartView:return Opaque(r.OfferId)&&r.SessionId==null&&Opaque(r.GestureCapability);
            case ViewVerb.Read:case ViewVerb.Stop:return r.OfferId==null&&Opaque(r.SessionId)&&r.GestureCapability==null;
            default:return false;
        }
    }
    static ViewBridgeReply Status(ViewBridgeRequest request,string state,string sessionId=null){return new ViewBridgeReply(request.Sequence,state,sessionId:sessionId);}
    bool Deliver(HostDocumentContext message,ViewBridgeReply reply,Func<ViewBridgeReply,bool> nativeDeliver){
        if(reply==null)return false;
        lock(gate){
            // The trusted native poster must itself check the current source
            // and post synchronously; it is never an untrusted JS callback.
            return CurrentLocked(message)&&((reply.State!="chunk"&&reply.State!="view")||views.ContainsKey(reply.SessionId))&&nativeDeliver(reply);
        }
    }
    internal async Task<bool> DispatchAsync(HostDocumentContext message,ViewBridgeRequest request,Func<ViewBridgeReply,bool> nativeDeliver){
        if(request==null||nativeDeliver==null)return false;
        lock(gate){
            if(!CurrentLocked(message)||request.Sequence<=lastSequence||request.Sequence>MaxSequence)return false;
            lastSequence=request.Sequence; // each increasing sequence accepted once
        }
        if(!Shape(request))return Deliver(message,Status(request,"rejected"),nativeDeliver);
        ViewBridgeReply reply;
        switch(request.Verb){
            case ViewVerb.Discover:reply=await DiscoverAsync(message,request);break;
            case ViewVerb.StartView:reply=await StartAsync(message,request);break;
            case ViewVerb.Read:reply=await ReadAsync(message,request);break;
            case ViewVerb.Stop:reply=await StopAsync(message,request);break;
            default:reply=Status(request,"rejected");break;
        }
        return Deliver(message,reply,nativeDeliver);
    }
    async Task<ViewBridgeReply> DiscoverAsync(HostDocumentContext message,ViewBridgeRequest request){
        lock(gate){
            if(!CurrentLocked(message))return null;
            if(!ConsumePermitLocked(request))return Status(request,"gesture-required");
            if(discoverBusy||startBusy)return Status(request,"busy");
            discoverBusy=true;offers.Clear();permits.Clear();
        }
        try{
            var found=await transport.DiscoverAsync(documentStop.Token);
            lock(gate){
                if(!CurrentLocked(message))return null;
                // Only opaque offers and model labels; no raw serial or ADB output.
                if(found==null||found.Length>MaxOffers||found.Any(o=>o==null||!Opaque(o.Id)||o.Label==null||o.Label.Length>80)||
                   found.Select(o=>o.Id).Distinct().Count()!=found.Length)return Status(request,"error");
                foreach(var offer in found)offers.Add(offer.Id);
                return new ViewBridgeReply(request.Sequence,"devices",found);
            }
        }catch{return Current(message)?Status(request,"error"):null;}
        finally{lock(gate){discoverBusy=false;}}
    }
    async Task<ViewBridgeReply> StartAsync(HostDocumentContext message,ViewBridgeRequest request){
        lock(gate){
            if(!CurrentLocked(message))return null;
            if(!ConsumePermitLocked(request))return Status(request,"gesture-required");
            if(discoverBusy||startBusy||views.Count>=MaxViews)return Status(request,"busy");
            if(!offers.Remove(request.OfferId))return Status(request,"offer-expired");
            if(!authority.ArmTransportStart(request.OfferId))return Status(request,"gesture-required");
            startBusy=true;
        }
        ViewReceipt receipt=null;
        try{receipt=await transport.StartViewAsync(request.OfferId,documentStop.Token);}
        catch{}
        finally{authority.Disarm(request.OfferId);lock(gate){startBusy=false;}}
        if(receipt==null)return Current(message)?Status(request,"error"):null;
        bool accepted=false;
        lock(gate){
            if(CurrentLocked(message)&&receipt.State=="view"&&Opaque(receipt.SessionId)&&!views.ContainsKey(receipt.SessionId)){
                views.Add(receipt.SessionId,new Lease());accepted=true;
            }
        }
        // If consent/launch succeeded during navigation or an unexpected
        // duplicate, immediately release only that exact returned session.
        if(!accepted&&Opaque(receipt.SessionId)){
            try{await transport.CloseAsync(receipt.SessionId);}catch{}
        }
        if(!Current(message))return null;
        if(accepted)return Status(request,"view",receipt.SessionId);
        return Status(request,receipt.State=="cancelled"?"cancelled":receipt.State=="cleanup-unverified"?"cleanup-unverified":"error");
    }
    async Task<ViewBridgeReply> ReadAsync(HostDocumentContext message,ViewBridgeRequest request){
        Lease lease;
        lock(gate){
            if(!CurrentLocked(message))return null;
            if(!views.TryGetValue(request.SessionId,out lease))return Status(request,"unknown-session");
            if(lease.Reading)return Status(request,"busy");
            lease.Reading=true;
        }
        VideoChunk result=null;
        try{result=await transport.ReadAsync(request.SessionId,documentStop.Token);}catch{}
        bool closeOwned=false;
        ViewBridgeReply reply=null;
        lock(gate){
            Lease active;
            if(CurrentLocked(message)&&views.TryGetValue(request.SessionId,out active)&&Object.ReferenceEquals(active,lease)){
                if(result==null||result.SessionId!=request.SessionId||result.Data==null||result.Data.Length>MaxChunk||
                   (result.End&&result.Data.Length!=0)){
                    views.Remove(request.SessionId);closeOwned=true;reply=Status(request,"error",request.SessionId);
                }else if(result.End){
                    views.Remove(request.SessionId);reply=Status(request,"ended",request.SessionId);
                }else if(result.Data.Length==0){
                    views.Remove(request.SessionId);closeOwned=true;reply=Status(request,"error",request.SessionId);
                }else{
                    // Raw camera/screen bytes never leave the native callback
                    // except as a bounded local WebView payload; no file or network.
                    reply=new ViewBridgeReply(request.Sequence,"chunk",sessionId:request.SessionId,
                      chunk:Convert.ToBase64String(result.Data),byteLength:result.Data.Length);
                }
            }
            lease.Reading=false;
        }
        if(result!=null&&result.Data!=null)Array.Clear(result.Data,0,result.Data.Length);
        if(closeOwned){
            try{
                var ended=await transport.CloseAsync(request.SessionId);
                if(ended.State=="cleanup-unverified")reply=Status(request,"cleanup-unverified",request.SessionId);
            }catch{reply=Status(request,"cleanup-unverified",request.SessionId);}
        }
        // A concurrent Stop or navigation removes the lease. Never publish
        // a late frame from a removed lease, including the last-read race.
        if(reply!=null&&reply.State=="chunk"){
            lock(gate){
                Lease active;
                if(!CurrentLocked(message)||!views.TryGetValue(request.SessionId,out active)||!Object.ReferenceEquals(active,lease))return null;
            }
        }
        return reply;
    }
    async Task<ViewBridgeReply> StopAsync(HostDocumentContext message,ViewBridgeRequest request){
        lock(gate){
            if(!CurrentLocked(message))return null;
            if(!views.Remove(request.SessionId))return Status(request,"unknown-session");
        }
        try{
            var receipt=await transport.CloseAsync(request.SessionId);
            return Current(message)?Status(request,receipt.State=="closed"?"closed":"cleanup-unverified",request.SessionId):null;
        }catch{return Current(message)?Status(request,"cleanup-unverified",request.SessionId):null;}
    }
    // Called only from the native host on navigation, WebView teardown, or
    // loss of trusted document. This bridge instance is never reused.
    internal Task<ViewReceipt[]> InvalidateAsync(){
        TaskCompletionSource<ViewReceipt[]> completion;
        lock(gate){
            if(invalidating!=null)return invalidating;
            closed=true;permits.Clear();offers.Clear();views.Clear();authority.Invalidate();
            completion=new TaskCompletionSource<ViewReceipt[]>();invalidating=completion.Task;
        }
        CompleteInvalidationAsync(completion);
        return completion.Task;
    }
    async Task CompleteInvalidationAsync(TaskCompletionSource<ViewReceipt[]> completion){
        try{documentStop.Cancel();completion.TrySetResult(await transport.CloseAllAsync());}
        catch(Exception error){completion.TrySetException(error);}
    }
}
}
