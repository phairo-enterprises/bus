using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
namespace MAX.PrivatePhoneProof {
internal static class DaemonEndpointIdentityTests {
    static int checks;
    static void Check(bool ok,string name){if(!ok)throw new Exception(name);checks++;}
    static void Reject(Action run,string name){try{run();throw new Exception(name+" accepted");}catch(InvalidDataException){checks++;}catch(InvalidOperationException){checks++;}}
    static readonly uint ServerPid=120,ClientPid=400;
    static readonly IPEndPoint Server=new IPEndPoint(IPAddress.Loopback,5037),Client=new IPEndPoint(IPAddress.Loopback,49153),Client2=new IPEndPoint(IPAddress.Loopback,49154),Undefined=new IPEndPoint(IPAddress.Any,0);
    static readonly string Image=Path.Combine(Path.GetTempPath(),"MAX-identity-fixture","adb.exe");
    static TcpOwnerRow Listener(uint pid){return new TcpOwnerRow(2,pid,Server,Undefined);}
    static TcpOwnerRow C(uint pid){return new TcpOwnerRow(5,pid,Client,Server);}
    static TcpOwnerRow S(uint pid){return new TcpOwnerRow(5,pid,Server,Client);}
    static TcpOwnerRow[] Good(){return new[]{Listener(ServerPid),C(ClientPid),S(ServerPid)};}
    sealed class Process:IDaemonProcessObservation {
        internal uint Id=ServerPid;internal ulong Stamp=100001;internal string Path=Image;internal bool Alive=true,Closed;
        public uint Pid{get{return Id;}}public ulong CreationStamp{get{return Stamp;}}public string ImagePath{get{return Path;}}
        public bool IsAlive(){return Alive&&!Closed;}public void Dispose(){Closed=true;}
    }
    sealed class Source:IWindowsDaemonObservation {
        internal Process P=new Process();internal TcpOwnerRow[] Rows=Good();internal bool HashGood=true,Denied;internal int Queries,Open,HashChecks;
        internal Func<int,TcpOwnerRow[]> Change;
        public TcpOwnerRow[] ReadAdbRelevantIPv4Rows(){Queries++;if(Denied)throw new InvalidOperationException("fixture access unavailable");return Change==null?Rows:Change(Queries);}
        public IDaemonProcessObservation OpenReadOnlyProcess(uint pid){Open++;if(pid!=P.Id)throw new InvalidOperationException("fixture owner mismatch");return P;}
        public bool PinnedImageOnDisk(string path,string expectedHash){HashChecks++;return HashGood&&path==Image&&expectedHash=="850de62ff164027a78f23f4ff3e38b1c0b697d84b3271e72f27c345aac02bb5a";}
    }
    static void Put(byte[] bytes,int i,uint x){Buffer.BlockCopy(BitConverter.GetBytes(x),0,bytes,i,4);}
    static uint Address(IPAddress ip){return BitConverter.ToUInt32(ip.GetAddressBytes(),0);}
    static uint Port(int p){return (uint)(((p&255)<<8)|((p>>8)&255));}
    static byte[] Table(params TcpOwnerRow[] rows){var bytes=new byte[TcpOwnerCodec.FirstOffset+rows.Length*TcpOwnerCodec.RowBytes];Put(bytes,0,(uint)rows.Length);
        for(int j=0;j<rows.Length;j++){var r=rows[j];int i=TcpOwnerCodec.FirstOffset+j*TcpOwnerCodec.RowBytes;Put(bytes,i,r.State);Put(bytes,i+4,Address(r.Local.Address));Put(bytes,i+8,Port(r.Local.Port));Put(bytes,i+12,Address(r.Remote.Address));Put(bytes,i+16,Port(r.Remote.Port));Put(bytes,i+20,r.Pid);}return bytes;}
    static void Main(){
        // Verify layout and network byte order from a fixed byte fixture, not
        // a real Windows TCP table. Unrelated runner rows are not retained.
        Check(TcpOwnerCodec.FirstOffset==4&&TcpOwnerCodec.RowBytes==24,"DWORD native layout");
        byte[] known={1,0,0,0, 5,0,0,0, 127,0,0,1, 0xc0,0x01,0,0, 127,0,0,1, 0x13,0xad,0,0, 0x90,0x01,0,0};
        var decoded=TcpOwnerCodec.DecodeAdbRelevant(known);Check(decoded.Length==1&&decoded[0].Pid==400&&decoded[0].Local.Equals(Client)&&decoded[0].Remote.Equals(Server),"fixed little-endian row, network port");
        Check(TcpOwnerCodec.DecodeAdbRelevant(Table(new TcpOwnerRow(5,99,new IPEndPoint(IPAddress.Loopback,30000),new IPEndPoint(IPAddress.Loopback,80)),C(ClientPid))).Length==1,"unrelated row ignored");
        Reject(()=>TcpOwnerCodec.DecodeAdbRelevant(new byte[]{1,0,0,0}),"truncated native table");
        var source=new Source();using(var generation=PinnedDaemonGeneration.PinExisting(source,Image)){
            object g=generation.ObserveGenerationForConnection(Client,Server,ClientPid);Check(g!=null,"both exact endpoint owners established");
            source.Rows=new[]{Listener(ServerPid),C(ClientPid),S(ServerPid),new TcpOwnerRow(5,ClientPid,Client2,Server),new TcpOwnerRow(5,ServerPid,Server,Client2)};
            Check(Object.ReferenceEquals(g,generation.ObserveGenerationForConnection(Client2,Server,ClientPid)),"two distinct connections same held generation");
            Check(!generation.VerifiesConnection(new IPEndPoint(IPAddress.Loopback,49155),Server,ClientPid),"listener alone not sufficient for different tuple");
            Check(source.P.Closed&&generation.ObserveGenerationForConnection(Client,Server,ClientPid)==null,"failed ownership permanently revokes scope");
        }
        source=new Source();source.Rows=new[]{new TcpOwnerRow(2,ServerPid,new IPEndPoint(IPAddress.Any,5037),Undefined),C(ClientPid),S(ServerPid)};
        Reject(()=>PinnedDaemonGeneration.PinExisting(source,Image),"wildcard listener");Check(source.Open==0,"no process open on wildcard");
        source=new Source();source.Rows=new[]{Listener(ServerPid),Listener(13),C(ClientPid),S(ServerPid)};Reject(()=>PinnedDaemonGeneration.PinExisting(source,Image),"ambiguous listener");
        source=new Source();source.HashGood=false;Reject(()=>PinnedDaemonGeneration.PinExisting(source,Image),"wrong pinned image hash");Check(source.P.Closed,"hash failure closes read handle");
        source=new Source();source.P.Path=Image+".other";Reject(()=>PinnedDaemonGeneration.PinExisting(source,Image),"wrong process path");Check(source.P.Closed,"path failure closes handle");
        source=new Source();var observed=source;source.Change=n=>n==1?Good():new[]{Listener(999)};Reject(()=>PinnedDaemonGeneration.PinExisting(observed,Image),"listener changes during pin");Check(source.P.Closed,"changed listener closes handle");
        source=new Source();using(var generation=PinnedDaemonGeneration.PinExisting(source,Image)){
            source.Rows=new[]{Listener(ServerPid),C(ClientPid),S(999)};Check(!generation.VerifiesConnection(Client,Server,ClientPid)&&source.P.Closed,"server tuple wrong owner");}
        source=new Source();using(var generation=PinnedDaemonGeneration.PinExisting(source,Image)){
            source.Rows=new[]{Listener(ServerPid),C(999),S(ServerPid)};Check(!generation.VerifiesConnection(Client,Server,ClientPid),"client tuple wrong owner");}
        source=new Source();using(var generation=PinnedDaemonGeneration.PinExisting(source,Image)){
            source.Rows=new[]{Listener(ServerPid),C(ClientPid),S(ServerPid),S(ServerPid)};Check(!generation.VerifiesConnection(Client,Server,ClientPid),"duplicate tuple rejected");}
        source=new Source();using(var generation=PinnedDaemonGeneration.PinExisting(source,Image)){
            source.Rows=new[]{Listener(ServerPid),C(ClientPid),new TcpOwnerRow(8,ServerPid,Server,Client)};Check(!generation.VerifiesConnection(Client,Server,ClientPid),"closed state rejected");}
        source=new Source();using(var generation=PinnedDaemonGeneration.PinExisting(source,Image)){
            source.P.Stamp++;Check(!generation.VerifiesConnection(Client,Server,ClientPid)&&source.P.Closed,"process generation changed");}
        source=new Source();using(var generation=PinnedDaemonGeneration.PinExisting(source,Image)){
            source.P.Alive=false;Check(!generation.VerifiesConnection(Client,Server,ClientPid),"process exit rejects");}
        source=new Source();using(var generation=PinnedDaemonGeneration.PinExisting(source,Image)){
            source.Denied=true;Check(!generation.VerifiesConnection(Client,Server,ClientPid)&&source.P.Closed,"query unavailable closes handle");}
        source=new Source();using(var generation=PinnedDaemonGeneration.PinExisting(source,Image)){
            Check(generation.ObserveExistingNativeSocket(null)==null&&source.P.Closed,"null owned socket denied before OS query");}
        Console.WriteLine("read-only ADB endpoint ownership source fixture checks: "+checks+"; injected tables/handles only, no OS query, device or native consent");
    }
}
}
