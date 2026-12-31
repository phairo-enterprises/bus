// Private in-memory AOSP sync-v1 framing proof. No sockets, processes,
// filesystem writes, shell, arbitrary data/path API, or native wiring.
using System;
using System.Globalization;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

namespace MAX.PrivatePhoneProof {
internal enum SyncUploadState { Rejected, Accepted, RemoteFailure, MalformedResponse, Interrupted, AcceptedQuitUnverified }
internal sealed class SyncUploadReceipt {
    internal readonly SyncUploadState State;
    internal readonly bool RemoteStageMayExist,UploadAccepted,QuitWritten;
    internal SyncUploadReceipt(SyncUploadState state,bool mayExist,bool accepted,bool quit){
        State=state;RemoteStageMayExist=mayExist;UploadAccepted=accepted;QuitWritten=quit;
    }
}
internal static class AdbSyncUploadFraming {
    // Pinned actual scrcpy-server bytes from MAX-Windows-10.zip.
    internal const int PinnedServerLength=734678;
    internal const string PinnedServerSha256="24c077cb675b72adfa759e9d46a561585201a999fba172e196de85c71aae7e56";
    internal const int DataMaximum=64*1024;
    internal const int StatusMaximum=DataMaximum;
    const int PathMaximum=1024;
    const int RequestedMode=33152; // S_IFREG | 0600, decimal. Server may broaden permission bits.
    static bool Token(string id){
        if(id==null||id.Length!=32)return false;
        foreach(char c in id)if(!((c>='0'&&c<='9')||(c>='a'&&c<='f')))return false;
        return true;
    }
    internal static string ScopedPath(string sessionId){
        if(!Token(sessionId))throw new ArgumentException("Invalid opaque staging session ID.");
        // Exact current ViewTransport.RemotePath; not caller supplied.
        return "/data/local/tmp/max-scrcpy-v52-"+sessionId+".jar";
    }
    static byte[] Header(string id,uint value){
        var h=new byte[8];
        h[0]=(byte)id[0];h[1]=(byte)id[1];h[2]=(byte)id[2];h[3]=(byte)id[3];
        h[4]=(byte)value;h[5]=(byte)(value>>8);h[6]=(byte)(value>>16);h[7]=(byte)(value>>24);
        return h;
    }
    static uint Length(byte[] h){return (uint)h[4]|((uint)h[5]<<8)|((uint)h[6]<<16)|((uint)h[7]<<24);}
    static bool IsId(byte[] h,string id){return h[0]==id[0]&&h[1]==id[1]&&h[2]==id[2]&&h[3]==id[3];}
    static void Write(MemoryStream channel,byte[] data,int offset,int count,CancellationToken cancellation){
        cancellation.ThrowIfCancellationRequested();channel.Write(data,offset,count);
        cancellation.ThrowIfCancellationRequested();
    }
    static void ReadExact(MemoryStream channel,byte[] data,int count,CancellationToken cancellation){
        int at=0;
        while(at<count){
            cancellation.ThrowIfCancellationRequested();
            int got=channel.Read(data,at,count-at);
            if(got<=0||got>count-at)throw new InvalidDataException("Truncated or invalid sync status.");
            at+=got;
        }
        cancellation.ThrowIfCancellationRequested();
    }
    static bool MatchesPin(byte[] snapshot){
        if(snapshot.Length!=PinnedServerLength)return false;
        using(var sha=SHA256.Create()){
            string digest=BitConverter.ToString(sha.ComputeHash(snapshot)).Replace("-","").ToLowerInvariant();
            return String.Equals(digest,PinnedServerSha256,StringComparison.Ordinal);
        }
    }
    // The only ordinary entry accepts bytes of the exact pinned bundle.
    // It owns and closes the injected MEMORY exchange on every outcome.
    internal static SyncUploadReceipt UploadPinned(MemoryStream memoryExchange,byte[] bundledServer,string sessionId,uint modificationSeconds,CancellationToken cancellation){
        return Upload(memoryExchange,bundledServer,sessionId,modificationSeconds,cancellation,false);
    }
#if MAX_SYNC_MOCK
    // This seam exists ONLY in the private fake-stream test executable.
    // It is absent from the ordinary/reference build.
    internal static SyncUploadReceipt UploadFixture(MemoryStream fixtureExchange,byte[] fixture,string sessionId,uint modificationSeconds,CancellationToken cancellation){
        return Upload(fixtureExchange,fixture,sessionId,modificationSeconds,cancellation,true);
    }
#endif
    static SyncUploadReceipt Upload(MemoryStream channel,byte[] supplied,string id,uint mtime,CancellationToken token,bool fixture){
        if(channel==null)throw new ArgumentNullException("channel");
        bool attempted=false,accepted=false,quit=false;
        SyncUploadState state=SyncUploadState.Rejected;
        try{
            if(!Token(id)||supplied==null||supplied.Length==0||supplied.Length>PinnedServerLength)
                return new SyncUploadReceipt(state,false,false,false);
            // Snapshot before checking hash so external mutation after SEND
            // cannot substitute different bytes. No file paths are accepted.
            byte[] data=(byte[])supplied.Clone();
#if MAX_SYNC_MOCK
            bool valid=fixture||MatchesPin(data);
#else
            bool valid=MatchesPin(data);
#endif
            if(!valid)return new SyncUploadReceipt(state,false,false,false);
            token.ThrowIfCancellationRequested();
            string spec=ScopedPath(id)+","+RequestedMode.ToString(CultureInfo.InvariantCulture);
            byte[] path=Encoding.ASCII.GetBytes(spec);
            if(path.Length==0||path.Length>PathMaximum)return new SyncUploadReceipt(state,false,false,false);
            // Once the first write is attempted, a real remote stage might
            // exist even if the upload later fails. Never infer unlink.
            attempted=true;
            Write(channel,Header("SEND",(uint)path.Length),0,8,token);
            Write(channel,path,0,path.Length,token);
            for(int offset=0;offset<data.Length;){
                int count=Math.Min(DataMaximum,data.Length-offset);
                Write(channel,Header("DATA",(uint)count),0,8,token);
                Write(channel,data,offset,count,token);offset+=count;
            }
            // DONE's uint32 field is the modification time, not byte length.
            Write(channel,Header("DONE",mtime),0,8,token);
            channel.Flush();
            byte[] reply=new byte[8];ReadExact(channel,reply,8,token);
            uint size=Length(reply);
            if(IsId(reply,"OKAY")){
                if(size!=0)throw new InvalidDataException("Nonzero OKAY message length.");
                accepted=true;state=SyncUploadState.Accepted;
                // One-way QUIT, zero path length. No fabricated response.
                Write(channel,Header("QUIT",0),0,8,token);
                channel.Flush();quit=true;
            }else if(IsId(reply,"FAIL")){
                if(size>StatusMaximum)throw new InvalidDataException("Oversized FAIL reason.");
                // Consume bounded fragmented error bytes, never publish raw
                // reason strings (they may contain device paths).
                byte[] scratch=new byte[Math.Min((int)size,4096)];
                uint remaining=size;
                while(remaining>0){int n=(int)Math.Min((uint)scratch.Length,remaining);ReadExact(channel,scratch,n,token);remaining-=(uint)n;}
                Array.Clear(scratch,0,scratch.Length);
                state=SyncUploadState.RemoteFailure;
            }else throw new InvalidDataException("Unexpected sync response.");
        }catch(InvalidDataException){state=accepted?SyncUploadState.AcceptedQuitUnverified:SyncUploadState.MalformedResponse;}
        catch(OperationCanceledException){state=accepted?SyncUploadState.AcceptedQuitUnverified:SyncUploadState.Interrupted;}
        catch(IOException){state=accepted?SyncUploadState.AcceptedQuitUnverified:SyncUploadState.Interrupted;}
        finally{channel.Dispose();}
        return new SyncUploadReceipt(state,attempted,accepted,quit);
    }
}
}
