using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;

namespace MAX.PrivatePhoneProof {
internal static class AdbSyncUploadFramingTests {
    static readonly string Id=new string('a',32);
    static readonly CancellationToken None=CancellationToken.None;
    static void Check(bool ok,string detail){if(!ok)throw new Exception(detail);}
    static byte[] Hex(string s){s=s.Replace(" ","");var result=new byte[s.Length/2];for(int i=0;i<result.Length;i++)result[i]=Convert.ToByte(s.Substring(i*2,2),16);return result;}
    static string HexBytes(byte[] b){return BitConverter.ToString(b).Replace("-","").ToLowerInvariant();}
    sealed class Duplex:MemoryStream {
        readonly byte[] reply;readonly int fragment;int offset;
        internal bool Closed;internal int Writes;internal int FailWrite=-1;
        internal CancellationTokenSource CancelAfterWrite;
        internal Duplex(byte[] reply,int fragment=1){this.reply=reply;this.fragment=fragment;}
        public override int Read(byte[] buffer,int index,int count){
            int n=Math.Min(Math.Min(fragment,count),reply.Length-offset);
            if(n>0)Buffer.BlockCopy(reply,offset,buffer,index,n);offset+=n;return n;
        }
        public override void Write(byte[] data,int offset,int count){
            Writes++;if(Writes==FailWrite)throw new IOException("fixture interrupted");
            base.Write(data,offset,count);if(CancelAfterWrite!=null)CancelAfterWrite.Cancel();
        }
        protected override void Dispose(bool disposing){Closed=true;base.Dispose(disposing);}
    }
    static SyncUploadReceipt Fixture(Duplex d,byte[] data,uint mtime=0x12345678u,CancellationToken? token=null){
        return AdbSyncUploadFraming.UploadFixture(d,data,Id,mtime,token??None);
    }
    static void LiteralFixture(){
        byte[] tiny=Hex("010203");
        string path="/data/local/tmp/max-scrcpy-v52-"+Id+".jar,33152";
        Check(path.Length==73,"fixture path length");
        byte[] expected=Hex("53454e44 49000000").Concat(Encoding.ASCII.GetBytes(path))
          .Concat(Hex("44415441 03000000 010203 444f4e45 78563412 51554954 00000000")).ToArray();
        for(int fragment=1;fragment<=8;fragment++){
            var d=new Duplex(Hex("4f4b4159 00000000"),fragment);
            var r=Fixture(d,tiny);
            Check(r.State==SyncUploadState.Accepted&&r.UploadAccepted&&r.QuitWritten&&r.RemoteStageMayExist&&d.Closed,"ack+quit");
            Check(d.ToArray().SequenceEqual(expected),"literal SEND/DATA/DONE/QUIT bytes");
        }
    }
    static void DataBound(){
        byte[] data=Enumerable.Range(0,65537).Select(i=>(byte)(i&255)).ToArray();
        var d=new Duplex(Hex("4f4b4159 00000000"));Check(Fixture(d,data).UploadAccepted,"two DATA packets");
        byte[] wire=d.ToArray();int p=8+73;
        Check(HexBytes(wire.Skip(p).Take(8).ToArray())=="4441544100000100","max 64KiB little-endian DATA");
        Check(wire.Skip(p+8).Take(65536).SequenceEqual(data.Take(65536)),"first data bytes");
        p+=8+65536;Check(HexBytes(wire.Skip(p).ToArray())=="444154410100000000444f4e45785634125155495400000000","one-byte remainder and DONE/QUIT");
    }
    static void RejectionsAndCleanup(){
        foreach(string bad in new[]{null,"","../x",new string('A',32),new string('a',31),Id+"/z"}){
            var d=new Duplex(new byte[0]);
            var r=AdbSyncUploadFraming.UploadFixture(d,new byte[]{1},bad,0,None);
            Check(r.State==SyncUploadState.Rejected&&!r.RemoteStageMayExist&&d.Closed&&d.ToArray().Length==0,"invalid path rejected");
        }
        var rejected=new Duplex(new byte[0]);var wrong=new byte[AdbSyncUploadFraming.PinnedServerLength];
        var wrongPin=AdbSyncUploadFraming.UploadPinned(rejected,wrong,Id,0,None);
        Check(wrongPin.State==SyncUploadState.Rejected&&rejected.Closed&&rejected.ToArray().Length==0,"wrong hash rejected before SEND");
        foreach(string response in new[]{"","4f4b41","4f4b4159 01000000","444f4e45 00000000","4641494c 01000100","4641494c 03000000 0102"}){
            var malformed=new Duplex(Hex(response));var r=Fixture(malformed,new byte[]{1});
            Check(r.State==SyncUploadState.MalformedResponse&&!r.UploadAccepted&&!r.QuitWritten&&r.RemoteStageMayExist&&malformed.Closed,"malformed/truncated status");
        }
        for(int fragment=1;fragment<=8;fragment++){
            var fail=new Duplex(Hex("4641494c 03000000 616263"),fragment);var r=Fixture(fail,new byte[]{1});
            Check(r.State==SyncUploadState.RemoteFailure&&!r.UploadAccepted&&!r.QuitWritten&&r.RemoteStageMayExist&&fail.Closed,"fragmented FAIL, no deletion claim or QUIT");
        }
        var cancel=new CancellationTokenSource();cancel.Cancel();
        var beforeSend=new Duplex(new byte[0]);var cancelled=Fixture(beforeSend,new byte[]{1},token:cancel.Token);
        Check(cancelled.State==SyncUploadState.Interrupted&&!cancelled.RemoteStageMayExist&&beforeSend.ToArray().Length==0&&beforeSend.Closed,"cancel before SEND");
        cancel=new CancellationTokenSource();var afterSend=new Duplex(new byte[0]){CancelAfterWrite=cancel};var interrupted=Fixture(afterSend,new byte[]{1},token:cancel.Token);
        Check(interrupted.State==SyncUploadState.Interrupted&&interrupted.RemoteStageMayExist&&!interrupted.UploadAccepted&&afterSend.Closed,"partial SEND cleanup unverified");
        var lostQuit=new Duplex(Hex("4f4b4159 00000000")){FailWrite=6};var accepted=Fixture(lostQuit,new byte[]{1});
        Check(accepted.State==SyncUploadState.AcceptedQuitUnverified&&accepted.UploadAccepted&&!accepted.QuitWritten&&accepted.RemoteStageMayExist&&lostQuit.Closed,"OKAY not erased by QUIT failure");
    }
    public static int Main(){
        LiteralFixture();Console.WriteLine("PASS exact little-endian SEND/DATA/DONE/QUIT; fragmented OKAY");
        DataBound();Console.WriteLine("PASS 64 KiB DATA and one-byte remainder");
        RejectionsAndCleanup();Console.WriteLine("PASS pin/scope/status/cancellation and cleanup distinctions");
        return 0;
    }
}
}
