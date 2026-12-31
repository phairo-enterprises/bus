// Deterministic C# harness. Compile ONLY this file plus ScrcpyViewTransport.cs;
// never instantiate WindowsAdbOperations. No subprocess, socket or hardware.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace MAX.PrivatePhoneProof {
internal static class MockLifecycleTests {
    static readonly CancellationToken None=CancellationToken.None;
    static void Check(bool value,string message){if(!value)throw new Exception(message);}
    static async Task ExpectReject(Func<Task> run,string description){try{await run();}catch(InvalidOperationException){return;}throw new Exception("Expected rejection: "+description);}
    sealed class Authority:IViewAuthority{
        internal string Gesture;
        internal bool Accept=true;
        internal int Prompts;
        internal TaskCompletionSource<bool> Awaiting;
        public bool ConsumeGesture(string offer){if(offer!=Gesture)return false;Gesture=null;return true;}
        public async Task<bool> ConfirmViewAsync(string label,CancellationToken token){
            Prompts++;token.ThrowIfCancellationRequested();
            if(Awaiting==null)return Accept;
            using(token.Register(()=>Awaiting.TrySetCanceled()))return await Awaiting.Task;
        }
    }
    sealed class Child:IAdbProcess{
        internal bool Connected,Closed,Killed,Disposed;
        public bool Exited{get{return Closed||Killed;}}
        public Task<bool> WaitAsync(int timeout){return Task.FromResult(Exited);}
        public void KillOwned(){Killed=true;}
        public void Dispose(){Disposed=true;}
    }
    sealed class Video:IVideoConnection{
        readonly Child child;readonly byte[] bytes;int offset;
        internal Video(Child child,byte marker){this.child=child;bytes=new byte[]{0,0x68,0x32,0x36,0x34,marker};child.Connected=true;}
        public Task<int> ReadAsync(byte[] buffer,int start,int count,CancellationToken token){
            token.ThrowIfCancellationRequested();if(child.Closed)throw new InvalidOperationException();
            int n=Math.Min(count,bytes.Length-offset);Buffer.BlockCopy(bytes,offset,buffer,start,n);offset+=n;
            return Task.FromResult(n);
        }
        public void Dispose(){child.Closed=true;}
    }
    sealed class FakeOps:ITransportOperations{
        internal readonly List<string[]> Calls=new List<string[]>();
        internal readonly Dictionary<int,Tuple<string,string>> Forwards=new Dictionary<int,Tuple<string,string>>();
        internal readonly Dictionary<string,Child> Children=new Dictionary<string,Child>();
        internal readonly Dictionary<string,string> Staged=new Dictionary<string,string>();
        internal bool Loopback=true,BadPortAnswer,Changed;
        internal int NextPort=61000;
        public string BundledServerPath{get{return "C:\\Pinned\\scrcpy\\scrcpy-server";}}
        string Rows(){return "List of devices attached\nUSB_A device usb:1-2 model:Galaxy_A transport_id:"+(Changed?"4":"1")+"\nUSB_B device model:Galaxy_B transport_id:2\nHOST-ADB-TLS._tcp device model:Network transport_id:3\nnot_authorized unauthorized usb:1-3 transport_id:7\n";}
        public Task<string> RunAsync(string[] args,CancellationToken token){
            token.ThrowIfCancellationRequested();Calls.Add(args);
            if(args.SequenceEqual(new[]{"devices","-l"}))return Task.FromResult(Rows());
            Check(args[0]=="-s"&&(args[1]=="USB_A"||args[1]=="USB_B"),"invalid serial or command target");
            string serial=args[1],verb=args[2];
            if(verb=="get-devpath")return Task.FromResult(serial=="USB_B"?"usb:1-4\n":"usb:1-2\n");
            if(verb=="push"){
                Check(args.Length==5&&args[3]==BundledServerPath&&args[4].StartsWith("/data/local/tmp/max-scrcpy-v52-")&&args[4].EndsWith(".jar"),"invalid staged file");
                Staged.Add(args[4],serial);return Task.FromResult("");
            }
            if(verb=="forward"&&args[3]=="--no-rebind"){
                Check(args.Length==6&&args[4]=="tcp:0"&&args[5].StartsWith("localabstract:scrcpy_"),"invalid forward create");
                int port=NextPort++;Forwards.Add(port,Tuple.Create(serial,args[5]));
                return Task.FromResult(BadPortAnswer?"not-a-port":port.ToString()+"\n");
            }
            if(verb=="forward"&&args[3]=="--list"){
                return Task.FromResult(String.Join("\n",Forwards.Select(f=>f.Value.Item1+" tcp:"+f.Key+" "+f.Value.Item2)));
            }
            if(verb=="forward"&&args[3]=="--remove"){
                int port=Int32.Parse(args[4].Substring(4));Check(Forwards.ContainsKey(port)&&Forwards[port].Item1==serial,"attempt to remove foreign forward");
                Forwards.Remove(port);return Task.FromResult("");
            }
            if(verb=="shell"&&args[3]=="rm"){
                Check(args.Length==6&&args[4]=="-f"&&Staged.ContainsKey(args[5])&&Staged[args[5]]==serial,"attempt to remove foreign stage");
                Staged.Remove(args[5]);return Task.FromResult("");
            }
            throw new Exception("Unexpected mocked command: "+verb);
        }
        public Task<IAdbProcess> LaunchAsync(string[] args,CancellationToken token){
            token.ThrowIfCancellationRequested();Calls.Add(args);
            Check(args[0]=="-s"&&args[2]=="shell"&&args[3].StartsWith("CLASSPATH=")&&args[4]=="app_process"&&args[5]=="/"&&args[6]=="com.genymobile.scrcpy.Server"&&args[7]=="5.2","wrong pinned launch form");
            foreach(string flag in new[]{"video=true","video_codec=h264","audio=false","control=false","tunnel_forward=true","clipboard_autosync=false","power_on=false","send_device_meta=false","send_dummy_byte=true","send_frame_meta=true","send_stream_meta=true"})Check(args.Contains(flag),"missing flag "+flag);
            Check(Staged[args[3].Substring("CLASSPATH=".Length)]==args[1],"server stage does not belong to selected phone");
            string scid=args.Single(s=>s.StartsWith("scid=")).Substring(5);
            var child=new Child();Children.Add("localabstract:scrcpy_"+scid,child);
            return Task.FromResult<IAdbProcess>(child);
        }
        public bool IsLoopbackOnly(int port){return Loopback&&Forwards.ContainsKey(port);}
        public Task<IVideoConnection> ConnectLoopbackAsync(int port,CancellationToken token){
            token.ThrowIfCancellationRequested();Check(Forwards.ContainsKey(port),"connection to unknown forward");
            var row=Forwards[port];return Task.FromResult<IVideoConnection>(new Video(Children[row.Item2],row.Item1=="USB_A"?(byte)0xa:(byte)0xb));
        }
    }
    static async Task<ViewReceipt> Start(ViewTransport m,Authority auth,DeviceOffer offer){auth.Gesture=offer.Id;return await m.StartViewAsync(offer.Id,None);}
    static async Task IndependentViews(){
        var ops=new FakeOps();var auth=new Authority();var host=new ViewTransport(ops,auth);
        var offers=await host.DiscoverAsync(None);Check(offers.Length==2,"only two proved USB phones");
        Check(offers.All(o=>o.Id.Length==32&&o.Id!="USB_A"&&o.Id!="USB_B"),"serial leaked");
        await ExpectReject(()=>host.StartViewAsync(offers[0].Id,None),"missing gesture");
        var a=await Start(host,auth,offers[0]);var b=await Start(host,auth,offers[1]);
        Check(a.State=="view"&&b.State=="view"&&a.SessionId!=b.SessionId&&auth.Prompts==2,"independent view/consent");
        Check(ops.Forwards.Count==0&&ops.Children.Count==2&&ops.Staged.Count==2,"forwards removed after sockets connected");
        var childA=ops.Children["localabstract:scrcpy_"+ops.Calls.Single(call=>call[1]=="USB_A"&&call.Contains("app_process")).Single(arg=>arg.StartsWith("scid=")).Substring(5)];
        var childB=ops.Children["localabstract:scrcpy_"+ops.Calls.Single(call=>call[1]=="USB_B"&&call.Contains("app_process")).Single(arg=>arg.StartsWith("scid=")).Substring(5)];
        var dataA=await host.ReadAsync(a.SessionId,None);
        Check(dataA.Data.SequenceEqual(new byte[]{0x68,0x32,0x36,0x34,0xa}),"dummy byte consumed, payload A isolated");
        Check((await host.CloseAsync(a.SessionId)).State=="closed"&&childA.Closed&&childA.Disposed&&!childA.Killed,"A closed cleanly");
        Check(!childB.Closed&&!childB.Killed&&ops.Staged.Count==1,"B untouched");
        var dataB=await host.ReadAsync(b.SessionId,None);
        Check(dataB.Data.SequenceEqual(new byte[]{0x68,0x32,0x36,0x34,0xb}),"payload B remains available");
        Check((await host.CloseAsync(b.SessionId)).State=="closed"&&ops.Staged.Count==0,"B independently closed");
        Check(!ops.Calls.SelectMany(c=>c).Any(a0=>a0=="kill-server"||a0=="--remove-all"),"shared adb command");
        await host.CloseAllAsync();
    }
    static async Task RefusalAndChanged(){
        var ops=new FakeOps();var auth=new Authority{Accept=false};var host=new ViewTransport(ops,auth);
        var offer=(await host.DiscoverAsync(None))[0];int before=ops.Calls.Count;
        Check((await Start(host,auth,offer)).State=="cancelled","refusal");
        Check(ops.Calls.Count==before&&ops.Staged.Count==0&&ops.Children.Count==0,"no mutation after refusal");
        auth.Accept=true;offer=(await host.DiscoverAsync(None))[0];ops.Changed=true;
        Check((await Start(host,auth,offer)).State=="error"&&ops.Staged.Count==0,"changed USB transport rejected before push");
        await host.CloseAllAsync();
    }
    static async Task FailureCleanup(){
        foreach(bool badPort in new[]{false,true}){
            var ops=new FakeOps{Loopback=false,BadPortAnswer=badPort};var auth=new Authority();var host=new ViewTransport(ops,auth);
            ops.Forwards.Add(59999,Tuple.Create("USB_B","localabstract:foreign"));
            var offer=(await host.DiscoverAsync(None))[0];var receipt=await Start(host,auth,offer);
            Check(receipt.State=="error"&&ops.Children.Count==0,"non-loopback/invalid port rejected before server spawn");
            Check(ops.Forwards.Count==1&&ops.Forwards.ContainsKey(59999)&&ops.Staged.Count==0,"owned failed startup removed; foreign forward preserved");
            await host.CloseAllAsync();
        }
    }
    static async Task CancelDuringConsent(){
        var ops=new FakeOps();var auth=new Authority{Awaiting=new TaskCompletionSource<bool>()};var host=new ViewTransport(ops,auth);
        var offer=(await host.DiscoverAsync(None))[0];auth.Gesture=offer.Id;
        var pending=host.StartViewAsync(offer.Id,None);Check(auth.Prompts==1,"awaiting consent");
        await host.CloseAllAsync();Check((await pending).State=="cancelled"&&ops.Staged.Count==0&&ops.Children.Count==0,"close during consent no mutation");
    }
    static async Task TypedBridge(){
        var ops=new FakeOps();
        long clock=100;bool gesture=false;bool current=true;int prompts=0;
        var authority=new BridgedGestureAuthority((label,token)=>{prompts++;return Task.FromResult(true);});
        var host=new ViewTransport(ops,authority);
        object identity=new object();
        const string origin="https://backupstrats.com/";
        var doc=new HostDocumentContext(identity,1,origin,origin,true);
        var bridge=new TrustedViewBridge(doc,host,authority,c=>current,(c,v,id)=>{bool ok=gesture;gesture=false;return ok;},()=>clock);
        long n=0;var replies=new List<ViewBridgeReply>();
        Func<ViewBridgeReply,bool> sink=r=>{replies.Add(r);return true;};
        var wrong=new HostDocumentContext(identity,1,"https://evil.example/",origin,true);
        Check(!await bridge.DispatchAsync(wrong,new ViewBridgeRequest(++n,ViewVerb.Discover),sink),"foreign origin");
        var frame=new HostDocumentContext(identity,1,origin,origin,false);
        Check(!await bridge.DispatchAsync(frame,new ViewBridgeRequest(++n,ViewVerb.Discover),sink),"child frame");
        Check(bridge.IssueNativeGestureCapability(doc,ViewVerb.Discover)==null,"no native gesture");
        gesture=true;string listPermit=bridge.IssueNativeGestureCapability(doc,ViewVerb.Discover);
        Check(await bridge.DispatchAsync(doc,new ViewBridgeRequest(++n,ViewVerb.Discover,gestureCapability:listPermit),sink),"discover");
        Check(replies.Last().State=="devices"&&replies.Last().Offers.Length==2,"two opaque offers");
        Check(!await bridge.DispatchAsync(doc,new ViewBridgeRequest(n,ViewVerb.Discover,gestureCapability:listPermit),sink),"sequence replay");
        var offerA=replies.Last().Offers[0];var offerB=replies.Last().Offers[1];
        gesture=true;string permit=bridge.IssueNativeGestureCapability(doc,ViewVerb.StartView,offerA.Id);
        await bridge.DispatchAsync(doc,new ViewBridgeRequest(++n,ViewVerb.StartView,offerB.Id,gestureCapability:permit),sink);
        Check(replies.Last().State=="gesture-required"&&prompts==0,"wrong offer burns permit");
        gesture=true;permit=bridge.IssueNativeGestureCapability(doc,ViewVerb.StartView,offerA.Id);
        clock+=TimeSpan.FromSeconds(11).Ticks;
        await bridge.DispatchAsync(doc,new ViewBridgeRequest(++n,ViewVerb.StartView,offerA.Id,gestureCapability:permit),sink);
        Check(replies.Last().State=="gesture-required","expired permit");
        gesture=true;permit=bridge.IssueNativeGestureCapability(doc,ViewVerb.StartView,offerA.Id);
        await bridge.DispatchAsync(doc,new ViewBridgeRequest(++n,ViewVerb.StartView,offerA.Id,gestureCapability:permit),sink);
        Check(replies.Last().State=="view"&&prompts==1,"start A");string a=replies.Last().SessionId;
        gesture=true;permit=bridge.IssueNativeGestureCapability(doc,ViewVerb.StartView,offerB.Id);
        await bridge.DispatchAsync(doc,new ViewBridgeRequest(++n,ViewVerb.StartView,offerB.Id,gestureCapability:permit),sink);
        Check(replies.Last().State=="view"&&prompts==2,"start B");string b=replies.Last().SessionId;
        await bridge.DispatchAsync(doc,new ViewBridgeRequest(++n,ViewVerb.Read,sessionId:a),sink);
        Check(replies.Last().State=="chunk"&&Convert.FromBase64String(replies.Last().ChunkBase64).Last()==0xa,"A encoded chunk");
        await bridge.DispatchAsync(doc,new ViewBridgeRequest(++n,ViewVerb.Stop,sessionId:a),sink);
        Check(replies.Last().State=="closed","stop A");
        await bridge.DispatchAsync(doc,new ViewBridgeRequest(++n,ViewVerb.Read,sessionId:a),sink);
        Check(replies.Last().State=="unknown-session","stopped A inaccessible");
        await bridge.DispatchAsync(doc,new ViewBridgeRequest(++n,ViewVerb.Read,sessionId:b),sink);
        Check(replies.Last().State=="chunk"&&Convert.FromBase64String(replies.Last().ChunkBase64).Last()==0xb,"B unaffected");
        current=false;int count=replies.Count;
        Check(!await bridge.DispatchAsync(doc,new ViewBridgeRequest(++n,ViewVerb.Read,sessionId:b),sink)&&replies.Count==count,"stale document rejects bytes");
        await bridge.InvalidateAsync();
        Check(ops.Staged.Count==0&&ops.Children.Values.All(c=>c.Closed),"all owned views closed");
    }
    static string Wire(long sequence,string verb,params string[] fields){
        return "max-phone-view.v1:"+sequence.ToString(System.Globalization.CultureInfo.InvariantCulture)+":"+verb+":"+String.Join(":",fields);
    }
    static void MessageParser(){
        string id=new string('a',32),permit=new string('b',32);
        ViewBridgeRequest request;
        string longest=Wire(9007199254740991L,"start",id,permit);
        Check(longest.Length==ViewMessageParser.MaximumLength,"exact maximum arity bound");
        Check(ViewMessageParser.TryParse(longest,out request)&&request.Sequence==9007199254740991L&&request.Verb==ViewVerb.StartView&&request.OfferId==id&&request.GestureCapability==permit&&request.SessionId==null,"largest valid request");
        Check(ViewMessageParser.TryParse(Wire(1,"discover",permit),out request)&&request.Verb==ViewVerb.Discover&&request.OfferId==null&&request.SessionId==null,"discover fields");
        Check(ViewMessageParser.TryParse(Wire(2,"read",id),out request)&&request.Verb==ViewVerb.Read&&request.SessionId==id&&request.GestureCapability==null,"read fields");
        Check(ViewMessageParser.TryParse(Wire(3,"stop",id),out request)&&request.Verb==ViewVerb.Stop&&request.SessionId==id,"stop fields");
        var rejected=new[]{null,"",new string('x',107),"max-phone.v1:1:read:"+id,"max-phone-view.v1:0:read:"+id,
            "max-phone-view.v1:01:read:"+id,"max-phone-view.v1:+1:read:"+id,"max-phone-view.v1:-1:read:"+id,
            "max-phone-view.v1:1.0:read:"+id,"max-phone-view.v1:1e1:read:"+id,"max-phone-view.v1:9007199254740992:read:"+id,
            "max-phone-view.v1:999999999999999999999999:read:"+id,"max-phone-view.v1:１:read:"+id,
            "max-phone-view.v1:1:read:"+id.ToUpperInvariant(),"max-phone-view.v1:1:read:"+id.Substring(1),
            "max-phone-view.v1:1:read:"+id+" ","max-phone-view.v1:1:read:"+id+"\n","max-phone-view.v1:1:read:"+id+"\0",
            "max-phone-view.v1:1:Read:"+id,"max-phone-view.v1:1:control:"+id,"max-phone-view.v1:1:clipboard:"+id,
            "max-phone-view.v1:1:discover:true","max-phone-view.v1:1:discover:"+permit+":true",
            "max-phone-view.v1:1:start:"+id,"max-phone-view.v1:1:start:"+id+":"+permit+":trusted",
            "max-phone-view.v1:1:read:"+id+":true","max-phone-view.v1:1:stop:"+id+":1",
            "max-phone-view.v1:1:read:","max-phone-view.v1:1:read:%61"+id.Substring(1)};
        foreach(string bad in rejected)Check(!ViewMessageParser.TryParse(bad,out request)&&request==null,"reject noncanonical grammar");
    }
    static async Task MessageBridge(){
        var ops=new FakeOps();
        bool gesture=false,current=true;int prompts=0;
        var authority=new BridgedGestureAuthority((label,token)=>{prompts++;return Task.FromResult(true);});
        var host=new ViewTransport(ops,authority);
        object identity=new object();
        const string origin="https://backupstrats.com/";
        var doc=new HostDocumentContext(identity,7,origin,origin,true);
        var bridge=new TrustedViewBridge(doc,host,authority,c=>current,(c,v,id)=>{bool ok=gesture;gesture=false;return ok;},()=>100);
        var receiver=new ViewMessageReceiver(bridge);var replies=new List<ViewBridgeReply>();
        Func<ViewBridgeReply,bool> sink=r=>{replies.Add(r);return true;};
        var foreign=new HostDocumentContext(identity,7,"https://evil.example/",origin,true);
        var child=new HostDocumentContext(identity,7,origin,origin,false);
        var stale=new HostDocumentContext(new object(),6,origin,origin,true);
        string forged=new string('a',32);long seq=0;
        Check(!await receiver.ReceiveAsync(foreign,Wire(++seq,"discover",forged),sink),"foreign native origin");
        Check(!await receiver.ReceiveAsync(child,Wire(++seq,"discover",forged),sink),"child native frame");
        Check(!await receiver.ReceiveAsync(stale,Wire(++seq,"discover",forged),sink),"stale native navigation");
        Check(!await receiver.ReceiveAsync(doc,Wire(++seq,"discover",forged,"trusted"),sink),"forged text trust field");
        Check(ops.Calls.Count==0&&replies.Count==0,"no discovery or reply from rejected routes");
        Check(await receiver.ReceiveAsync(doc,Wire(++seq,"discover",forged),sink)&&replies.Last().State=="gesture-required","forged capability is not authority");
        Check(ops.Calls.Count==0,"no discovery without native capability");
        gesture=true;string permit=bridge.IssueNativeGestureCapability(doc,ViewVerb.Discover);
        long listed=++seq;Check(await receiver.ReceiveAsync(doc,Wire(listed,"discover",permit),sink)&&replies.Last().State=="devices","valid message discovery");
        int count=replies.Count;
        Check(!await receiver.ReceiveAsync(doc,Wire(listed,"discover",permit),sink)&&replies.Count==count,"replayed sequence");
        DeviceOffer offer=replies.Last().Offers[0];
        gesture=true;permit=bridge.IssueNativeGestureCapability(doc,ViewVerb.StartView,offer.Id);
        Check(await receiver.ReceiveAsync(doc,Wire(++seq,"start",offer.Id,permit),sink)&&replies.Last().State=="view"&&prompts==1,"valid native consent from text route");
        string session=replies.Last().SessionId;
        Check(await receiver.ReceiveAsync(doc,Wire(++seq,"read",session),sink)&&replies.Last().State=="chunk","bounded encoded bytes");
        Check(await receiver.ReceiveAsync(doc,Wire(++seq,"stop",session),sink)&&replies.Last().State=="closed","exact stop");
        Check(await receiver.ReceiveAsync(doc,Wire(++seq,"read",session),sink)&&replies.Last().State=="unknown-session","stopped lease");
        current=false;count=replies.Count;
        Check(!await receiver.ReceiveAsync(doc,Wire(++seq,"read",session),sink)&&replies.Count==count,"stale document suppresses reply");
        await bridge.InvalidateAsync();
        Check(ops.Staged.Count==0&&ops.Children.Values.All(c=>c.Closed),"owned views closed");
    }
    static async Task Run(){
        MessageParser();Console.WriteLine("PASS bounded canonical message grammar");
        await MessageBridge();Console.WriteLine("PASS message-to-typed bridge trust/replay/gesture/session lifecycle");
        await TypedBridge();Console.WriteLine("PASS typed bridge scope, permits, replay, independent views and navigation");
        await IndependentViews();Console.WriteLine("PASS independent consent, sockets, payload, exact close");
        await RefusalAndChanged();Console.WriteLine("PASS refusal and changed USB transport");
        await FailureCleanup();Console.WriteLine("PASS failed-forward cleanup preserves foreign forward");
        await CancelDuringConsent();Console.WriteLine("PASS cancellation during consent");
    }
    public static int Main(){Run().GetAwaiter().GetResult();return 0;}
}
}
