using System;
using System.Drawing;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: System.Reflection.AssemblyTitle("MAX")]
[assembly: System.Reflection.AssemblyProduct("MAX")]

internal sealed class Desktop : Form {
    private static readonly Uri GameSite = new Uri("https://backupstrats.com/");
    // Preserve the installed profile path and mutex across the MAX rename.
    private static readonly string Local = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BackupStrats", "World Desktop");
    private readonly WebView2 view = new WebView2();
    private readonly int introHeight;
    private bool closing;
    private PhoneMirror phone;
    private int phoneNavigation;
#if MAX_BENCHMARK
    private readonly bool benchmark, background, profileCpu;
    private readonly string report;
#endif

    [DllImport("user32.dll")] private static extern bool SetProcessDpiAwarenessContext(IntPtr context);

    [STAThread]
    private static int Main(string[] args) {
        SetProcessDpiAwarenessContext(new IntPtr(-4));
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool ownsMutex;
        using (var mutex = new Mutex(true, @"Local\BackupStrats.WorldDesktop", out ownsMutex)) {
            if (!ownsMutex) return 2;
            try {
                using (var window = new Desktop(args)) Application.Run(window);
            } finally { mutex.ReleaseMutex(); }
        }
        return Environment.ExitCode;
    }

    private Desktop(string[] args) {
        introHeight = Array.IndexOf(args, "--8k") >= 0 ? 4320 :
            Array.IndexOf(args, "--4k") >= 0 ? 2160 : 0;
        Text = "MAX";
        AutoScaleMode = AutoScaleMode.None;
        BackColor = Color.Black;
        ClientSize = new Size(1280, 720);
#if MAX_BENCHMARK
        benchmark = Array.IndexOf(args, "--benchmark") >= 0;
        background = benchmark && Array.IndexOf(args, "--offscreen") >= 0;
        profileCpu = benchmark && Array.IndexOf(args, "--profile") >= 0;
        var reportArg = Array.IndexOf(args, "--report");
        report = reportArg >= 0 && reportArg + 1 < args.Length ? Path.GetFullPath(args[reportArg + 1]) :
            Path.Combine(Local, "Benchmark.json");
        if (benchmark && Array.IndexOf(args, "--1080p") >= 0) ClientSize = new Size(1920, 1080);
        if (background) {
            StartPosition = FormStartPosition.Manual;
            Location = new Point(SystemInformation.VirtualScreen.Right + 100, 0);
            ShowInTaskbar = false;
        }
#endif
        view.Dock = DockStyle.Fill;
        view.DefaultBackgroundColor = Color.Black;
        Controls.Add(view);
        Shown += async (sender, e) => await StartDesktop();
        FormClosing += (sender, e) => { closing = true; if(phone != null)phone.Dispose(); };
    }

    private static bool IsSite(string url) {
        Uri uri;
        return Uri.TryCreate(url, UriKind.Absolute, out uri) && uri.Scheme == GameSite.Scheme &&
            uri.IdnHost == GameSite.IdnHost && uri.Port == GameSite.Port && uri.UserInfo.Length == 0;
    }

