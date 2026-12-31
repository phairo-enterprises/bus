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
    }
    public static int Main(){Run().GetAwaiter().GetResult();return 0;}
}
}
