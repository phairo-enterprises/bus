using System;
using System.IO;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
namespace MAX.PrivatePhoneProof {
internal static class NativeTrackerContextTests {
    static int checks;
    static void Check(bool ok,string name){if(!ok)throw new Exception(name);checks++;}
    static byte[] Join(params byte[][] b){using(var s=new MemoryStream()){foreach(var p in b)s.Write(p,0,p.Length);return s.ToArray();}}
    static byte[] A(string s){return Encoding.ASCII.GetBytes(s);}
    static byte[] Ready={0x0a,0x0c,0x0a,0x04,0x55,0x53,0x42,0x31,0x10,0x08,0x38,0x01,0x50,0x29};
    static byte[] Bytes(){return Join(A("OKAY000e"),Ready,A("0000000e"),Ready);}
    sealed class Pin:IDisposable {internal bool Closed;public void Dispose(){Closed=true;}}
    sealed class Wire:MemoryStream {
        readonly MemoryStream response,request=new MemoryStream();
        internal bool Closed;
        internal Wire(byte[] bytes){response=new MemoryStream(bytes);}
        internal string Sent{get{return Encoding.ASCII.GetString(request.ToArray());}}
        public override Task<int> ReadAsync(byte[] b,int i,int n,CancellationToken token){token.ThrowIfCancellationRequested();if(Closed)throw new ObjectDisposedException("fixture");return Task.FromResult(response.Read(b,i,Math.Min(n,1)));}
        public override Task WriteAsync(byte[] b,int i,int n,CancellationToken token){token.ThrowIfCancellationRequested();if(Closed)throw new ObjectDisposedException("fixture");request.Write(b,i,n);return Task.FromResult(0);}
        protected override void Dispose(bool disposing){Closed=true;base.Dispose(disposing);}
    }
    sealed class Harness:IDisposable {
        internal readonly object G=new object(),T=new object(),X=new object(),Other=new object();
        internal readonly Pin P=new Pin();
        internal readonly Wire W;
        internal readonly NativeTrackerContext C;
        internal bool TrackerGood=true,ExchangeGood=true;
        internal Harness(byte[] bytes){W=new Wire(bytes);C=NativeTrackerContext.Fixture(T,W,o=>!P.Closed&&((Object.ReferenceEquals(o,T)&&TrackerGood)||(Object.ReferenceEquals(o,X)&&ExchangeGood))?G:null,P);}
        internal bool Start(){return C.StartObservationAsync(CancellationToken.None).GetAwaiter().GetResult();}
        internal bool Next(){return C.ReadNextAsync(CancellationToken.None).GetAwaiter().GetResult();}
        public void Dispose(){C.Dispose();}
    }
    static void Main(){
        using(var h=new Harness(Bytes())){
            Check(h.C.SelectObserved(41)==null,"no receipt ahead of handshake");
            Check(h.Start()&&h.W.Sent=="001fhost:track-devices-proto-binary","actual tracker request and ready frame");
            var a=h.C.SelectObserved(41);
            Check(a!=null&&h.C.FixtureExchange(a,h.X),"same generation and typed USB observation");
            Check(!h.C.FixtureExchange(a,h.T)&&!h.P.Closed,"tracker cannot be exchange");
            Check(h.Next()&&h.C.SelectObserved(41)==null&&!h.C.FixtureExchange(a,h.X),"remove revokes");
            Check(h.Next(),"reappearance parsed");
            var b=h.C.SelectObserved(41);
            Check(b!=null&&!h.C.FixtureExchange(a,h.X)&&h.C.FixtureExchange(b,h.X),"old observation cannot revive");
            h.ExchangeGood=false;
            Check(!h.C.FixtureExchange(b,h.X)&&h.P.Closed&&h.W.Closed,"exchange mismatch closes retained context");
            h.ExchangeGood=true;
            Check(h.C.SelectObserved(41)==null&&!h.C.FixtureExchange(b,h.X),"no restart after revocation");
        }
        using(var h=new Harness(Bytes())){
            Check(h.Start(),"startup");
            var a=h.C.SelectObserved(41);h.TrackerGood=false;
            Check(!h.C.FixtureExchange(a,h.X)&&h.P.Closed&&h.W.Closed,"tracker owner loss closes");
        }
        using(var h=new Harness(Join(A("OKAY000e"),Ready,A("0003x")))){
            Check(h.Start(),"initial frame");
            try{h.Next();throw new Exception("EOF accepted");}catch(EndOfStreamException){checks++;}
            Check(h.P.Closed&&h.W.Closed&&h.C.SelectObserved(41)==null,"truncated read closes both");
        }
        using(var h=new Harness(Bytes())){
            Check(h.Start(),"startup for cancellation");
            var token=new CancellationTokenSource();token.Cancel();
            try{h.C.ReadNextAsync(token.Token).GetAwaiter().GetResult();throw new Exception("cancel accepted");}catch(OperationCanceledException){checks++;}
            Check(h.P.Closed&&h.W.Closed,"cancel closes ownership");token.Dispose();
        }
        using(var h=new Harness(Bytes())){
            Check(h.Start()&&!h.Start()&&h.W.Closed&&h.P.Closed,"duplicate startup fails closed");
        }
        Console.WriteLine("composed native tracker context source fixture checks: "+checks+"; injected streams/identity only, no device/consent or real socket");
    }
}
}
