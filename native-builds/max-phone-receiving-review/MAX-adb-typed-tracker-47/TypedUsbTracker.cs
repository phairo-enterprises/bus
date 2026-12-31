// Private source proof of AOSP typed USB observation and continuity only.
// No actual socket, process, WebView, native consent grant or phone action.
using System;
using System.Collections.Generic;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace MAX.PrivatePhoneProof {
internal sealed class TypedUsbDevice {
    internal readonly ulong Transport;
    internal readonly ulong State,ConnectionType;
    readonly string serialDigest;
    internal TypedUsbDevice(ulong id,ulong state,ulong type,string serialKey){Transport=id;State=state;ConnectionType=type;serialDigest=serialKey;}
    internal bool ReadyUsb{get{return State==8 && ConnectionType==1 && !String.IsNullOrEmpty(serialDigest);}}
    internal bool SameDevice(TypedUsbDevice other){return other!=null&&Transport==other.Transport&&String.Equals(serialDigest,other.serialDigest,StringComparison.Ordinal);}
}
internal static class TypedUsbTrackerCodec {
    const int MaxPayload=65535; // ADB hex4 framing, not a device-count guess.
    static readonly UTF8Encoding StrictUtf8=new UTF8Encoding(false,true);
    static InvalidDataException Bad(){return new InvalidDataException("Invalid typed ADB device tracker frame.");}
    static ulong Varint(byte[] a,ref int p,int end){
        ulong n=0;
        for(int i=0;i<10;i++){
            if(p>=end)throw Bad();byte b=a[p++];
            if(i==9 && b>1)throw Bad();
            n|=((ulong)(b&127))<<(7*i);
            if((b&128)==0){if(i!=0&&b==0)throw Bad();return n;}
        }
        throw Bad();
    }
    static void Tag(byte[] a,ref int p,int end,out int field,out int wire){
        ulong raw=Varint(a,ref p,end),number=raw>>3;wire=(int)(raw&7);
        if(number==0||number>536870911UL)throw Bad();field=(int)number;
    }
    static int Length(byte[] a,ref int p,int end){ulong n=Varint(a,ref p,end);if(n>(ulong)(end-p))throw Bad();return (int)n;}
    static void Skip(byte[] a,ref int p,int end,int wire){
        switch(wire){case 0:Varint(a,ref p,end);return;case 1:if(end-p<8)throw Bad();p+=8;return;
        case 2:int n=Length(a,ref p,end);p+=n;return;case 5:if(end-p<4)throw Bad();p+=4;return;default:throw Bad();}
    }
    static string SerialKey(byte[] a,int p,int n){
        if(n==0)return null;
        try{StrictUtf8.GetCharCount(a,p,n);}catch(DecoderFallbackException){throw Bad();}
        using(var sha=SHA256.Create())return Convert.ToBase64String(sha.ComputeHash(a,p,n));
    }
    static TypedUsbDevice Device(byte[] a,ref int p,int end){
        ulong state=0,type=0,id=0;string serial=null;int seen=0;
        while(p<end){int field,wire;Tag(a,ref p,end,out field,out wire);
            if(field==1){if(wire!=2||(seen&1)!=0)throw Bad();seen|=1;int n=Length(a,ref p,end);serial=SerialKey(a,p,n);p+=n;}
            else if(field==2||field==7||field==10){int bit=field==2?2:field==7?4:8;if(wire!=0||(seen&bit)!=0)throw Bad();seen|=bit;ulong value=Varint(a,ref p,end);
                if(field==2)state=value;else if(field==7)type=value;else id=value;}
            else Skip(a,ref p,end,wire);
        }
        // transport_id is int64 in the published AOSP proto; zero/absent
        // never selects a transport. Unknown/default state/type is ineligible.
        if(id==0||id>(ulong)Int64.MaxValue)throw Bad();
        return new TypedUsbDevice(id,state,type,serial);
    }
    internal static TypedUsbDevice[] Parse(byte[] payload){
        if(payload==null||payload.Length>MaxPayload)throw Bad();
        var rows=new List<TypedUsbDevice>();var ids=new HashSet<ulong>();int p=0;
        while(p<payload.Length){int field,wire;Tag(payload,ref p,payload.Length,out field,out wire);
            if(field!=1){Skip(payload,ref p,payload.Length,wire);continue;}
            if(wire!=2)throw Bad();int n=Length(payload,ref p,payload.Length),end=p+n;var d=Device(payload,ref p,end);
            if(!ids.Add(d.Transport))throw Bad();rows.Add(d);
        }
        return rows.ToArray();
    }
}
// A tracker observation is not native consent. This lease is valid only while
// the exact independently supplied daemon and tracker connection are current
// and its ready USB record has remained observed continuously. No stale lease
// can be resurrected by a later reappearance; caller still must prove actual
// daemon process identity and independently consume a native gesture.
internal sealed class NativeUsbObservation {
    internal readonly ulong Transport;
    internal readonly object Generation,Connection,Continuity;
    internal NativeUsbObservation(ulong id,object generation,object connection,object continuity){Transport=id;Generation=generation;Connection=connection;Continuity=continuity;}
}
internal sealed class TypedUsbContinuity {
    sealed class Row { internal readonly TypedUsbDevice Device;internal readonly object Token;internal Row(TypedUsbDevice d,object t){Device=d;Token=t;} }
    readonly object gate=new object();object generation,connection,epoch,reader;bool hasFrame;
    Dictionary<ulong,Row> rows=new Dictionary<ulong,Row>();
    internal void Begin(object verifiedGeneration,object ownedTracker){
        if(verifiedGeneration==null||ownedTracker==null)throw new ArgumentNullException();
        lock(gate){generation=verifiedGeneration;connection=ownedTracker;epoch=new object();reader=null;hasFrame=false;rows.Clear();}
    }
    bool Match(object g,object c){return generation!=null&&Object.ReferenceEquals(generation,g)&&Object.ReferenceEquals(connection,c);}
    bool ApplyLocked(TypedUsbDevice[] frame){
        if(frame==null){InvalidateLocked();return false;}
        var next=new Dictionary<ulong,Row>();var seen=new HashSet<ulong>();
        foreach(var d in frame){
            if(d==null||d.Transport==0||!seen.Add(d.Transport)){InvalidateLocked();return false;}
            if(!d.ReadyUsb)continue;
            Row prior;object token=rows.TryGetValue(d.Transport,out prior)&&d.SameDevice(prior.Device)?prior.Token:new object();
            next.Add(d.Transport,new Row(d,token));
        }
        rows=next;hasFrame=true;return true;
    }
    internal NativeUsbObservation SelectObservedUsb(ulong nativeTransport){
        lock(gate){Row row;
            return hasFrame&&rows.TryGetValue(nativeTransport,out row)?new NativeUsbObservation(nativeTransport,generation,connection,row.Token):null;
        }
    }
    internal bool Current(NativeUsbObservation observation){
        lock(gate){Row row;return observation!=null&&hasFrame&&Match(observation.Generation,observation.Connection)&&rows.TryGetValue(observation.Transport,out row)&&Object.ReferenceEquals(row.Token,observation.Continuity);}
    }
    void InvalidateLocked(){hasFrame=false;rows.Clear();generation=null;connection=null;epoch=null;reader=null;}
    internal void End(object g,object c){lock(gate){if(Match(g,c))InvalidateLocked();}}
    // No socket creation. The actual host must supply an identity-verified,
    // already-open native stream and revoke on loss or shutdown. This single
    // frame operation is not authority to start a transport or deliver pixels.
    internal async Task<bool> ObserveFrameAsync(object g,object c,Stream stream,CancellationToken token){
        object thisEpoch,read=new object();
        lock(gate){if(!Match(g,c))return false;
            if(reader!=null){InvalidateLocked();throw new InvalidOperationException("Concurrent native tracker frame reads are not permitted.");}
            thisEpoch=epoch;reader=read;
        }
        try{
            var frame=await AdbSmartSocketFraming.ReadNativeTrackerFrameAsync(stream,token);
            lock(gate){token.ThrowIfCancellationRequested();return Match(g,c)&&Object.ReferenceEquals(epoch,thisEpoch)&&Object.ReferenceEquals(reader,read)&&ApplyLocked(frame);}
        }
        catch{lock(gate){if(Match(g,c)&&Object.ReferenceEquals(epoch,thisEpoch)&&Object.ReferenceEquals(reader,read))InvalidateLocked();}throw;}
        finally{lock(gate){if(Object.ReferenceEquals(epoch,thisEpoch)&&Object.ReferenceEquals(reader,read))reader=null;}}
    }
}
}
