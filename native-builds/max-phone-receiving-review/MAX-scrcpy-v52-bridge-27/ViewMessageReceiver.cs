// Private C#5 message parser for TrustedViewBridge. No WebView hookup,
// device process, gesture issuance, or native startup is performed here.
using System;
using System.Globalization;
using System.Threading.Tasks;

namespace MAX.PrivatePhoneProof {
internal static class ViewMessageParser {
    internal const string Prefix="max-phone-view.v1";
    internal const long MaximumSequence=9007199254740991L;
    // 17 prefix + 1 colon + 16 sequence + 1 colon + 5 start +
    // 1 colon + 32 offer + 1 colon + 32 permit = 106 ASCII characters.
    internal const int MaximumLength=106;
    static bool Opaque(string token){
        if(token==null||token.Length!=32)return false;
        foreach(char c in token)if(!((c>='0'&&c<='9')||(c>='a'&&c<='f')))return false;
        return true;
    }
    static bool Sequence(string token,out long sequence){
        sequence=0;
        if(token==null||token.Length==0||token.Length>16||token[0]<'1'||token[0]>'9')return false;
        foreach(char c in token)if(c<'0'||c>'9')return false;
        return Int64.TryParse(token,NumberStyles.None,CultureInfo.InvariantCulture,out sequence)
            &&sequence>0&&sequence<=MaximumSequence;
    }
    internal static bool TryParse(string message,out ViewBridgeRequest request){
        request=null;
        // Bound before split or conversion. The exact ASCII grammar prevents
        // normalization, URL decoding, whitespace, Unicode/control characters,
        // coercion, and arbitrary host/context/permission fields.
        if(message==null||message.Length==0||message.Length>MaximumLength)return false;
        var parts=message.Split(':');
        if(parts.Length<4||parts.Length>5||!String.Equals(parts[0],Prefix,StringComparison.Ordinal))return false;
        long sequence;
        if(!Sequence(parts[1],out sequence))return false;
        switch(parts[2]){
            case "discover":
                if(parts.Length!=4||!Opaque(parts[3]))return false;
                request=new ViewBridgeRequest(sequence,ViewVerb.Discover,gestureCapability:parts[3]);return true;
            case "start":
                if(parts.Length!=5||!Opaque(parts[3])||!Opaque(parts[4]))return false;
                request=new ViewBridgeRequest(sequence,ViewVerb.StartView,offerId:parts[3],gestureCapability:parts[4]);return true;
            case "read":
            case "stop":
                if(parts.Length!=4||!Opaque(parts[3]))return false;
                request=new ViewBridgeRequest(sequence,parts[2]=="read"?ViewVerb.Read:ViewVerb.Stop,sessionId:parts[3]);return true;
            default:return false;
        }
    }
}

internal sealed class ViewMessageReceiver {
    readonly TrustedViewBridge bridge;
    internal ViewMessageReceiver(TrustedViewBridge injectedBridge){
        if(injectedBridge==null)throw new ArgumentNullException("injectedBridge");
        bridge=injectedBridge;
    }
    // Native context supplied independently by the reviewed host event
    // router. No trust, top-level, source, navigation, session, user gesture
    // flag, or authority can be asserted by message text. The opaque session
    // ID merely selects an already-authorized lease in TrustedViewBridge.
    // No response for malformed text, and no routing into the old command bus.
    internal Task<bool> ReceiveAsync(HostDocumentContext nativeContext,string message,Func<ViewBridgeReply,bool> nativeDeliver){
        ViewBridgeRequest request;
        if(!ViewMessageParser.TryParse(message,out request))return Task.FromResult(false);
        return bridge.DispatchAsync(nativeContext,request,nativeDeliver);
    }
}
}
