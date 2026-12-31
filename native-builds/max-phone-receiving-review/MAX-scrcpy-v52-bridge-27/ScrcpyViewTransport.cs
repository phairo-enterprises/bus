// Private C# 5 / .NET Framework 4.5+ transport proof. Not linked into MAX.
// No control channel. See SOURCE.md for upstream and explicit release gates.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace MAX.PrivatePhoneProof {
internal interface IViewAuthority {
    // Trusted native dispatch must issue and consume a one-use gesture
    // for the exact offer. Never implement this as an untrusted JS bool.
    bool ConsumeGesture(string offerId);
    Task<bool> ConfirmViewAsync(string deviceModel, CancellationToken token);
}
internal interface IAdbProcess : IDisposable {
    bool Exited { get; }
    Task<bool> WaitAsync(int timeoutMs);
    void KillOwned();
}
internal interface IVideoConnection : IDisposable {
    Task<int> ReadAsync(byte[] buffer, int offset, int count, CancellationToken token);
}
internal interface ITransportOperations {
    // These internal methods are not exposed over WebView or any network.
    // The manager alone constructs arguments from fixed literals and a
    // validated native device record.
    string BundledServerPath { get; }
    Task<string> RunAsync(string[] args, CancellationToken token);
    Task<IAdbProcess> LaunchAsync(string[] args, CancellationToken token);
    bool IsLoopbackOnly(int port);
    Task<IVideoConnection> ConnectLoopbackAsync(int port, CancellationToken token);
}
internal sealed class DeviceOffer {
    public string Id { get; private set; }
    public string Label { get; private set; }
    internal DeviceOffer(string id,string label){Id=id;Label=label;}
}
internal sealed class ViewReceipt {
    public string SessionId { get; private set; }
    public string State { get; private set; }
    internal ViewReceipt(string id,string state){SessionId=id;State=state;}
}
internal sealed class VideoChunk {
    public string SessionId { get; private set; }
    public byte[] Data { get; private set; }
    public bool End { get; private set; }
    internal VideoChunk(string id,byte[] data,bool end){SessionId=id;Data=data;End=end;}
}
internal sealed class ViewTransport {
    const int ChunkBytes = 64 * 1024;
    const int ConnectWindowMs = 10000, ConnectAttemptMs = 500, RetryDelayMs = 100;
    const int ReadWindowMs = 5000, CleanupWindowMs = 10000;
    readonly ITransportOperations ops;
    readonly IViewAuthority authority;
    readonly object gate = new object();
    readonly Dictionary<string,Device> offers = new Dictionary<string,Device>();
    readonly Dictionary<string,Session> sessions = new Dictionary<string,Session>();
    bool shuttingDown;

