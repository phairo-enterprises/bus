// Private source proof only: read-only Windows process/TCP ownership queries.
// No connection creation, ADB command, process launch/kill or native consent.
using System;
using System.Collections.Generic;
using System.IO;
using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Win32.SafeHandles;

namespace MAX.PrivatePhoneProof {
internal sealed class TcpOwnerRow {
    internal readonly uint State,Pid;
    internal readonly IPEndPoint Local,Remote;
    internal TcpOwnerRow(uint state,uint pid,IPEndPoint local,IPEndPoint remote){State=state;Pid=pid;Local=local;Remote=remote;}
}
internal static class TcpOwnerCodec {
    // MIB_TCPTABLE_OWNER_PID may include alignment padding. Derive the native
    // first row offset and row stride from the documented DWORD layouts.
    [StructLayout(LayoutKind.Sequential)] internal struct NativeRow {internal uint State,LocalAddress,LocalPort,RemoteAddress,RemotePort,Pid;}
    [StructLayout(LayoutKind.Sequential)] internal struct TablePrefix {internal uint Count;internal NativeRow First;}
    internal static readonly int FirstOffset=Marshal.OffsetOf(typeof(TablePrefix),"First").ToInt32();
    internal static readonly int RowBytes=Marshal.SizeOf(typeof(NativeRow));
    static IPAddress Address(uint packed){return new IPAddress(BitConverter.GetBytes(packed));}
    static int Port(uint packed){return (int)(((packed&255)<<8)|((packed>>8)&255));}
    internal static TcpOwnerRow[] DecodeAdbRelevant(byte[] bytes){
        if(!BitConverter.IsLittleEndian||bytes==null||bytes.Length<FirstOffset)throw new InvalidDataException("Invalid IPv4 owner table.");
        uint count=BitConverter.ToUInt32(bytes,0);
        if((ulong)count*(ulong)RowBytes>(ulong)(bytes.Length-FirstOffset))throw new InvalidDataException("Truncated IPv4 owner table.");
        var found=new List<TcpOwnerRow>();
        for(int n=0;n<(int)count;n++){
            int i=FirstOffset+n*RowBytes;uint state=BitConverter.ToUInt32(bytes,i),localAddress=BitConverter.ToUInt32(bytes,i+4),localPort=BitConverter.ToUInt32(bytes,i+8),remoteAddress=BitConverter.ToUInt32(bytes,i+12),remotePort=BitConverter.ToUInt32(bytes,i+16),pid=BitConverter.ToUInt32(bytes,i+20);
            int lp=Port(localPort),rp=Port(remotePort);
            // Never retain or log unrelated rows. LISTEN remote is undefined.
            if(lp!=5037 && (state==2||rp!=5037))continue;
            found.Add(new TcpOwnerRow(state,pid,new IPEndPoint(Address(localAddress),lp),new IPEndPoint(Address(remoteAddress),rp)));
        }
        return found.ToArray();
    }
}
internal interface IDaemonProcessObservation:IDisposable {
    uint Pid {get;}
    ulong CreationStamp {get;}
    string ImagePath {get;}
    bool IsAlive();
}
internal interface IWindowsDaemonObservation {
    TcpOwnerRow[] ReadAdbRelevantIPv4Rows();
    IDaemonProcessObservation OpenReadOnlyProcess(uint pid);
    bool PinnedImageOnDisk(string path,string expectedHash);
}
internal sealed class PinnedDaemonGeneration:IDisposable {
    const int AdbPort=5037;
    const string AdbHash="850de62ff164027a78f23f4ff3e38b1c0b697d84b3271e72f27c345aac02bb5a";
    readonly object gate=new object();readonly IWindowsDaemonObservation observer;readonly uint pid;readonly ulong creation;
    readonly object generation=new object();IDaemonProcessObservation held;
    PinnedDaemonGeneration(IWindowsDaemonObservation source,IDaemonProcessObservation process,uint p,ulong stamp){observer=source;held=process;pid=p;creation=stamp;}
    static bool Loopback(IPEndPoint endpoint){return endpoint!=null&&endpoint.Address.Equals(IPAddress.Loopback);}
    static bool Same(IPEndPoint a,IPEndPoint b){return a!=null&&b!=null&&a.Port==b.Port&&a.Address.Equals(b.Address);}
    static uint UniqueListener(TcpOwnerRow[] rows){
        if(rows==null)throw new InvalidDataException("Missing ADB owner table.");
        uint pid=0;foreach(var r in rows){
            if(r==null||r.Local==null)throw new InvalidDataException("Invalid ADB owner row.");
            if(r.State!=2||r.Local.Port!=AdbPort)continue;
            // Conservative: an ambiguous or wildcard IPv4 listener does not
            // qualify. IPv6 exposure is outside this IPv4 observation.
            if(pid!=0||!Loopback(r.Local)||r.Pid==0)throw new InvalidDataException("Ambiguous or non-loopback IPv4 ADB listener.");pid=r.Pid;
        }
        if(pid==0)throw new InvalidDataException("Existing IPv4 ADB listener unavailable.");return pid;
    }
    // Caller is a native owner, not a WebView message. Expected path is the
    // locally configured reviewed installation, not arbitrary user input.
    // An image-path/on-disk SHA observation is not a loaded-image attestation.
    internal static PinnedDaemonGeneration PinExisting(IWindowsDaemonObservation source,string expectedPath){
        if(source==null||String.IsNullOrEmpty(expectedPath)||!Path.IsPathRooted(expectedPath)||expectedPath.StartsWith("\\\\",StringComparison.Ordinal))throw new ArgumentException("Reviewed local ADB path required.");
        uint p=UniqueListener(source.ReadAdbRelevantIPv4Rows());IDaemonProcessObservation handle=null;
        try{handle=source.OpenReadOnlyProcess(p);if(handle==null||handle.Pid!=p||!handle.IsAlive())throw new InvalidDataException("ADB owner process unavailable.");
            ulong stamp=handle.CreationStamp;string observed=handle.ImagePath;
            if(stamp==0||!String.Equals(Path.GetFullPath(expectedPath),observed,StringComparison.OrdinalIgnoreCase)||!source.PinnedImageOnDisk(observed,AdbHash))throw new InvalidDataException("Pinned existing ADB image path or disk hash differs.");
            if(UniqueListener(source.ReadAdbRelevantIPv4Rows())!=p||!handle.IsAlive()||handle.CreationStamp!=stamp)throw new InvalidDataException("ADB owner changed during observation.");
            var result=new PinnedDaemonGeneration(source,handle,p,stamp);handle=null;return result;
        }finally{if(handle!=null)handle.Dispose();}
    }
    // This is only a snapshot observation. The actual caller must hold the
    // very same native socket/NetworkStream, never reconnect it or pass a
    // renderer-supplied tuple, and separately prove typed USB/native consent.
    internal bool VerifiesConnection(IPEndPoint local,IPEndPoint remote,uint nativeClientPid){
        lock(gate){if(held==null)return false;
            try{
                if(!Loopback(local)||!Loopback(remote)||remote.Port!=AdbPort||local.Port==AdbPort||local.Port==0||nativeClientPid==0||nativeClientPid==pid||!held.IsAlive()||held.CreationStamp!=creation){CloseLocked();return false;}
                var rows=observer.ReadAdbRelevantIPv4Rows();if(UniqueListener(rows)!=pid){CloseLocked();return false;}
                int client=0,server=0;
                foreach(var r in rows){
                    if(r.State==2)continue; // listener remote tuple is undefined
                    if(Same(r.Local,local)&&Same(r.Remote,remote)){if(r.State!=5||r.Pid!=nativeClientPid){CloseLocked();return false;}client++;}
                    if(Same(r.Local,remote)&&Same(r.Remote,local)){if(r.State!=5||r.Pid!=pid){CloseLocked();return false;}server++;}
                }
                if(client!=1||server!=1||!held.IsAlive()||held.CreationStamp!=creation){CloseLocked();return false;}
                return true;
            }catch{CloseLocked();return false;}
        }
    }
    internal object ObserveGenerationForConnection(IPEndPoint local,IPEndPoint remote,uint nativeClientPid){lock(gate){return VerifiesConnection(local,remote,nativeClientPid)?generation:null;}}
    // Intended future native receiver path: the owner hands in its already
    // connected exact Socket object, never a JS-supplied endpoint pair. No
    // connect/start/close operation is performed here. Caller retains this
    // object and re-observes the same instance before each relevant exchange.
    internal object ObserveExistingNativeSocket(Socket nativeSocket){
        try{
            if(nativeSocket==null||nativeSocket.AddressFamily!=AddressFamily.InterNetwork||nativeSocket.SocketType!=SocketType.Stream||nativeSocket.ProtocolType!=ProtocolType.Tcp||!nativeSocket.Connected){Dispose();return null;}
            var local=nativeSocket.LocalEndPoint as IPEndPoint;var remote=nativeSocket.RemoteEndPoint as IPEndPoint;
            using(var current=Process.GetCurrentProcess())return ObserveGenerationForConnection(local,remote,checked((uint)current.Id));
        }catch{Dispose();return null;}
    }
    void CloseLocked(){var old=held;held=null;if(old!=null){try{old.Dispose();}catch{}}}
    public void Dispose(){lock(gate){CloseLocked();}}
}
// Actual read-only Win32 adapters are compiled for review but never invoked by
// the mock runner. Do not wire to an ordinary start or any live endpoint.
internal sealed class WindowsDaemonObservation:IWindowsDaemonObservation {
    const uint ErrorInsufficientBuffer=122,ProcessQueryLimited=0x1000,Synchronize=0x00100000,WaitTimeout=258;
    const uint AfInet=2,OwnerPidAll=5;
    // Existing native proof also bounds ADB output to 1 MiB. If a system
    // table exceeds that budget, no proof is returned, not a partial match.
    const uint MaxTableBytes=1024*1024;
    [DllImport("iphlpapi.dll",SetLastError=false)]static extern uint GetExtendedTcpTable(IntPtr table,ref uint size,[MarshalAs(UnmanagedType.Bool)]bool order,uint af,uint tableClass,uint reserved);
    [DllImport("kernel32.dll",SetLastError=true)]static extern SafeKernelProcessHandle OpenProcess(uint access,[MarshalAs(UnmanagedType.Bool)]bool inherit,uint pid);
    [DllImport("kernel32.dll",SetLastError=true)]static extern uint GetProcessId(SafeKernelProcessHandle process);
    [DllImport("kernel32.dll",SetLastError=true)]static extern uint WaitForSingleObject(SafeKernelProcessHandle process,uint milliseconds);
    [StructLayout(LayoutKind.Sequential)]struct FileTime{internal uint Low,High;}
    [DllImport("kernel32.dll",SetLastError=true)][return:MarshalAs(UnmanagedType.Bool)]static extern bool GetProcessTimes(SafeKernelProcessHandle process,out FileTime creation,out FileTime exit,out FileTime kernel,out FileTime user);
    [DllImport("kernel32.dll",SetLastError=true,CharSet=CharSet.Unicode,ExactSpelling=true)][return:MarshalAs(UnmanagedType.Bool)]static extern bool QueryFullProcessImageNameW(SafeKernelProcessHandle process,uint flags,StringBuilder path,ref uint size);
    internal sealed class SafeKernelProcessHandle:SafeHandleZeroOrMinusOneIsInvalid {
        public SafeKernelProcessHandle():base(true){}
        [DllImport("kernel32.dll",SetLastError=true)][return:MarshalAs(UnmanagedType.Bool)]static extern bool CloseHandle(IntPtr handle);
        protected override bool ReleaseHandle(){return CloseHandle(handle);}
    }
    sealed class HeldProcess:IDaemonProcessObservation {
        readonly SafeKernelProcessHandle h;
        internal HeldProcess(SafeKernelProcessHandle handle){h=handle;}
        public uint Pid{get{return GetProcessId(h);}}
        public ulong CreationStamp{get{FileTime c,e,k,u;if(!GetProcessTimes(h,out c,out e,out k,out u))throw new InvalidOperationException("Cannot observe process creation time.");return ((ulong)c.High<<32)|c.Low;}}
        public string ImagePath{get{var b=new StringBuilder(32768);uint n=(uint)b.Capacity;if(!QueryFullProcessImageNameW(h,0,b,ref n)||n==0)throw new InvalidOperationException("Cannot observe process image path.");return b.ToString();}}
        public bool IsAlive(){return !h.IsClosed&&!h.IsInvalid&&WaitForSingleObject(h,0)==WaitTimeout;}
        public void Dispose(){h.Dispose();}
    }
    public TcpOwnerRow[] ReadAdbRelevantIPv4Rows(){
        uint size=0;uint result=GetExtendedTcpTable(IntPtr.Zero,ref size,false,AfInet,OwnerPidAll,0);
        if(result!=ErrorInsufficientBuffer||size<4||size>MaxTableBytes)throw new InvalidOperationException("IPv4 owner table unavailable within bound.");
        IntPtr buffer=Marshal.AllocHGlobal((int)size);byte[] bytes=null;uint capacity=size;
        try{
            result=GetExtendedTcpTable(buffer,ref size,false,AfInet,OwnerPidAll,0);
            if(result!=0||size<4||size>capacity)throw new InvalidOperationException("IPv4 owner table changed or unavailable.");
            bytes=new byte[(int)size];Marshal.Copy(buffer,bytes,0,bytes.Length);return TcpOwnerCodec.DecodeAdbRelevant(bytes);
        }finally{if(bytes!=null)Array.Clear(bytes,0,bytes.Length);Marshal.FreeHGlobal(buffer);}
    }
    public IDaemonProcessObservation OpenReadOnlyProcess(uint pid){
        var h=OpenProcess(ProcessQueryLimited|Synchronize,false,pid);
        if(h==null||h.IsInvalid){if(h!=null)h.Dispose();throw new InvalidOperationException("Existing process observation unavailable.");}
        return new HeldProcess(h);
    }
    public bool PinnedImageOnDisk(string path,string expectedHash){
        using(var f=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read))using(var sha=SHA256.Create()){
            return String.Equals(BitConverter.ToString(sha.ComputeHash(f)).Replace("-","").ToLowerInvariant(),expectedHash,StringComparison.Ordinal);
        }
    }
}
}
