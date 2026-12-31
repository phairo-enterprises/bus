using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

// Only the bundled, pinned executable is allowed. No command shell and no
// host-supplied arguments, paths, IP addresses or arbitrary ADB commands.
internal sealed class PhoneMirror : IDisposable {
    readonly Form owner;
    readonly WebView2 web;
    readonly string directory = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "scrcpy");
    readonly JavaScriptSerializer json = new JavaScriptSerializer();
    sealed class Device { internal string Serial, Label; internal Device(string serial,string label){Serial=serial;Label=label;} }
    readonly Dictionary<string,Device> devices = new Dictionary<string,Device>();
    int generation;
    string parkedRequest;
    TaskCompletionSource<bool> park;
    readonly Panel surface = new Panel { Dock = DockStyle.Fill, BackColor = Color.Black, Visible = false };
    readonly Panel screen = new Panel { Dock = DockStyle.Fill, BackColor = Color.Black };
    readonly Button back = new Button { Text = "Back to MAX", Dock = DockStyle.Bottom, Height = 40, BackColor = Color.Black, ForeColor = Color.White, FlatStyle = FlatStyle.Flat };
    Process mirror;
    IntPtr child;
    bool busy, suspended, disposed, embedded;
    FormBorderStyle previousBorder;
    FormWindowState previousState;
    readonly Timer watcher = new Timer { Interval = 250 };

    [DllImport("user32.dll")] static extern IntPtr SetParent(IntPtr window, IntPtr parent);
    [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr window);
    [DllImport("user32.dll", EntryPoint="GetWindowLongPtrW")] static extern IntPtr GetStyle(IntPtr window, int index);
    [DllImport("user32.dll", EntryPoint="SetWindowLongPtrW")] static extern IntPtr SetStyle(IntPtr window, int index, IntPtr style);
    [DllImport("user32.dll")] static extern bool MoveWindow(IntPtr window, int x, int y, int w, int h, bool repaint);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);

    internal PhoneMirror(Form owner, WebView2 web) {
        this.owner=owner; this.web=web;
        surface.Controls.Add(screen); surface.Controls.Add(back); owner.Controls.Add(surface);
        back.Click += (s,e) => Invalidate();
        screen.Resize += (s,e) => Fit();
        watcher.Tick += (s,e) => { if(mirror == null || mirror.HasExited) Invalidate(); };
    }

    internal bool Available { get { return File.Exists(Path.Combine(directory,"adb.exe")) && File.Exists(Path.Combine(directory,"scrcpy.exe")); } }
    void Reply(string requestId,object response) {
        if (!disposed && web.CoreWebView2 != null)
            web.CoreWebView2.PostWebMessageAsJson(json.Serialize(new { type="max-phone.v1",requestId=requestId,result=response }));
    }
    static ProcessStartInfo StartInfo(string file, string args, string cwd) {
        return new ProcessStartInfo(file,args) { WorkingDirectory=cwd, UseShellExecute=false, CreateNoWindow=true };
    }
    async Task<string> ListAdb() {
        return await Task.Run(() => {
            var start=StartInfo(Path.Combine(directory,"adb.exe"),"devices -l",directory);
            start.RedirectStandardOutput=true; start.RedirectStandardError=true;
            using(var p=Process.Start(start)) {
                var output=p.StandardOutput.ReadToEndAsync();
                var errors=p.StandardError.ReadToEndAsync();
                if(!p.WaitForExit(5000)){p.Kill();throw new InvalidOperationException("Phone detection timed out.");}
                if(p.ExitCode!=0)throw new InvalidOperationException("ADB phone detection failed.");
                return output.GetAwaiter().GetResult();
            }
        });
    }
    internal async Task Receive(string command) {
        if(disposed)return;
        var wire=Regex.Match(command,@"^max-phone\.v1:([a-f0-9]{32}):(devices|stop|parked|view|embed|external)(?::([a-f0-9]{32}))?$");
        if(!wire.Success)return;
        string requestId=wire.Groups[1].Value, verb=wire.Groups[2].Value,tokenValue=wire.Groups[3].Value;
        if(verb=="parked"){if(tokenValue.Length==0&&parkedRequest==requestId&&park!=null)park.TrySetResult(true);return;}
        if(verb=="stop"){if(tokenValue.Length==0){Invalidate();Reply(requestId,new {state="stopped"});}return;}
        bool list=verb=="devices";
        if((list&&tokenValue.Length!=0)||(!list&&tokenValue.Length!=32))return;
        if(busy){Reply(requestId,new {state="busy"});return;}
        int current=++generation;
        busy=true;
        try {
            if(!Available)throw new InvalidOperationException("Screen copy is not bundled in this Windows build.");
            if(list) {
                devices.Clear();
                var rows=new List<object>();
                bool unauthorized=false;
                var observed=await ListAdb();
                if(disposed||generation!=current)return;
                foreach(var line in observed.Split(new[]{'\r','\n'},StringSplitOptions.RemoveEmptyEntries)) {
                    var m=Regex.Match(line,@"^([a-zA-Z0-9._:-]{1,128})\s+(device|unauthorized|offline)(?:\s|$)");
                    if(!m.Success)continue;
                    if(m.Groups[2].Value!="device"){unauthorized=true;continue;}
                    string token=Guid.NewGuid().ToString("N"), serial=m.Groups[1].Value;
                    var model=Regex.Match(line,@"\bmodel:([a-zA-Z0-9_.-]{1,80})");
                    string label=model.Success?model.Groups[1].Value.Replace('_',' '):"Android phone "+(rows.Count+1);
                    devices[token]=new Device(serial,label);
                    rows.Add(new { id=token,label=label });
                }
                Reply(requestId,new {state=rows.Count>0?"ready":unauthorized?"authorization-required":"no-device", devices=rows });
                return;
            }
            if(mirror!=null && !mirror.HasExited)throw new InvalidOperationException("A phone display is already open.");
            Device selected;
            if(!devices.TryGetValue(tokenValue,out selected))throw new InvalidOperationException("Refresh available phones.");
            devices.Clear();
            bool useSurface=verb!="external", interactive=verb!="view";
            string permission=interactive?"View and control ":"View only ";
            if(MessageBox.Show(owner,permission+selected.Label+"? Audio and automatic clipboard sync are disabled.","MAX phone control",MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes) {
                Reply(requestId,new {state="cancelled"});return;
            }
            if(disposed||generation!=current)return;
            var fresh=await ListAdb();
            if(disposed||generation!=current)return;
            if(!Regex.IsMatch(fresh,@"(?m)^"+Regex.Escape(selected.Serial)+@"\s+device(?:\s|$)"))throw new InvalidOperationException("The selected phone is no longer authorized or connected.");
            var psi=StartInfo(Path.Combine(directory,"scrcpy.exe"),"--serial "+selected.Serial+" --no-audio --no-clipboard-autosync --window-title=MAX-Phone"+(interactive?"":" --no-control")+(useSurface?" --window-borderless":" --fullscreen"),directory);
            psi.EnvironmentVariables["ADB"]=Path.Combine(directory,"adb.exe");
            psi.EnvironmentVariables["SCRCPY_SERVER_PATH"]=Path.Combine(directory,"scrcpy-server");
            mirror=Process.Start(psi);
            if(mirror==null)throw new InvalidOperationException("Screen copy could not start.");
            for(int attempt=0;attempt<60;attempt++){
                await Task.Delay(100);
                if(disposed || generation!=current || mirror==null || mirror.HasExited)break;
                mirror.Refresh();child=mirror.MainWindowHandle;
                if(child!=IntPtr.Zero)break;
            }
            if(disposed||generation!=current)return;
            uint pid;
            if(mirror==null||mirror.HasExited||child==IntPtr.Zero||GetWindowThreadProcessId(child,out pid)==0||pid!=(uint)mirror.Id)
                throw new InvalidOperationException("Phone display did not open. Try standalone screen copy.");
            if(!useSurface){watcher.Start();Reply(requestId,new {state="external"});return;}
            parkedRequest=requestId;park=new TaskCompletionSource<bool>();
            Reply(requestId,new {state="prepare"});
            var parked=await Task.WhenAny(park.Task,Task.Delay(2000));
            if(disposed||generation!=current)return;
            if(parked!=park.Task||!park.Task.Result)throw new InvalidOperationException("MAX could not park the current view.");
            park=null;
            surface.Visible=true;surface.BringToFront();
            previousBorder=owner.FormBorderStyle;previousState=owner.WindowState;
            owner.FormBorderStyle=FormBorderStyle.None;owner.WindowState=FormWindowState.Maximized;
            embedded=true;
            long style=GetStyle(child,-16).ToInt64();
            SetStyle(child,-16,new IntPtr((style&~0x80C00000L)|0x40000000L));
            SetParent(child,screen.Handle);
            if(GetParent(child)!=screen.Handle)throw new InvalidOperationException("Phone display could not embed. Try standalone screen copy.");
            Fit();
            Reply(requestId,new {state="embedded"});
            web.Visible=false;
            try { suspended=await web.CoreWebView2.TrySuspendAsync(); }catch{ suspended=false; }
            if(disposed || generation!=current || mirror==null){if(suspended&&!disposed)web.CoreWebView2.Resume();suspended=false;return;}
            watcher.Start();
        } catch(Exception e){
            if(!disposed&&generation==current){Stop();Reply(requestId,new {state="error",message=e.Message});}
        } finally {busy=false;}
    }
    void Fit(){if(child!=IntPtr.Zero&&embedded)MoveWindow(child,0,0,screen.ClientSize.Width,screen.ClientSize.Height,true);}
    internal void Invalidate(){
        generation++;devices.Clear();Stop();
    }
    void Stop(){
        watcher.Stop();
        var held=parkedRequest;parkedRequest=null;if(park!=null){park.TrySetResult(false);park=null;}
        var p=mirror;mirror=null;child=IntPtr.Zero;
        if(p!=null){try{if(!p.HasExited){p.CloseMainWindow();if(!p.WaitForExit(500))p.Kill();}}catch{}finally{p.Dispose();}}
        if(embedded){embedded=false;surface.Visible=false;owner.FormBorderStyle=previousBorder;owner.WindowState=previousState;
            if(suspended&&web.CoreWebView2!=null)web.CoreWebView2.Resume();suspended=false;web.Visible=true;web.BringToFront();}
        if(held!=null)Reply(held,new {state="released"});
    }
    public void Dispose(){disposed=true;Invalidate();watcher.Dispose();surface.Dispose();}
}
