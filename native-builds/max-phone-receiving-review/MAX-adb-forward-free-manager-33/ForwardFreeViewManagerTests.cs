using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace MAX.PrivatePhoneProof {
internal static class ForwardFreeViewManagerTests {
    const string SessionPrefix="max-scrcpy-v52-";
    static int checks;
    static void Check(bool yes,string name){if(!yes)throw new Exception(name);checks++;}
    sealed class Authority:IForwardFreeAuthority {
        internal object Generation=new object();
        internal readonly Dictionary<object,NativeUsbScope> Offers=new Dictionary<object,NativeUsbScope>();
        internal readonly HashSet<NativeUsbScope> Allowed=new HashSet<NativeUsbScope>();
        internal object Offer(ulong id){object key=new object();var scope=new NativeUsbScope(Generation,id);Offers.Add(key,scope);Allowed.Add(scope);return key;}
        public NativeUsbScope ConsumeNativeConsent(object gesture){NativeUsbScope s;if(gesture==null||!Offers.TryGetValue(gesture,out s))return null;Offers.Remove(gesture);return s;}
        public bool IsCurrent(NativeUsbScope s){return Object.ReferenceEquals(s.Generation,Generation)&&Allowed.Contains(s);}
        public bool DeliverIfCurrent(NativeUsbScope s,Action delivery){if(!IsCurrent(s))return false;delivery();return true;}
    }
    sealed class Duplex:MemoryStream {
        readonly byte[] incoming;int offset;
        internal readonly MemoryStream Written=new MemoryStream();
        internal bool Closed;
        internal Action AfterRead;
        internal Duplex(byte[] bytes){incoming=bytes;}
        public override int Read(byte[] buffer,int index,int count){
            if(Closed)throw new ObjectDisposedException("Duplex");
            int n=Math.Min(Math.Min(count,3),incoming.Length-offset);
            Array.Copy(incoming,offset,buffer,index,n);offset+=n;
            if(AfterRead!=null){var f=AfterRead;AfterRead=null;f();}
            return n;
        }
        public override Task<int> ReadAsync(byte[] b,int i,int n,CancellationToken ct){ct.ThrowIfCancellationRequested();return Task.FromResult(Read(b,i,n));}
        public override void Write(byte[] b,int i,int n){if(Closed)throw new ObjectDisposedException("Duplex");Written.Write(b,i,n);}
        public override Task WriteAsync(byte[] b,int i,int n,CancellationToken ct){ct.ThrowIfCancellationRequested();Write(b,i,n);return Task.FromResult(0);}
        public override void Flush(){}
        protected override void Dispose(bool disposing){Closed=true;base.Dispose(disposing);}
        internal string Output(){return Encoding.ASCII.GetString(Written.ToArray());}
    }
    sealed class Exchanges:IMemoryViewExchanges {
        internal readonly Dictionary<string,Duplex> Streams=new Dictionary<string,Duplex>();
        internal readonly Dictionary<ulong,string> Ids=new Dictionary<ulong,string>();
        internal Action<NativeUsbScope,ViewPhase,Duplex> OnOpen;
        internal ViewPhase? Fail;
        public MemoryStream Open(NativeUsbScope scope,ViewPhase phase,string session,string scid){
            Ids[scope.Transport]=session;
            byte[] input;
            if(phase==ViewPhase.Upload)input=new byte[]{79,75,65,89,0,0,0,0};
            else if(phase==ViewPhase.Shell)input=Encoding.ASCII.GetBytes("OKAYOKAY");
            else input=new byte[]{79,75,65,89,79,75,65,89,0,(byte)scope.Transport,0x42};
            if(Fail==phase)input=Encoding.ASCII.GetBytes("FAIL0000");
            var d=new Duplex(input);Streams.Add(session+":"+phase,d);
            if(OnOpen!=null)OnOpen(scope,phase,d);
            return d;
        }
        internal Duplex At(string id,ViewPhase p){return Streams[id+":"+p];}
    }
    static readonly byte[] Fixture={1,2,3};
    static readonly CancellationToken None=CancellationToken.None;
    static ForwardFreeReceipt Start(ForwardFreeViewManager m,object g){return m.StartAsync(g,Fixture,None).GetAwaiter().GetResult();}
    static bool Read(ForwardFreeViewManager m,string id,Action<byte[],int> cb){return m.ReadAsync(id,cb,None).GetAwaiter().GetResult();}
    static void Main(){
        var a=new Authority();var e=new Exchanges();var m=new ForwardFreeViewManager(a,e);
        Check(!Start(m,new object()).Started&&e.Streams.Count==0,"forged gesture");
        object g1=a.Offer(11),g2=a.Offer(22);
        var s1=Start(m,g1);var s2=Start(m,g2);
        Check(s1.Started&&s2.Started&&s1.Session!=s2.Session,"two independent sessions");
        Check(!Start(m,g1).Started&&!Start(m,a.Offer(11)).Started&&e.Streams.Count==6,"replay and duplicate transport");
        foreach(var item in new[]{s1,s2}){
            Check(e.At(item.Session,ViewPhase.Upload).Closed,"upload closed");
            Check(e.At(item.Session,ViewPhase.Upload).Output().Contains(SessionPrefix+item.Session+".jar"),"scoped staged filename");
            Check(e.At(item.Session,ViewPhase.Shell).Output().Contains(SessionPrefix+item.Session+".jar"),"same scoped launch");
            Check(e.At(item.Session,ViewPhase.Video).Output().Contains("localabstract:scrcpy_"),"direct abstract socket");
            Check(!e.At(item.Session,ViewPhase.Video).Output().Contains("forward:"),"no forwarding");
        }
        Check(e.At(s1.Session,ViewPhase.Video).Output()!=e.At(s2.Session,ViewPhase.Video).Output(),"independent direct selection");
        int received1=0,received2=0;byte[] retained=null;
        Check(Read(m,s1.Session,(b,n)=>{received1=b[0];retained=b;})&&received1==11,"first native delivery");
        Check(retained[0]==0,"temporary buffer cleared");
        Check(Read(m,s2.Session,(b,n)=>received2=b[0])&&received2==22,"second native delivery");
        var stopped=m.Stop(s1.Session);
        Check(stopped.LocalClosed&&stopped.RemoteStageMayExist&&!stopped.RemoteExitObserved&&!stopped.RemoteRemovalObserved,"honest cleanup");
        Check(e.At(s1.Session,ViewPhase.Shell).Closed&&e.At(s1.Session,ViewPhase.Video).Closed&&!e.At(s2.Session,ViewPhase.Video).Closed,"stop isolated");
        Check(!Read(m,s1.Session,(b,n)=>{throw new Exception("post stop pixels");}),"stopped cannot read");
        a.Generation=new object();
        Check(!Read(m,s2.Session,(b,n)=>{throw new Exception("stale pixels");})&&e.At(s2.Session,ViewPhase.Video).Closed,"lost generation closes");
        // Revocation AFTER a framing phase has begun must block later phases.
        var a2=new Authority();var e2=new Exchanges();var m2=new ForwardFreeViewManager(a2,e2);
        e2.OnOpen=(s,p,d)=>{if(p==ViewPhase.Shell)d.AfterRead=()=>a2.Allowed.Remove(s);};
        var failed=Start(m2,a2.Offer(33));
        Check(!failed.Started&&failed.RemoteStageMayExist&&!failed.RemoteRemovalObserved,"revoked start");
        Check(e2.Streams.Count==2&&e2.At(failed.Session,ViewPhase.Shell).Closed,"no video after revoke");
        // Video failure leaves only acknowledged local closure.
        var a3=new Authority();var e3=new Exchanges();var m3=new ForwardFreeViewManager(a3,e3);
        e3.Fail=ViewPhase.Video;
        var broken=Start(m3,a3.Offer(44));
        Check(!broken.Started&&broken.LocalClosed&&broken.RemoteStageMayExist,"video failure");
        Check(e3.At(broken.Session,ViewPhase.Shell).Closed&&e3.At(broken.Session,ViewPhase.Video).Closed,"failed streams closed");
        // Revocation during the actual payload read is checked after completion.
        var a4=new Authority();var e4=new Exchanges();var m4=new ForwardFreeViewManager(a4,e4);
        var s4=Start(m4,a4.Offer(55));e4.At(s4.Session,ViewPhase.Video).AfterRead=()=>a4.Generation=new object();
        Check(!Read(m4,s4.Session,(b,n)=>{throw new Exception("revoked bytes");})&&e4.At(s4.Session,ViewPhase.Video).Closed,"read revocation");
        var a5=new Authority();var e5=new Exchanges();var m5=new ForwardFreeViewManager(a5,e5);
        var s5=Start(m5,a5.Offer(66));
        using(var canceled=new CancellationTokenSource()){
            canceled.Cancel();
            Check(!m5.ReadAsync(s5.Session,(b,n)=>{throw new Exception("canceled bytes");},canceled.Token).GetAwaiter().GetResult(),"canceled read");
        }
        Check(e5.At(s5.Session,ViewPhase.Video).Closed,"cancel closes local");
        // Stop while the upload receipt is being read: the owned upload
        // must close synchronously; no shell/video may start afterward.
        var a6=new Authority();var e6=new Exchanges();var m6=new ForwardFreeViewManager(a6,e6);ForwardFreeReceipt stoppedUpload=null;
        e6.OnOpen=(scope,phase,d)=>{if(phase==ViewPhase.Upload)d.AfterRead=()=>{stoppedUpload=m6.Stop(e6.Ids[scope.Transport]);Check(d.Closed,"in-flight upload closed by Stop");};};
        var aborted=Start(m6,a6.Offer(77));
        Check(stoppedUpload!=null&&stoppedUpload.LocalClosed&&stoppedUpload.RemoteStageMayExist&&!stoppedUpload.RemoteRemovalObserved,"upload stop receipt");
        Check(!aborted.Started&&e6.Streams.Count==1,"no shell/video after upload stop");
        Console.WriteLine("MAX forward-free memory session proof: "+checks+" checks");
    }
}
}
