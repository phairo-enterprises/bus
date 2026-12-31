using System;
using System.IO;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace MAX.PrivatePhoneProof {
internal static class AdbSmartSocketFramingTests {
    static readonly CancellationToken None=CancellationToken.None;
    static void Check(bool v,string note){if(!v)throw new Exception(note);}
    sealed class FragmentedDuplex : Stream {
        readonly byte[] input; int cursor; readonly MemoryStream output=new MemoryStream();
        internal FragmentedDuplex(string text):this(Encoding.ASCII.GetBytes(text)){}
        internal FragmentedDuplex(byte[] bytes){input=bytes;}
        internal string Written {get{return Encoding.ASCII.GetString(output.ToArray());}}
        internal int Unread{get{return input.Length-cursor;}}
        public override bool CanRead{get{return true;}} public override bool CanWrite{get{return true;}} public override bool CanSeek{get{return false;}}
        public override long Length{get{throw new NotSupportedException();}} public override long Position{get{throw new NotSupportedException();}set{throw new NotSupportedException();}}
        public override int Read(byte[] b,int offset,int count){if(count==0||cursor==input.Length)return 0;b[offset]=input[cursor++];return 1;}
        public override Task<int> ReadAsync(byte[] b,int o,int c,CancellationToken token){token.ThrowIfCancellationRequested();return Task.FromResult(Read(b,o,c));}
        public override void Write(byte[] b,int o,int c){output.Write(b,o,c);}
        public override Task WriteAsync(byte[] b,int o,int c,CancellationToken token){token.ThrowIfCancellationRequested();Write(b,o,c);return Task.FromResult(0);}
        public override void Flush(){} public override long Seek(long p,SeekOrigin o){throw new NotSupportedException();} public override void SetLength(long n){throw new NotSupportedException();}
    }
    static async Task Reject<T>(Func<Task> test) where T:Exception {try{await test();}catch(T){return;}throw new Exception("Expected "+typeof(T).Name);}
    static async Task Run(){
        var v=new FragmentedDuplex("OKAY00040029");await AdbSmartSocketFraming.VerifyVersionAsync(v,None);Check(v.Written=="000chost:version"&&v.Unread==0,"version wire");
        await Reject<InvalidOperationException>(()=>AdbSmartSocketFraming.VerifyVersionAsync(new FragmentedDuplex("OKAY00040028"),None));
        await Reject<InvalidDataException>(()=>AdbSmartSocketFraming.VerifyVersionAsync(new FragmentedDuplex("OKAY000500029"),None));
        await Reject<InvalidDataException>(()=>AdbSmartSocketFraming.VerifyVersionAsync(new FragmentedDuplex("OKAY00z4abcd"),None));
        await Reject<InvalidDataException>(()=>AdbSmartSocketFraming.VerifyVersionAsync(new FragmentedDuplex("NOPE00040029"),None));
        await Reject<EndOfStreamException>(()=>AdbSmartSocketFraming.VerifyVersionAsync(new FragmentedDuplex("OKAY0004002"),None));
        var failure=new FragmentedDuplex("FAIL0007private");await Reject<InvalidOperationException>(()=>AdbSmartSocketFraming.VerifyVersionAsync(failure,None));Check(failure.Unread==0,"decline drains bounded payload");
        var list=new FragmentedDuplex("OKAY0003row");Check(await AdbSmartSocketFraming.ReadNativeDeviceListAsync(list,None)=="row"&&list.Written=="000ehost:devices-l","device list wire");
        var invalid=new FragmentedDuplex(new byte[]{79,75,65,89,48,48,48,49,255});await Reject<InvalidDataException>(()=>AdbSmartSocketFraming.ReadNativeDeviceListAsync(invalid,None));
        var select=new FragmentedDuplex("OKAYtail");await AdbSmartSocketFraming.SelectTransportAsync(select,42,None);Check(select.Written=="0014host:transport-id:42"&&select.Unread==4,"only exact transport status consumed");
        await Reject<ArgumentOutOfRangeException>(()=>AdbSmartSocketFraming.SelectTransportAsync(new FragmentedDuplex("OKAY"),0,None));
        var cancel=new CancellationTokenSource();cancel.Cancel();var noWrite=new FragmentedDuplex("OKAY");await Reject<OperationCanceledException>(()=>AdbSmartSocketFraming.VerifyVersionAsync(noWrite,cancel.Token));Check(noWrite.Written=="","cancelled before request");
        Console.WriteLine("PASS ADB stream-only fixed service framing, version, fragmented replies, transport-id, bounded failure, malformed length, encoding and cancellation.");
        var a=new FragmentedDuplex("OKAYOKAY\0h264A");var b=new FragmentedDuplex("OKAYOKAY\0h264B");
        await Task.WhenAll(AdbSmartSocketFraming.OpenScrcpyVideoAsync(a,42,"01234567",None),AdbSmartSocketFraming.OpenScrcpyVideoAsync(b,43,"76543210",None));
        Check(a.Written=="0014host:transport-id:42001dlocalabstract:scrcpy_01234567"&&b.Written=="0014host:transport-id:43001dlocalabstract:scrcpy_76543210","two selected stream wire frames");
        Check(a.Unread==5&&b.Unread==5,"dummy consumed but metadata preserved");
        byte[] headerA=new byte[5],headerB=new byte[5];for(int i=0;i<5;i++){a.Read(headerA,i,1);b.Read(headerB,i,1);}
        Check(Encoding.ASCII.GetString(headerA)=="h264A"&&Encoding.ASCII.GetString(headerB)=="h264B","independent streams");
        foreach(string id in new[]{null,"","1234567","81234567","ABCDEF00","01234;67","012345678","../abcde"}){
            var invalidId=new FragmentedDuplex("OKAY");
            await Reject<ArgumentException>(()=>AdbSmartSocketFraming.OpenScrcpyVideoAsync(invalidId,42,id,None));
            Check(invalidId.Written=="","bad scid wrote no frame");
        }
        var selectFail=new FragmentedDuplex("FAIL0004gone");await Reject<InvalidOperationException>(()=>AdbSmartSocketFraming.OpenScrcpyVideoAsync(selectFail,42,"01234567",None));Check(selectFail.Written=="0014host:transport-id:42","selection failure did not request service");
        var serviceFail=new FragmentedDuplex("OKAYFAIL0004gone");await Reject<InvalidOperationException>(()=>AdbSmartSocketFraming.OpenScrcpyVideoAsync(serviceFail,42,"01234567",None));Check(serviceFail.Unread==0,"service failure returns no stream");
        await Reject<InvalidDataException>(()=>AdbSmartSocketFraming.OpenScrcpyVideoAsync(new FragmentedDuplex("OKAYOKAYx"),42,"01234567",None));
        await Reject<EndOfStreamException>(()=>AdbSmartSocketFraming.OpenScrcpyVideoAsync(new FragmentedDuplex("OKAYOKAY"),42,"01234567",None));
        Console.WriteLine("PASS direct localabstract video framing on two independently selected mock transports, dummy byte and untouched metadata; no host forward/removal operations.");
        string session=new string('a',32),scid="01234567";
        var shell=new FragmentedDuplex("OKAYOKAY");await AdbSmartSocketFraming.OpenScrcpyShellAsync(shell,42,session,scid,None);
        string fixedService="shell,v2,raw:CLASSPATH=/data/local/tmp/max-scrcpy-v52-"+session+".jar app_process / com.genymobile.scrcpy.Server 5.2 scid="+scid+" video=true video_codec=h264 audio=false control=false tunnel_forward=true clipboard_autosync=false power_on=false send_device_meta=false send_dummy_byte=true send_frame_meta=true send_stream_meta=true cleanup=true log_level=warn";
        Check(shell.Written=="0014host:transport-id:42"+fixedService.Length.ToString("x4")+fixedService+"\u0004\0\0\0\0","fixed shell service and stdin close");
        var badSession=new FragmentedDuplex("OKAY");await Reject<ArgumentException>(()=>AdbSmartSocketFraming.OpenScrcpyShellAsync(badSession,42,"bad;command",scid,None));Check(badSession.Written=="","bad session did not write");
        var outputs=new FragmentedDuplex(new byte[]{1,2,0,0,0,88,89,2,1,0,0,0,90,3,1,0,0,0,7});
        Check(await AdbSmartSocketFraming.ReadScrcpyShellExitAsync(outputs,None)==7&&outputs.Unread==0,"real exit status only; logs skipped");
        await Reject<InvalidDataException>(()=>AdbSmartSocketFraming.ReadScrcpyShellExitAsync(new FragmentedDuplex(new byte[]{3,2,0,0,0,0,0}),None));
        await Reject<InvalidDataException>(()=>AdbSmartSocketFraming.ReadScrcpyShellExitAsync(new FragmentedDuplex(new byte[]{1,1,0,16,0}),None));
        await Reject<InvalidDataException>(()=>AdbSmartSocketFraming.ReadScrcpyShellExitAsync(new FragmentedDuplex(new byte[]{5,0,0,0,0}),None));
        await Reject<EndOfStreamException>(()=>AdbSmartSocketFraming.ReadScrcpyShellExitAsync(new FragmentedDuplex(new byte[]{1,1,0,0,0,32}),None));
        Console.WriteLine("PASS exact scrcpy shell-v2 launch grammar, stdin closure, bounded stderr/stdout drain, real exit packet, and fail-closed malformed/truncated streams.");
    }
    public static int Main(){Run().GetAwaiter().GetResult();return 0;}
}
}