    sealed class EndOfStreamFault:Exception {}
    sealed class ProtocolFault:Exception {internal ProtocolFault():base("Invalid scrcpy initial byte."){}}
    sealed class Device {
        internal string Serial,Label,TransportId;
        internal Device(string serial,string label,string transportId){Serial=serial;Label=label;TransportId=transportId;}
    }
    sealed class Session {
        internal string Id,Scid,RemotePath,SocketName;
        internal Device Device;
        internal readonly CancellationTokenSource Stop = new CancellationTokenSource();
        internal readonly TaskCompletionSource<bool> Started = new TaskCompletionSource<bool>();
        internal readonly SemaphoreSlim Reader = new SemaphoreSlim(1,1);
        internal int Port;
        internal bool PushAttempted,ForwardAttempted,Active;
        internal IAdbProcess Child;
        internal IVideoConnection Video;
        internal Task<bool> Cleaning;
        internal Session(string id,string scid,Device device){
            Id=id;Scid=scid;Device=device;
            RemotePath="/data/local/tmp/max-scrcpy-v52-"+id+".jar";
            SocketName="localabstract:scrcpy_"+scid;
        }
    }
    internal ViewTransport(ITransportOperations operations,IViewAuthority viewAuthority){
        if(operations==null||viewAuthority==null)throw new ArgumentNullException();
        ops=operations;authority=viewAuthority;
    }
    // Bridge must use precisely the injected transport's one-use authority.
    internal bool UsesAuthority(IViewAuthority candidate){return Object.ReferenceEquals(authority,candidate);}
    static string Opaque(){return Guid.NewGuid().ToString("N");}
    static bool IsOpaque(string value){return value!=null&&Regex.IsMatch(value,@"\A[a-f0-9]{32}\z");}
    static bool SerialValid(string serial){
        // No IP:port, shell metacharacters, option-looking values, emulator
        // or mDNS endpoints. USB proof is still required separately.
        return serial!=null&&Regex.IsMatch(serial,@"\A[A-Za-z0-9][A-Za-z0-9._-]{0,127}\z")
            &&!serial.StartsWith("emulator-",StringComparison.OrdinalIgnoreCase)
            &&!serial.EndsWith("._tcp",StringComparison.OrdinalIgnoreCase);
    }
    static string[] Lines(string text){return text.Split(new[]{'\r','\n'},StringSplitOptions.RemoveEmptyEntries);}
    static string[] Words(string line){return Regex.Split(line.Trim(),@"\s+");}
    static string Property(string[] words,string name){
        foreach(var word in words)if(word.StartsWith(name,StringComparison.Ordinal))return word.Substring(name.Length);
        return null;
    }
    static bool UsbPath(string value){return value!=null&&value.StartsWith("usb:",StringComparison.Ordinal)&&value.Length>4;}
    static string[] For(Device d,params string[] args){return new[]{"-s",d.Serial}.Concat(args).ToArray();}
    async Task<List<Device>> AuthorizedUsbAsync(CancellationToken token,string onlySerial=null){
        var rows=await ops.RunAsync(new[]{"devices","-l"},token);
        var result=new List<Device>();
        foreach(var line in Lines(rows)){
            var words=Words(line);
            if(words.Length<2||words[1]!="device"||!SerialValid(words[0])||(onlySerial!=null&&words[0]!=onlySerial))continue;
            var serial=words[0];var transport=Property(words,"transport_id:");
            ulong transportNumber;
            if(!UInt64.TryParse(transport,NumberStyles.None,CultureInfo.InvariantCulture,out transportNumber)||transportNumber==0)continue;
            bool usb=words.Skip(2).Any(UsbPath);
            if(!usb){
                // Extended output may omit the usb: field on libusb. Fail
                // closed unless the fixed query proves the exact USB path.
                try{usb=UsbPath((await ops.RunAsync(new[]{"-s",serial,"get-devpath"},token)).Trim());}
                catch(OperationCanceledException){throw;}
                catch{usb=false;}
            }
            if(!usb)continue;
            var model=Property(words,"model:");
            string label=model!=null&&Regex.IsMatch(model,@"\A[A-Za-z0-9_.-]{1,80}\z")?model.Replace('_',' '):"Android phone";
            result.Add(new Device(serial,label,transport));
        }
        // Duplicate serial records are ambiguous even if both look authorized.
        return result.Where(d=>result.Count(other=>other.Serial==d.Serial)==1).ToList();
    }
    internal async Task<DeviceOffer[]> DiscoverAsync(CancellationToken token){
        var rows=await AuthorizedUsbAsync(token);
        lock(gate){
            if(shuttingDown)throw new InvalidOperationException("Phone host is closed.");
            offers.Clear();
            var result=new List<DeviceOffer>();
            foreach(var device in rows){
                if(sessions.Values.Any(s=>s.Device.Serial==device.Serial))continue;
                var id=Opaque();offers.Add(id,device);result.Add(new DeviceOffer(id,device.Label));
            }
            return result.ToArray();
        }
    }
    static string NewScid(){
        byte[] bytes=new byte[4];
        using(var rng=RandomNumberGenerator.Create())rng.GetBytes(bytes);
        uint value=BitConverter.ToUInt32(bytes,0)&0x7fffffffu;
        return value.ToString("x8",CultureInfo.InvariantCulture);
    }
    async Task CheckSelectedAsync(Device selected,CancellationToken token){
        var now=await AuthorizedUsbAsync(token,selected.Serial);
        if(!now.Any(d=>d.Serial==selected.Serial&&d.TransportId==selected.TransportId))
            throw new InvalidOperationException("Selected authorized USB transport changed.");
    }
    string[] LaunchArgs(Session s){
        // Exact v5.2 server entry shape; per-session classpath avoids
        // overwriting the ordinary scrcpy JAR. No control socket, audio,
        // clipboard, extra device-name metadata, camera, screen power-on,
        // touches or arbitrary host arguments.
        return For(s.Device,"shell","CLASSPATH="+s.RemotePath,"app_process","/",
            "com.genymobile.scrcpy.Server","5.2","scid="+s.Scid,
            "video=true","video_codec=h264","audio=false","control=false",
            "tunnel_forward=true","clipboard_autosync=false","power_on=false",
            "send_device_meta=false","send_dummy_byte=true","send_frame_meta=true",
            "send_stream_meta=true","cleanup=true","log_level=warn");
    }
    internal async Task<ViewReceipt> StartViewAsync(string offerId,CancellationToken caller){
        if(!IsOpaque(offerId)||!authority.ConsumeGesture(offerId))throw new InvalidOperationException("A fresh native gesture is required.");
        Session s;
        lock(gate){
            Device d;
            if(shuttingDown||!offers.TryGetValue(offerId,out d))throw new InvalidOperationException("Phone offer is no longer current.");
            offers.Remove(offerId);
            if(sessions.Values.Any(other=>other.Device.Serial==d.Serial))throw new InvalidOperationException("This USB phone already has a view.");
            string scid;do{scid=NewScid();}while(sessions.Values.Any(other=>other.Scid==scid));
            s=new Session(Opaque(),scid,d);sessions.Add(s.Id,s);
        }
        using(var start=CancellationTokenSource.CreateLinkedTokenSource(caller,s.Stop.Token)){
            try{
              try{
                start.Token.ThrowIfCancellationRequested();
                // Modal native confirmation is per selected physical device.
                // No push, forward, capture or process before this answer.
                if(!await authority.ConfirmViewAsync(s.Device.Label,start.Token)){
                    bool clean=await CleanOnce(s);return new ViewReceipt(null,clean?"cancelled":"cleanup-unverified");
                }
                await CheckSelectedAsync(s.Device,start.Token);
                s.PushAttempted=true;
                await ops.RunAsync(For(s.Device,"push",ops.BundledServerPath,s.RemotePath),start.Token);
                await CheckSelectedAsync(s.Device,start.Token);
                s.ForwardAttempted=true;
                var answer=await ops.RunAsync(For(s.Device,"forward","--no-rebind","tcp:0",s.SocketName),start.Token);
                ushort allocated;
                if(!UInt16.TryParse(answer.Trim(),NumberStyles.None,CultureInfo.InvariantCulture,out allocated)||allocated==0)
                    throw new InvalidOperationException("ADB did not return one allocated port.");
                s.Port=allocated;
                await ConfirmForwardAsync(s,start.Token);
                if(!ops.IsLoopbackOnly(s.Port))throw new InvalidOperationException("Forward is not confirmed loopback-only.");
                // Verify the selected USB transport immediately before launch.
                await CheckSelectedAsync(s.Device,start.Token);
                await ConfirmForwardAsync(s,start.Token);
                if(!ops.IsLoopbackOnly(s.Port))throw new InvalidOperationException("Forward no longer loopback-only.");
                s.Child=await ops.LaunchAsync(LaunchArgs(s),start.Token);
                s.Video=await ConnectAndReadDummyAsync(s,start.Token);
                // Upstream closes its adb forward immediately after all
                // enabled sockets connect. Here there is exactly ONE socket.
                if(!await RemoveOwnedForwardAsync(s,start.Token))throw new InvalidOperationException("Could not remove the exact owned forward.");
                start.Token.ThrowIfCancellationRequested();
                lock(gate){s.Active=true;}
                return new ViewReceipt(s.Id,"view");
              }catch{
                // Framework C#5 does not permit await inside a catch clause.
                // The failure path below still awaits the same owned cleanup.
              }
              bool failureClean=await CleanOnce(s);
              // Never reveal native arguments, paths, serials or logs.
              if(!failureClean)return new ViewReceipt(null,"cleanup-unverified");
              if(start.IsCancellationRequested)return new ViewReceipt(null,"cancelled");
              return new ViewReceipt(null,"error");
            }finally{s.Started.TrySetResult(true);}
        }
    }
    async Task<IVideoConnection> ConnectAndReadDummyAsync(Session s,CancellationToken token){
        using(var window=CancellationTokenSource.CreateLinkedTokenSource(token)){
            window.CancelAfter(ConnectWindowMs);
            while(!window.IsCancellationRequested){
                window.Token.ThrowIfCancellationRequested();
                if(s.Child.Exited)throw new InvalidOperationException("Phone server exited before connection.");
                IVideoConnection connection=null;
                try{
                    using(var attempt=CancellationTokenSource.CreateLinkedTokenSource(window.Token)){
                        attempt.CancelAfter(ConnectAttemptMs);
                        connection=await ops.ConnectLoopbackAsync(s.Port,attempt.Token);
                        byte[] dummy=new byte[1];
                        if(await connection.ReadAsync(dummy,0,1,attempt.Token)!=1)
                            throw new EndOfStreamFault();
                        if(dummy[0]!=0)throw new ProtocolFault();
                        return connection;
                    }
                }catch(ProtocolFault){
                    if(connection!=null)connection.Dispose();throw;
                }catch(OperationCanceledException){
                    if(connection!=null)connection.Dispose();
                    window.Token.ThrowIfCancellationRequested();
                }catch{
                    if(connection!=null)connection.Dispose();
                    window.Token.ThrowIfCancellationRequested();
                }
                await Task.Delay(RetryDelayMs,window.Token);
            }
            throw new OperationCanceledException();
        }
    }
    async Task<int[]> OwnedForwardPortsAsync(Session s,CancellationToken token){
        var list=await ops.RunAsync(For(s.Device,"forward","--list"),token);
        var owned=new List<int>();
        foreach(var line in Lines(list)){
            var words=Words(line);
            if(words.Length!=3||words[0]!=s.Device.Serial||words[2]!=s.SocketName||!words[1].StartsWith("tcp:",StringComparison.Ordinal))continue;
            ushort port;
            if(UInt16.TryParse(words[1].Substring(4),NumberStyles.None,CultureInfo.InvariantCulture,out port)&&port!=0)owned.Add(port);
        }
        return owned.ToArray();
    }
    async Task ConfirmForwardAsync(Session s,CancellationToken token){
        var owned=await OwnedForwardPortsAsync(s,token);
        if(owned.Length!=1||owned[0]!=s.Port)throw new InvalidOperationException("Cannot prove forward ownership.");
    }
    async Task<bool> RemoveOwnedForwardAsync(Session s,CancellationToken token){
        if(!s.ForwardAttempted)return true;
        var owned=await OwnedForwardPortsAsync(s,token);
        if(owned.Length==0){s.ForwardAttempted=false;return true;}
        // If forward creation failed before reporting a port, the unique
        // socket name + selected serial recover ONLY that forward.
        if(owned.Length!=1||(s.Port!=0&&s.Port!=owned[0]))return false;
        await ops.RunAsync(For(s.Device,"forward","--remove","tcp:"+owned[0].ToString(CultureInfo.InvariantCulture)),token);
        s.ForwardAttempted=false;return true;
    }
    Session Find(string id){
        lock(gate){Session s;return IsOpaque(id)&&sessions.TryGetValue(id,out s)?s:null;}
    }
    internal async Task<VideoChunk> ReadAsync(string id,CancellationToken caller){
        var s=Find(id);
        if(s==null||!s.Active)throw new InvalidOperationException("Phone view is not active.");
        if(!await s.Reader.WaitAsync(0))throw new InvalidOperationException("One read per phone view.");
        bool end=false;byte[] output=null;
        try{
            using(var bounded=CancellationTokenSource.CreateLinkedTokenSource(caller,s.Stop.Token)){
                bounded.CancelAfter(ReadWindowMs);
                var buffer=new byte[ChunkBytes];
                int count=await s.Video.ReadAsync(buffer,0,buffer.Length,bounded.Token);
                bounded.Token.ThrowIfCancellationRequested();
                if(count<0||count>buffer.Length)throw new InvalidOperationException("Invalid transport read.");
                end=count==0;output=new byte[count];Buffer.BlockCopy(buffer,0,output,0,count);
            }
        }catch{end=true;output=new byte[0];}
        finally{s.Reader.Release();}
        if(end)await CloseAsync(id);
        else if(s.Stop.IsCancellationRequested){await CloseAsync(id);end=true;output=new byte[0];}
        return new VideoChunk(id,output,end);
    }
    internal async Task<ViewReceipt> CloseAsync(string id){
        if(!IsOpaque(id))throw new InvalidOperationException("Invalid opaque phone view ID.");
        var s=Find(id);
        if(s==null)return new ViewReceipt(id,"closed");
        s.Stop.Cancel();await s.Started.Task;
        bool clean=await CleanOnce(s);
        return new ViewReceipt(id,clean?"closed":"cleanup-unverified");
    }
    internal async Task<ViewReceipt[]> CloseAllAsync(){
        Session[] active;
        lock(gate){shuttingDown=true;offers.Clear();active=sessions.Values.ToArray();}
        // Signal every owned session before waiting for any individual close.
        foreach(var session in active)session.Stop.Cancel();
        return await Task.WhenAll(active.Select(async session=>{await session.Started.Task;
            bool clean=await CleanOnce(session);return new ViewReceipt(session.Id,clean?"closed":"cleanup-unverified");}));
    }
    Task<bool> CleanOnce(Session s){
        lock(s){if(s.Cleaning==null)s.Cleaning=CleanAsync(s);return s.Cleaning;}
    }
    async Task<bool> CleanAsync(Session s){
        lock(gate){s.Active=false;}
        bool clean=true;
        if(s.Video!=null){try{s.Video.Dispose();}catch{clean=false;}}
        using(var cleanup=new CancellationTokenSource(CleanupWindowMs)){
            try{if(!await RemoveOwnedForwardAsync(s,cleanup.Token))clean=false;}catch{clean=false;}
            if(s.Child!=null){
                try{
                    // Upstream exits on the closing video socket. If it does
                    // not, only terminate this exact owned local child; the
                    // remote termination is not asserted in that case.
                    if(!await s.Child.WaitAsync(2000)){s.Child.KillOwned();await s.Child.WaitAsync(2000);clean=false;}
                }catch{clean=false;}
                finally{try{s.Child.Dispose();}catch{clean=false;}}
            }
            if(s.PushAttempted){
                try{await CheckSelectedAsync(s.Device,cleanup.Token);await ops.RunAsync(For(s.Device,"shell","rm","-f",s.RemotePath),cleanup.Token);}catch{clean=false;}
            }
        }
        lock(gate){sessions.Remove(s.Id);}
        return clean;
    }
}
}
