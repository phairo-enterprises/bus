// Private in-memory lifecycle proof; no concrete native host or startup.
using System;
using System.Collections.Generic;
using System.IO;
using System.Threading;
using System.Threading.Tasks;

namespace MAX.PrivatePhoneProof {
internal enum ViewPhase { Upload, Shell, Video }
internal sealed class NativeUsbScope {
    internal readonly object Generation;
    internal readonly ulong Transport;
    // Created only by the injected native consent authority, never by a message parser.
    internal NativeUsbScope(object generation,ulong transport){Generation=generation;Transport=transport;}
}
internal interface IForwardFreeAuthority {
    NativeUsbScope ConsumeNativeConsent(object nativeGesture);
    bool IsCurrent(NativeUsbScope scope);
    // Host must atomically validate generation, USB ownership, consent and
    // native receiving document while invoking this trusted synchronous delivery.
    bool DeliverIfCurrent(NativeUsbScope scope,Action delivery);
}
internal interface IMemoryViewExchanges {
    // Each exchange is independent in-memory evidence, no actual ADB sockets.
    // Upload exchange models an already selected sync-v1 channel.
    MemoryStream Open(NativeUsbScope scope,ViewPhase phase,string session,string scid);
}
internal sealed class ForwardFreeReceipt {
    internal readonly string Session;
    internal readonly bool Started,LocalClosed,RemoteStageMayExist,RemoteExitObserved,RemoteRemovalObserved;
    internal ForwardFreeReceipt(string id,bool started,bool closed,bool stage){
        Session=id;Started=started;LocalClosed=closed;RemoteStageMayExist=stage;
        RemoteExitObserved=false;RemoteRemovalObserved=false;
    }
}
internal sealed class ForwardFreeViewManager {
    const int ReadLimit=64*1024;
    const int MaxSessions=8;
    readonly object gate=new object();
    readonly Dictionary<string,Session> sessions=new Dictionary<string,Session>();
    readonly IForwardFreeAuthority authority;
    readonly IMemoryViewExchanges exchanges;
    sealed class Session {
        internal readonly NativeUsbScope Scope;
        internal readonly string Id,Scid;
        internal readonly CancellationTokenSource Life=new CancellationTokenSource();
        internal MemoryStream Upload,Shell,Video;
        internal bool Stopped,Started,Stage,Busy,Closing;
        internal ForwardFreeReceipt CloseReceipt;
        internal Session(NativeUsbScope scope,string id,string scid){Scope=scope;Id=id;Scid=scid;}
    }
    internal ForwardFreeViewManager(IForwardFreeAuthority a,IMemoryViewExchanges e){
        if(a==null||e==null)throw new ArgumentNullException();authority=a;exchanges=e;
    }
    bool IsCurrent(NativeUsbScope scope){try{return authority.IsCurrent(scope);}catch{return false;}}
    bool Current(Session s){return !s.Stopped&&IsCurrent(s.Scope);}
    void Require(Session s,CancellationToken token){
        token.ThrowIfCancellationRequested();
        lock(gate){if(!Current(s))throw new OperationCanceledException("Native USB authority ended.");}
    }
    static bool DisposeLocal(MemoryStream stream){
        if(stream==null)return true;
        try{stream.Dispose();return true;}catch(Exception){return false;}
    }
    sealed class ScopedExchange:MemoryStream {
        readonly ForwardFreeViewManager owner;readonly Session session;
        readonly MemoryStream inner;int disposed;
        internal ScopedExchange(ForwardFreeViewManager m,Session s,MemoryStream stream){owner=m;session=s;inner=stream;}
        void Check(CancellationToken token){owner.Require(session,token);}
        public override int Read(byte[] b,int i,int n){
            Check(session.Life.Token);int got=inner.Read(b,i,n);Check(session.Life.Token);return got;
        }
        public override void Write(byte[] b,int i,int n){
            Check(session.Life.Token);inner.Write(b,i,n);Check(session.Life.Token);
        }
        public override void Flush(){Check(session.Life.Token);inner.Flush();Check(session.Life.Token);}
        public override async Task<int> ReadAsync(byte[] b,int i,int n,CancellationToken token){
            Check(token);int got=await inner.ReadAsync(b,i,n,token);Check(token);return got;
        }
        public override async Task WriteAsync(byte[] b,int i,int n,CancellationToken token){
            Check(token);await inner.WriteAsync(b,i,n,token);Check(token);
        }
        protected override void Dispose(bool disposing){if(disposing&&Interlocked.Exchange(ref disposed,1)==0)inner.Dispose();base.Dispose(disposing);}
    }
    ForwardFreeReceipt Close(Session s){
        MemoryStream upload,shell,video;
        lock(gate){
            // Never turn a concurrent/failed cleanup into a successful receipt.
            if(s.CloseReceipt!=null)return s.CloseReceipt;
            if(s.Closing)return new ForwardFreeReceipt(s.Id,false,false,s.Stage);
            s.Closing=true;
            // Check authority, but a failed host check must not prevent local close.
            IsCurrent(s.Scope);s.Stopped=true;sessions.Remove(s.Id);
            upload=s.Upload;shell=s.Shell;video=s.Video;s.Upload=s.Shell=s.Video=null;
        }
        s.Life.Cancel();bool uploadClosed=DisposeLocal(upload);bool videoClosed=DisposeLocal(video);bool shellClosed=DisposeLocal(shell);
        lock(gate){s.CloseReceipt=new ForwardFreeReceipt(s.Id,false,uploadClosed&&videoClosed&&shellClosed,s.Stage);return s.CloseReceipt;}
    }
    MemoryStream Open(Session s,ViewPhase phase,CancellationToken token){
        Require(s,token);
        MemoryStream stream=exchanges.Open(s.Scope,phase,s.Id,s.Scid);
        if(stream==null)throw new IOException("No memory exchange.");
        try{Require(s,token);return new ScopedExchange(this,s,stream);}catch{DisposeLocal(stream);throw;}
    }
    void Hold(Session s,ViewPhase phase,MemoryStream stream){
        lock(gate){
            if(!Current(s)){DisposeLocal(stream);throw new OperationCanceledException();}
            if(phase==ViewPhase.Upload){s.Upload=stream;s.Stage=true;}
            else if(phase==ViewPhase.Shell)s.Shell=stream;
            else if(phase==ViewPhase.Video)s.Video=stream;
        }
    }
    static string NewScid(){
        string raw=Guid.NewGuid().ToString("N").Substring(0,8);
        int first=Convert.ToInt32(raw.Substring(0,1),16)&7;
        return first.ToString("x")+raw.Substring(1);
    }
    internal async Task<ForwardFreeReceipt> StartAsync(object nativeGesture,byte[] server,CancellationToken cancellation){
#if !MAX_FORWARD_FREE_MOCK
        // The ordinary build cannot instantiate even a private session.
        await Task.FromResult(0);
        return new ForwardFreeReceipt(null,false,true,false);
#else
        cancellation.ThrowIfCancellationRequested();
        NativeUsbScope scope=authority.ConsumeNativeConsent(nativeGesture);
        if(scope==null||scope.Generation==null||scope.Transport==0||!IsCurrent(scope))
            return new ForwardFreeReceipt(null,false,true,false);
        Session s;
        lock(gate){
            if(sessions.Count>=MaxSessions)return new ForwardFreeReceipt(null,false,true,false);
            foreach(Session item in sessions.Values)
                if(Object.ReferenceEquals(item.Scope.Generation,scope.Generation)&&item.Scope.Transport==scope.Transport)
                    return new ForwardFreeReceipt(null,false,true,false);
            string id=Guid.NewGuid().ToString("N"),scid=NewScid();
            // collision rejection instead of a potentially unbounded retry
            foreach(Session item in sessions.Values)
                if(item.Id==id||item.Scid==scid)return new ForwardFreeReceipt(null,false,true,false);
            s=new Session(scope,id,scid);sessions.Add(id,s);
        }
        try{
            using(var linked=CancellationTokenSource.CreateLinkedTokenSource(cancellation,s.Life.Token)){
                var token=linked.Token;
                MemoryStream upload=Open(s,ViewPhase.Upload,token);
                // Hold the owned exchange before framing, including Stop
                // during upload. Staging remains conservatively possible.
                Hold(s,ViewPhase.Upload,upload);
                SyncUploadReceipt uploadReceipt=AdbSyncUploadFraming.UploadFixture(upload,server,s.Id,0,token);
                // UploadFixture closes its exchange in every outcome. Do not
                // drop an in-flight reference before that call returns.
                lock(gate){if(Object.ReferenceEquals(s.Upload,upload))s.Upload=null;}
                Require(s,token);
                if(!uploadReceipt.UploadAccepted||!uploadReceipt.QuitWritten)throw new IOException("Upload receipt incomplete.");
                MemoryStream shell=Open(s,ViewPhase.Shell,token);
                Hold(s,ViewPhase.Shell,shell);
                await AdbSmartSocketFraming.OpenScrcpyShellAsync(shell,scope.Transport,s.Id,s.Scid,token);
                Require(s,token);
                MemoryStream video=Open(s,ViewPhase.Video,token);
                Hold(s,ViewPhase.Video,video);
                await AdbSmartSocketFraming.OpenScrcpyVideoAsync(video,scope.Transport,s.Scid,token);
                Require(s,token);
                lock(gate){
                    if(!Current(s))throw new OperationCanceledException();
                    s.Started=true;
                    return new ForwardFreeReceipt(s.Id,true,false,s.Stage);
                }
            }
        }catch(Exception ex){
            if(!(ex is IOException)&&!(ex is OperationCanceledException)&&!(ex is InvalidOperationException)){Close(s);throw;}
        }
        return Close(s);
#endif
    }
    Session Find(string id){Session s;return id!=null&&sessions.TryGetValue(id,out s)?s:null;}
    // Trusted native callback, never a returned buffer or network destination.
    // No overlapping reads for one session. Independent sessions can read.
    internal async Task<bool> ReadAsync(string id,Action<byte[],int> nativeDelivery,CancellationToken cancellation){
        if(nativeDelivery==null)throw new ArgumentNullException("nativeDelivery");
        Session s;MemoryStream stream;bool valid;
        lock(gate){
            s=Find(id);if(s==null||!s.Started||s.Busy)return false;
            valid=Current(s);stream=s.Video;if(valid)s.Busy=true;
        }
        if(!valid){Close(s);return false;}
        byte[] buffer=new byte[ReadLimit];bool delivered=false;
        try{
            using(var linked=CancellationTokenSource.CreateLinkedTokenSource(cancellation,s.Life.Token)){
                Require(s,linked.Token);
                int n=await stream.ReadAsync(buffer,0,buffer.Length,linked.Token);
                Require(s,linked.Token);
                if(n<=0||n>buffer.Length)throw new EndOfStreamException();
                lock(gate){
                    if(Current(s)&&!linked.IsCancellationRequested)
                        delivered=authority.DeliverIfCurrent(s.Scope,delegate{nativeDelivery(buffer,n);});
                }
            }
        }catch(Exception ex){
            if(!(ex is IOException)&&!(ex is OperationCanceledException)&&!(ex is InvalidOperationException)){Close(s);throw;}
        }finally{
            Array.Clear(buffer,0,buffer.Length);
            lock(gate){s.Busy=false;}
        }
        if(!delivered)Close(s);
        return delivered;
    }
    internal ForwardFreeReceipt Stop(string id){
        Session s;lock(gate){s=Find(id);}
        return s==null?new ForwardFreeReceipt(null,false,false,false):Close(s);
    }
}
}
