// Private stream-only framing. No sockets, device launch, subprocess, trust
// grant, forward, shell or daemon-control command. A host must independently
// verify the existing local daemon and consented USB transport before wiring.
using System;
using System.Globalization;
using System.IO;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace MAX.PrivatePhoneProof {
internal static class AdbSmartSocketFraming {
    const int FrameLimit=65535;
    const int ExpectedServerVersion=41; // upstream adb.h; bundled CLI preflight 0029
    static readonly UTF8Encoding StrictUtf8=new UTF8Encoding(false,true);
    static async Task<byte[]> ReadExactly(Stream stream,int count,CancellationToken token){
        var data=new byte[count];int offset=0;
        while(offset<count){
            token.ThrowIfCancellationRequested();
            int n=await stream.ReadAsync(data,offset,count-offset,token);
            token.ThrowIfCancellationRequested();
            if(n<=0||n>count-offset)throw new EndOfStreamException("ADB framing truncated.");
            offset+=n;
        }
        return data;
    }
    static int Hex4(byte[] value){
        if(value.Length!=4)throw new InvalidDataException("Invalid ADB length.");
        int n=0;
        foreach(byte b in value){
            int digit=b>='0'&&b<='9'?b-'0':b>='a'&&b<='f'?b-'a'+10:b>='A'&&b<='F'?b-'A'+10:-1;
            if(digit<0)throw new InvalidDataException("Invalid ADB hexadecimal field.");
            n=(n<<4)|digit;
        }
        return n;
    }
    static async Task<byte[]> ReadPayload(Stream stream,int limit,CancellationToken token){
        int count=Hex4(await ReadExactly(stream,4,token));
        if(count>limit)throw new InvalidDataException("ADB response exceeds its bound.");
        return await ReadExactly(stream,count,token);
    }
    static async Task Request(Stream stream,string service,CancellationToken token){
        // All service strings originate in the three fixed internal methods.
        // No public raw command-string entry point exists.
        token.ThrowIfCancellationRequested();
        byte[] request=Encoding.ASCII.GetBytes(service.Length.ToString("x4",CultureInfo.InvariantCulture)+service);
        await stream.WriteAsync(request,0,request.Length,token);
        token.ThrowIfCancellationRequested();
        string status=Encoding.ASCII.GetString(await ReadExactly(stream,4,token));
        if(status=="OKAY")return;
        if(status=="FAIL"){
            // Drain bounded bytes without returning device/server metadata or
            // embedding an untrusted failure string in receipts/logs.
            await ReadPayload(stream,FrameLimit,token);
            throw new InvalidOperationException("ADB service rejected.");
        }
        throw new InvalidDataException("Unknown ADB status.");
    }
    internal static async Task VerifyVersionAsync(Stream stream,CancellationToken token){
        await Request(stream,"host:version",token);
        var version=await ReadPayload(stream,4,token);
        if(Hex4(version)!=ExpectedServerVersion)throw new InvalidOperationException("Existing ADB server version differs; do not start or restart it.");
    }
    // The native receiver alone may parse these bytes and apply USB consent.
    // No serial, model or transport ID belongs in a WebView message.
    internal static async Task<string> ReadNativeDeviceListAsync(Stream stream,CancellationToken token){
        await Request(stream,"host:devices-l",token);
        var payload=await ReadPayload(stream,FrameLimit,token);
        try{return StrictUtf8.GetString(payload);}
        catch(DecoderFallbackException){throw new InvalidDataException("Invalid ADB device-list encoding.");}
    }
    // Actual AOSP typed tracker: persistent connection, explicit protobuf
    // USB versus socket. No CLI invocation, daemon startup or fallback.
    internal static Task OpenNativeTrackerAsync(Stream stream,CancellationToken token){
        return Request(stream,"host:track-devices-proto-binary",token);
    }
    internal static async Task<TypedUsbDevice[]> ReadNativeTrackerFrameAsync(Stream stream,CancellationToken token){
        var payload=await ReadPayload(stream,FrameLimit,token);
        try{return TypedUsbTrackerCodec.Parse(payload);}
        finally{Array.Clear(payload,0,payload.Length);}
    }
    // The caller must have independently scoped this opaque native transport
    // to one consented USB device. Selection pins this exact connected stream;
    // no implicit serial selection, daemon startup, restart or retry occurs.
    internal static Task SelectTransportAsync(Stream stream,ulong verifiedNativeTransportId,CancellationToken token){
        if(verifiedNativeTransportId==0)throw new ArgumentOutOfRangeException("verifiedNativeTransportId");
        return Request(stream,"host:transport-id:"+verifiedNativeTransportId.ToString(CultureInfo.InvariantCulture),token);
    }
    // Forward-free receiving proof. AOSP supports a device localabstract
    // service after transport selection. scrcpy v5.2 tunnel_forward=true
    // listens on this exact Android abstract socket and first writes 0.
    // The caller MUST have verified the current native daemon generation,
    // USB ownership and the exact launched server before supplying the stream.
    // No host TCP forward, list/remove race, daemon restart, or arbitrary
    // device path is needed. The stream remains positioned at video metadata.
    static bool LowerHex(string value,int length){
        if(value==null||value.Length!=length)return false;
        foreach(char c in value)if(!((c>='0'&&c<='9')||(c>='a'&&c<='f')))return false;
        return true;
    }
    static void CheckScid(string nativeScid){
        if(!LowerHex(nativeScid,8)||nativeScid[0]>'7')throw new ArgumentException("Invalid native scrcpy session identifier.","nativeScid");
    }
    internal static async Task OpenScrcpyVideoAsync(Stream stream,ulong verifiedNativeTransportId,string nativeScid,CancellationToken token){
        CheckScid(nativeScid);
        await SelectTransportAsync(stream,verifiedNativeTransportId,token);
        await Request(stream,"localabstract:scrcpy_"+nativeScid,token);
        if((await ReadExactly(stream,1,token))[0]!=0)throw new InvalidDataException("Missing scrcpy video dummy byte.");
    }
    // Separate selected stream for the exact scrcpy server process. No
    // arbitrary shell arguments/path/command or host subprocess API. Caller
    // must prove a consented current USB transport and exact pinned JAR upload.
    // Mock stream proof only: native host/service wiring remains disabled.
    internal static async Task OpenScrcpyShellAsync(Stream stream,ulong verifiedNativeTransportId,string nativeSessionId,string nativeScid,CancellationToken token){
        if(!LowerHex(nativeSessionId,32))throw new ArgumentException("Invalid native session.","nativeSessionId");
        CheckScid(nativeScid);
        string service="shell,v2,raw:CLASSPATH=/data/local/tmp/max-scrcpy-v52-"+nativeSessionId+".jar app_process / com.genymobile.scrcpy.Server 5.2 scid="+nativeScid+
            " video=true video_codec=h264 audio=false control=false tunnel_forward=true clipboard_autosync=false power_on=false send_device_meta=false send_dummy_byte=true send_frame_meta=true send_stream_meta=true cleanup=true log_level=warn";
        await SelectTransportAsync(stream,verifiedNativeTransportId,token);
        await Request(stream,service,token);
        // ShellProtocol kIdCloseStdin=4, little-endian zero length.
        var close=new byte[]{4,0,0,0,0};
        await stream.WriteAsync(close,0,close.Length,token);token.ThrowIfCancellationRequested();
    }
    // Consume bounded shell-v2 stdout/stderr in fixed buffers without retaining
    // raw device log data. Only a real one-byte Exit packet proves exit status;
    // disconnection, unknown frame, oversize, or cancellation is not success.
    internal static async Task<byte> ReadScrcpyShellExitAsync(Stream stream,CancellationToken token){
        const int MaximumPacket=1024*1024;const long MaximumLogBytes=64L*1024*1024;
        long total=0;int packets=0;
        for(;;){
            if(++packets>65536)throw new InvalidDataException("Shell packet count exceeded its bound.");
            var header=await ReadExactly(stream,5,token);
            uint length=(uint)header[1]|((uint)header[2]<<8)|((uint)header[3]<<16)|((uint)header[4]<<24);
            if(header[0]==3){
                if(length!=1)throw new InvalidDataException("Invalid shell exit frame.");
                return (await ReadExactly(stream,1,token))[0];
            }
            if(header[0]!=1&&header[0]!=2)throw new InvalidDataException("Unknown shell frame.");
            if(length>MaximumPacket||total+length>MaximumLogBytes)throw new InvalidDataException("Shell output exceeded its bound.");
            total+=length;
            // Ignore rather than expose stdout/stderr. No device logs retained.
            int remain=(int)length;
            while(remain>0){int chunk=Math.Min(remain,4096);await ReadExactly(stream,chunk,token);remain-=chunk;}
        }
    }
}
}
