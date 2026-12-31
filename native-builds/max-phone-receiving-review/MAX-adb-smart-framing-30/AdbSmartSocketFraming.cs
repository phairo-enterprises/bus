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
    // The caller must have independently scoped this opaque native transport
    // to one consented USB device. Selection pins this exact connected stream;
    // no implicit serial selection, daemon startup, restart or retry occurs.
    internal static Task SelectTransportAsync(Stream stream,ulong verifiedNativeTransportId,CancellationToken token){
        if(verifiedNativeTransportId==0)throw new ArgumentOutOfRangeException("verifiedNativeTransportId");
        return Request(stream,"host:transport-id:"+verifiedNativeTransportId.ToString(CultureInfo.InvariantCulture),token);
    }
}
}
