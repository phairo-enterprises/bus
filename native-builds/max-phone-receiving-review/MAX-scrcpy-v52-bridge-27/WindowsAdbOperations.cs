// Private, unlinked Windows adapter. Native start is DISABLED until a
// separate review supplies its explicit internal gate and trusted host route.
using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace MAX.PrivatePhoneProof {
internal sealed class NativeViewAuthority : IViewAuthority {
    readonly Form owner;
    readonly Func<string,bool> consumeNativeGesture;
    // This callback must consume a host-owned one-use gesture, not a
    // boolean or claimed event originating from a WebView message.
    internal NativeViewAuthority(Form owner,Func<string,bool> consumeNativeGesture){
        if(owner==null||consumeNativeGesture==null)throw new ArgumentNullException();
        this.owner=owner;this.consumeNativeGesture=consumeNativeGesture;
    }
    public bool ConsumeGesture(string offerId){return consumeNativeGesture(offerId);}
    public Task<bool> ConfirmViewAsync(string label,CancellationToken token){
        token.ThrowIfCancellationRequested();
        if(owner.InvokeRequired||owner.IsDisposed)throw new InvalidOperationException("Native consent requires the live UI owner.");
        var accepted=MessageBox.Show(owner,"View "+label+" over USB? Live screen only; no control, audio or clipboard.","MAX phone view",MessageBoxButtons.YesNo,MessageBoxIcon.Question)==DialogResult.Yes;
        token.ThrowIfCancellationRequested();return Task.FromResult(accepted);
    }
}
internal sealed class WindowsAdbOperations : ITransportOperations {
    const string AdbHash="850de62ff164027a78f23f4ff3e38b1c0b697d84b3271e72f27c345aac02bb5a";
    const string ServerHash="24c077cb675b72adfa759e9d46a561585201a999fba172e196de85c71aae7e56";
    const int AdbPort=5037,CommandDeadlineMs=15000,AdbOutputLimit=1024*1024;
    readonly string directory,adbPath;
    public string BundledServerPath {get;private set;}
    // The proof has no caller. Do not set this gate from an app setting or
    // WebView message. A native reviewer must separately approve wiring.
    internal WindowsAdbOperations(bool separatelyReviewedNativeStart=false){
        if(!separatelyReviewedNativeStart)throw new InvalidOperationException("Private native start has not been reviewed.");
        directory=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"scrcpy");
        adbPath=Path.Combine(directory,"adb.exe");BundledServerPath=Path.Combine(directory,"scrcpy-server");
        RequireFileHash(adbPath,AdbHash);RequireFileHash(BundledServerPath,ServerHash);
    }
    static void RequireFileHash(string file,string expected){
        if(!File.Exists(file))throw new InvalidOperationException("Pinned phone dependency is missing.");
        using(var stream=File.OpenRead(file))using(var sha=SHA256.Create()){
            var digest=BitConverter.ToString(sha.ComputeHash(stream)).Replace("-","").ToLowerInvariant();
            if(digest!=expected)throw new InvalidOperationException("Pinned phone dependency hash differs.");
        }
    }
    static string Quote(string value){
        if(value.Length>0&&!value.Any(c=>char.IsWhiteSpace(c)||c=='"'))return value;
        var output=new StringBuilder("\"");int slash=0;
        foreach(char c in value){
            if(c=='\\'){slash++;continue;}
            if(c=='"'){output.Append('\\',2*slash+1).Append('"');slash=0;continue;}
            output.Append('\\',slash).Append(c);slash=0;
        }
        output.Append('\\',2*slash).Append('"');return output.ToString();
    }
    ProcessStartInfo StartInfo(string[] args){
        // Explicit existing LOCAL adb server; no user-supplied host or port.
        var full=new[]{"-H","127.0.0.1","-P","5037"}.Concat(args);
        var info=new ProcessStartInfo(adbPath,String.Join(" ",full.Select(Quote))){
            WorkingDirectory=directory,UseShellExecute=false,CreateNoWindow=true,
            RedirectStandardOutput=true,RedirectStandardError=true};
        foreach(var key in new[]{"ADB_SERVER_SOCKET","ANDROID_ADB_SERVER_ADDRESS","ANDROID_ADB_SERVER_PORT","ADB_SERVER_PORT","ANDROID_SERIAL"})
            info.EnvironmentVariables.Remove(key);
        return info;
    }
    static void KillOwned(Process p){try{if(p!=null&&!p.HasExited)p.Kill();}catch{}}
    // A stock adb CLI can restart an incompatible daemon automatically.
    // Preflight the existing local server through read-only host:version
    // BEFORE every subprocess, refusing absent or mismatched servers.
    // The stock client's check is not atomic; see SOURCE.md release gate.
    static async Task RequireExistingCompatibleServerAsync(CancellationToken caller){
        using(var timeout=CancellationTokenSource.CreateLinkedTokenSource(caller))
        using(var client=new TcpClient(AddressFamily.InterNetwork)){
            timeout.CancelAfter(1000);
            using(timeout.Token.Register(()=>client.Close())){
                await client.ConnectAsync(IPAddress.Loopback,AdbPort);
                var stream=client.GetStream();
                byte[] req=Encoding.ASCII.GetBytes("000chost:version");
                await stream.WriteAsync(req,0,req.Length,timeout.Token);
                string status=await ReadAsciiAsync(stream,4,timeout.Token);
                string length=await ReadAsciiAsync(stream,4,timeout.Token);
                if(status!="OKAY"||length!="0004"||await ReadAsciiAsync(stream,4,timeout.Token)!="0029")
                    throw new InvalidOperationException("Existing local ADB server version is unverified; do not restart it.");
            }
        }
    }
    static async Task<string> ReadAsciiAsync(Stream stream,int count,CancellationToken token){
        byte[] bytes=new byte[count];int offset=0;
        while(offset<count){int n=await stream.ReadAsync(bytes,offset,count-offset,token);if(n==0)throw new EndOfStreamException();offset+=n;}
        return Encoding.ASCII.GetString(bytes);
    }
    static async Task<string> BoundedTextAsync(StreamReader reader,CancellationToken token){
        var output=new StringBuilder();char[] buffer=new char[4096];
        for(;;){
            token.ThrowIfCancellationRequested();
            int count=await reader.ReadAsync(buffer,0,buffer.Length);
            if(count==0)break;
            if(output.Length+count>AdbOutputLimit)throw new InvalidOperationException("ADB output exceeded its bound.");
            output.Append(buffer,0,count);
        }
        return output.ToString();
    }
    static async Task DrainAsync(Stream stream){
        byte[] buffer=new byte[8192];
        try{while(await stream.ReadAsync(buffer,0,buffer.Length)>0){}}
        catch{ /* process shutdown closes this stream; never retain device logs */ }
    }
    public async Task<string> RunAsync(string[] args,CancellationToken caller){
        await RequireExistingCompatibleServerAsync(caller);
        caller.ThrowIfCancellationRequested();
        using(var timeout=CancellationTokenSource.CreateLinkedTokenSource(caller)){
            timeout.CancelAfter(CommandDeadlineMs);
            using(var process=Process.Start(StartInfo(args))){
                if(process==null)throw new InvalidOperationException("ADB command failed to start.");
                using(timeout.Token.Register(()=>KillOwned(process))){
                    var stdout=BoundedTextAsync(process.StandardOutput,timeout.Token);
                    var stderr=BoundedTextAsync(process.StandardError,timeout.Token);
                    var exited=Task.Run(()=>process.WaitForExit(CommandDeadlineMs));
                    // If either reader faults early, kill only this subprocess
                    // so a full pipe cannot deadlock the other bounded task.
                    stdout.ContinueWith(task=>{var ignored=task.Exception;KillOwned(process);},TaskContinuationOptions.OnlyOnFaulted);
                    stderr.ContinueWith(task=>{var ignored=task.Exception;KillOwned(process);},TaskContinuationOptions.OnlyOnFaulted);
                    Task all=Task.WhenAll(stdout,stderr,exited);
                    var first=await Task.WhenAny(all,Task.Delay(CommandDeadlineMs,timeout.Token));
                    if(first!=all||timeout.IsCancellationRequested){
                        KillOwned(process);throw new OperationCanceledException("ADB command deadline or cancellation.");
                    }
                    await all;string result=stdout.Result;
                    if(!exited.Result||process.ExitCode!=0)throw new InvalidOperationException("ADB command failed.");
                    return result;
                }
            }
        }
    }
    public async Task<IAdbProcess> LaunchAsync(string[] args,CancellationToken token){
        await RequireExistingCompatibleServerAsync(token);
        token.ThrowIfCancellationRequested();
        Process p=Process.Start(StartInfo(args));
        if(p==null)throw new InvalidOperationException("Phone server child could not start.");
        try{token.ThrowIfCancellationRequested();return new OwnedAdbChild(p);}
        catch{KillOwned(p);p.Dispose();throw;}
    }
    sealed class OwnedAdbChild : IAdbProcess {
        readonly Process child;
        // Constant buffer drains; no logs or raw device metadata exposed.
        readonly Task stdout,stderr;
        internal OwnedAdbChild(Process child){this.child=child;stdout=DrainAsync(child.StandardOutput.BaseStream);stderr=DrainAsync(child.StandardError.BaseStream);}
        public bool Exited{get{return child.HasExited;}}
        public Task<bool> WaitAsync(int timeoutMs){return Task.Run(()=>child.WaitForExit(timeoutMs));}
        public void KillOwned(){WindowsAdbOperations.KillOwned(child);}
        public void Dispose(){child.Dispose();}
    }
    public bool IsLoopbackOnly(int port){
        var listeners=IPGlobalProperties.GetIPGlobalProperties().GetActiveTcpListeners().Where(p=>p.Port==port).ToArray();
        // If the shared adb server has listen-all enabled, reject its wildcard
        // or non-loopback forward BEFORE starting the device server.
        return listeners.Any(p=>p.Address.Equals(IPAddress.Loopback))&&listeners.All(p=>IPAddress.IsLoopback(p.Address));
    }
    public async Task<IVideoConnection> ConnectLoopbackAsync(int port,CancellationToken token){
        var client=new TcpClient(AddressFamily.InterNetwork);
        try{
            using(token.Register(()=>client.Close())){
                await client.ConnectAsync(IPAddress.Loopback,port);
                token.ThrowIfCancellationRequested();
            }
            return new OwnedVideoConnection(client);
        }catch{client.Close();throw;}
    }
    sealed class OwnedVideoConnection : IVideoConnection {
        readonly TcpClient client;readonly NetworkStream stream;
        internal OwnedVideoConnection(TcpClient client){this.client=client;stream=client.GetStream();}
        public async Task<int> ReadAsync(byte[] buffer,int offset,int count,CancellationToken token){
            using(token.Register(()=>client.Close())){
                token.ThrowIfCancellationRequested();
                var n=await stream.ReadAsync(buffer,offset,count,token);token.ThrowIfCancellationRequested();return n;
            }
        }
        public void Dispose(){client.Close();}
    }
}
}
