using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
namespace MAX.PrivatePhoneProof {
internal static class TypedUsbTrackerTests {
    static int checks;
    static void Check(bool ok,string name){if(!ok)throw new Exception(name);checks++;}
    static void Reject(Action f,string name){try{f();throw new Exception(name+" accepted");}catch(InvalidDataException){checks++;}catch(EndOfStreamException){checks++;}catch(InvalidOperationException){checks++;}}
    static byte[] Concat(params byte[][] values){using(var s=new MemoryStream()){foreach(var b in values)s.Write(b,0,b.Length);return s.ToArray();}}
    static byte[] V(ulong x){var b=new List<byte>();while(x>=128){b.Add((byte)((x&127)|128));x>>=7;}b.Add((byte)x);return b.ToArray();}
    static byte[] F(int id,ulong value){return Concat(V((ulong)(id*8)),V(value));}
    static byte[] B(int id,byte[] value){return Concat(V((ulong)(id*8+2)),V((ulong)value.Length),value);}
    static byte[] D(string serial,ulong id,ulong state,ulong type){return B(1,Concat(B(1,Encoding.UTF8.GetBytes(serial)),F(2,state),F(7,type),F(10,id)));}
    static byte[] Frame(params byte[][] rows){var p=Concat(rows);return Concat(Encoding.ASCII.GetBytes(p.Length.ToString("x4")),p);}
    sealed class Fragmented:MemoryStream {
        readonly MemoryStream response,request=new MemoryStream();
        internal Fragmented(byte[] bytes){response=new MemoryStream(bytes);}
        internal string Sent{get{return Encoding.ASCII.GetString(request.ToArray());}}
        public override Task<int> ReadAsync(byte[] b,int i,int n,CancellationToken token){token.ThrowIfCancellationRequested();return Task.FromResult(response.Read(b,i,Math.Min(1,n)));}
        public override Task WriteAsync(byte[] b,int i,int n,CancellationToken token){token.ThrowIfCancellationRequested();request.Write(b,i,n);return Task.FromResult(0);}
    }
    sealed class Deferred:MemoryStream {
        readonly TaskCompletionSource<bool> release=new TaskCompletionSource<bool>();readonly MemoryStream response;
        internal Deferred(byte[] bytes){response=new MemoryStream(bytes);}
        internal void Release(){release.SetResult(true);}
        public override async Task<int> ReadAsync(byte[] b,int i,int n,CancellationToken token){await release.Task;token.ThrowIfCancellationRequested();return response.Read(b,i,n);}
    }
    static bool Apply(TypedUsbContinuity c,object g,object t,params byte[][] rows){return c.ObserveFrameAsync(g,t,new Fragmented(Frame(rows)),CancellationToken.None).GetAwaiter().GetResult();}
    static void Main(){
        // Fixed actual protobuf schema bytes independent of helper encoder:
        // repeated Device{serial=USB1,state=DEVICE,type=USB,transport_id=41}.
        byte[] sample={0x0a,0x0c,0x0a,0x04,0x55,0x53,0x42,0x31,0x10,0x08,0x38,0x01,0x50,0x29};
        var parsed=TypedUsbTrackerCodec.Parse(sample);Check(parsed.Length==1&&parsed[0].ReadyUsb&&parsed[0].Transport==41,"fixed USB without bus path");
        using(var s=new Fragmented(Concat(Encoding.ASCII.GetBytes("OKAY"),Frame(sample),Frame()))){
            AdbSmartSocketFraming.OpenNativeTrackerAsync(s,CancellationToken.None).GetAwaiter().GetResult();
            Check(s.Sent=="001fhost:track-devices-proto-binary","exact service and hex length");
            Check(AdbSmartSocketFraming.ReadNativeTrackerFrameAsync(s,CancellationToken.None).GetAwaiter().GetResult()[0].ReadyUsb,"fragmented frame");
            Check(AdbSmartSocketFraming.ReadNativeTrackerFrameAsync(s,CancellationToken.None).GetAwaiter().GetResult().Length==0,"empty update valid");
        }
        var a=D("one",1,8,1);var b=D("two",2,8,1);var tcp=D("USB-looking",3,8,2);var offline=D("offline",4,6,1);var unknown=D("unknown",5,8,0);
        var c=new TypedUsbContinuity();object g=new object(),t=new object();c.Begin(g,t);
        Check(c.SelectObservedUsb(1)==null,"no initial frame");Check(Apply(c,g,t,a,b,tcp,offline,unknown),"typed list");
        var one=c.SelectObservedUsb(1);var two=c.SelectObservedUsb(2);
        Check(c.Current(one)&&c.Current(two),"two real observations independent");Check(c.SelectObservedUsb(3)==null&&c.SelectObservedUsb(4)==null&&c.SelectObservedUsb(5)==null,"socket offline unknown excluded");
        Check(Apply(c,g,t,b,tcp)&&!c.Current(one)&&c.Current(two),"removal revokes only removed USB");
        Check(Apply(c,g,t,a,b)&&!c.Current(one)&&c.Current(c.SelectObservedUsb(1)),"reappearance never resurrects old observation");
        var same=c.SelectObservedUsb(1);Check(Apply(c,g,t,D("replacement",1,8,1),b)&&!c.Current(same)&&c.Current(two),"changed serial same transport fails continuity");
        c.End(g,t);Check(!c.Current(two)&&c.SelectObservedUsb(2)==null,"stream closure invalidates all");
        object g2=new object(),t2=new object();c.Begin(g2,t2);Check(!Apply(c,g,t,a)&&Apply(c,g2,t2,a),"old daemon frame ignored");
        var fresh=c.SelectObservedUsb(1);
        Reject(()=>Apply(c,g2,t2,a,D("duplicate",1,8,2)),"duplicate id");Check(!c.Current(fresh),"malformed frame invalidates tracker");
        Reject(()=>TypedUsbTrackerCodec.Parse(B(1,Concat(F(2,8),F(7,1)))),"missing transport id");
        Reject(()=>TypedUsbTrackerCodec.Parse(B(1,Concat(F(10,1),F(10,2)))),"duplicate security field");
        Reject(()=>TypedUsbTrackerCodec.Parse(new byte[]{0x0a,0x80,0x00}),"noncanonical length");
        Reject(()=>TypedUsbTrackerCodec.Parse(new byte[]{0x0a,0x02,0x50}),"truncated message");
        Reject(()=>TypedUsbTrackerCodec.Parse(B(1,Concat(B(1,new byte[]{0xff}),F(10,1),F(2,8),F(7,1)))),"invalid serial UTF8");
        Check(!TypedUsbTrackerCodec.Parse(B(1,Concat(F(10,2),F(2,8),F(7,1))))[0].ReadyUsb,"no serial not eligible");
        c.Begin(g2,t2);Apply(c,g2,t2,a);fresh=c.SelectObservedUsb(1);
        Reject(()=>c.ObserveFrameAsync(g2,t2,new Fragmented(Encoding.ASCII.GetBytes("0003x")),CancellationToken.None).GetAwaiter().GetResult(),"truncated tracker frame");Check(!c.Current(fresh),"EOF invalidates");
        c.Begin(g2,t2);Apply(c,g2,t2,a);fresh=c.SelectObservedUsb(1);var delayed=new Deferred(Frame(a));
        var pending=c.ObserveFrameAsync(g2,t2,delayed,CancellationToken.None);
        Reject(()=>Apply(c,g2,t2,b),"concurrent tracker read");Check(!c.Current(fresh),"concurrent read revokes old lease");
        var newer=new object();c.Begin(g2,newer);Apply(c,g2,newer,b);var current=c.SelectObservedUsb(2);delayed.Release();
        Check(!pending.GetAwaiter().GetResult()&&c.Current(current),"late previous stream cannot restore stale rows");
        var cancellation=new CancellationTokenSource();cancellation.Cancel();
        try{c.ObserveFrameAsync(g2,newer,new Fragmented(Frame(b)),cancellation.Token).GetAwaiter().GetResult();throw new Exception("cancelled frame accepted");}
        catch(OperationCanceledException){checks++;}Check(!c.Current(current),"cancelled tracker invalidates observations");cancellation.Dispose();
        Console.WriteLine("typed native tracker source fixture checks: "+checks+"; no native sockets or device consent");
    }
}
}