    private async Task StartDesktop() {
        try {
            var profile = Path.Combine(Local, "Profile");
            var options = new CoreWebView2EnvironmentOptions();
#if MAX_BENCHMARK
            if (benchmark) profile = Path.Combine(Local, "Benchmark profiles", "Web");
            if (background) options.AdditionalBrowserArguments = "--disable-features=CalculateNativeWinOcclusion";
#endif
            var env = await CoreWebView2Environment.CreateAsync(null, profile, options);
            if (closing) return;
            await view.EnsureCoreWebView2Async(env);
            if (closing) return;
            var core = view.CoreWebView2;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.IsWebMessageEnabled = false;
            core.NavigationStarting += (sender, e) => { if (!IsSite(e.Uri)) e.Cancel = true; else {phoneNavigation++;if(phone != null)phone.Invalidate();} };
            // WebView2 popups have a separate, unprivileged WebView. Keep them
            // restricted to user-initiated HTTPS links.
            core.NewWindowRequested += (sender, e) => {
                Uri uri;
                if (!e.IsUserInitiated || !Uri.TryCreate(e.Uri, UriKind.Absolute, out uri) ||
                    uri.Scheme != Uri.UriSchemeHttps || uri.UserInfo.Length != 0) e.Handled = true;
            };
            core.ContainsFullScreenElementChanged += (sender, e) => {
#if MAX_BENCHMARK
                if (benchmark) return;
#endif
                if (core.ContainsFullScreenElement) {
                    FormBorderStyle = FormBorderStyle.None;
                    WindowState = FormWindowState.Maximized;
                } else { FormBorderStyle = FormBorderStyle.Sizable; }
            };
#if MAX_BENCHMARK
            if (benchmark) {
                core.Settings.IsWebMessageEnabled = true;
                core.WebMessageReceived += ReceiveBenchmark;
                var script = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "local-world", "desktop", "benchmark.js");
                await core.AddScriptToExecuteOnDocumentCreatedAsync(File.ReadAllText(script));
                if (closing) return;
            }
#endif
#if MAX_BENCHMARK
            if (!benchmark)
#endif
            {
                phone = new PhoneMirror(this, view);
                core.Settings.IsWebMessageEnabled = true;
                core.WebMessageReceived += (sender,e) => {
                    if (closing || !IsSite(e.Source) || !IsSite(core.Source)) return;
                    var source = new Uri(e.Source);
                    if (source.AbsolutePath != "/" && source.AbsolutePath != "/index.html") return;
                    if (new Uri(core.Source).AbsolutePath != source.AbsolutePath) return;
                    string command;
                    try { command = e.TryGetWebMessageAsString(); } catch { return; }
                    if (command == null || command.Length >= 120 || !command.StartsWith("max-phone.v1:")) return;
                    // Leave the WebView2 callback before a native consent dialog.
                    var currentSource=core.Source;var currentNavigation=phoneNavigation;
                    BeginInvoke((Action)(async () => {
                        if(!closing && currentNavigation==phoneNavigation && core.Source==currentSource && IsSite(core.Source))
                            await phone.Receive(command);
                    }));
                };
                var bridge = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "phone-bridge.js");
                if (File.Exists(bridge)) await core.AddScriptToExecuteOnDocumentCreatedAsync(File.ReadAllText(bridge));
                if (closing) return;
            }
            // Revalidate the entry. The website owns the release and its
            // content-addressed cache, including the first uncached visit.
            core.AddWebResourceRequestedFilter(GameSite.AbsoluteUri, CoreWebView2WebResourceContext.Document);
            core.WebResourceRequested += (sender, e) => { e.Request.Headers.SetHeader("Cache-Control", "no-cache"); };
            core.Navigate(GameSite.AbsoluteUri + "#max-desktop=" + introHeight);
#if MAX_BENCHMARK
            if (benchmark) {
                await Task.Delay(TimeSpan.FromMinutes(3));
                if (!closing) Fail(new TimeoutException("Desktop benchmark timed out."));
            }
#endif
        } catch (Exception error) { if (!closing) Fail(error); }
    }

    private void Fail(Exception error) {
        Environment.ExitCode = 1;
#if MAX_BENCHMARK
        if (benchmark) {
            Directory.CreateDirectory(Path.GetDirectoryName(report));
            File.WriteAllText(report + ".error.txt", error.ToString());
        }
#endif
        Close();
    }

#if MAX_BENCHMARK
    protected override bool ShowWithoutActivation { get { return background; } }

    private async void ReceiveBenchmark(object sender, CoreWebView2WebMessageReceivedEventArgs e) {
        if (closing || !IsSite(e.Source) || new Uri(e.Source).AbsolutePath != "/") return;
        try {
            var core = view.CoreWebView2;
            string json = e.WebMessageAsJson;
            if (profileCpu && json == "\"start-profile\"") {
                await core.CallDevToolsProtocolMethodAsync("Profiler.enable", "{}");
                await core.CallDevToolsProtocolMethodAsync("Profiler.start", "{}");
                return;
            }
            if (!json.StartsWith("{\"type\":\"world-benchmark\"")) return;
            Directory.CreateDirectory(Path.GetDirectoryName(report));
            if (profileCpu && json.Contains("\"success\":true")) {
                string capture = await core.CallDevToolsProtocolMethodAsync("Profiler.stop", "{}");
                File.WriteAllText(Path.ChangeExtension(report, ".cpuprofile.json"), capture);
            }
            File.WriteAllText(report, json);
            if (json.Contains("\"success\":true")) {
                using (var capture = File.Create(Path.ChangeExtension(report, ".png"))) {
                    await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, capture);
                }
            } else Environment.ExitCode = 1;
            Close();
        } catch (Exception error) { if (!closing) Fail(error); }
    }
#endif
}
