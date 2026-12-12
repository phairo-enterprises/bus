using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using System.Text.RegularExpressions;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class Desktop : Form {
    private static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
    private static readonly string Local = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BackupStrats");
    private readonly WebView2 view = new WebView2();
    private readonly Label status = new Label();
    private readonly bool benchmark;
    private readonly bool background;
    private readonly bool profileCpu;
    private readonly int introHeight;
    private readonly string report;
    private Process server;
    private bool closing;

    [DllImport("user32.dll")] private static extern bool SetProcessDpiAwarenessContext(IntPtr context);

    [STAThread]
    private static int Main(string[] args) {
        SetProcessDpiAwarenessContext(new IntPtr(-4));
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool benchmark = Array.IndexOf(args, "--benchmark") >= 0;
        bool ownsMutex;
        using (var mutex = new Mutex(true, @"Local\BackupStrats.WorldDesktop", out ownsMutex)) {
            if (!ownsMutex) {
                if (!benchmark) MessageBox.Show("World Desktop is already running.", "Backup Strats");
                return 2;
            }
            try {
                using (var window = new Desktop(args, benchmark)) Application.Run(window);
            } finally { mutex.ReleaseMutex(); }
        }
        return Environment.ExitCode;
    }

    private Desktop(string[] args, bool measure) {
        benchmark = measure;
        background = measure && Array.IndexOf(args, "--offscreen") >= 0;
        profileCpu = measure && Array.IndexOf(args, "--profile") >= 0;
        introHeight = Array.IndexOf(args, "--8k") >= 0 ? 4320 :
            Array.IndexOf(args, "--4k") >= 0 ? 2160 : 0;
        var reportArg = Array.IndexOf(args, "--report");
        report = reportArg >= 0 && reportArg + 1 < args.Length ? Path.GetFullPath(args[reportArg + 1]) :
            Path.Combine(Local, "World Desktop", "Benchmark.json");
        Text = "Backup Strats | World Desktop";
        AutoScaleMode = AutoScaleMode.None;
        BackColor = Color.Black;
        ClientSize = benchmark && Array.IndexOf(args, "--1080p") >= 0 ? new Size(1920, 1080) : new Size(1280, 720);
        if (background) {
            StartPosition = FormStartPosition.Manual;
            Location = new Point(SystemInformation.VirtualScreen.Right + 100, 0);
            ShowInTaskbar = false;
        }
        view.Dock = DockStyle.Fill;
        view.DefaultBackgroundColor = Color.Black;
        status.Dock = DockStyle.Fill;
        status.ForeColor = Color.White;
        status.TextAlign = ContentAlignment.MiddleCenter;
        status.Text = "Starting local world…";
        Controls.Add(view);
        Controls.Add(status);
        Shown += async (sender, e) => await StartDesktop();
        FormClosing += (sender, e) => { closing = true; ReleaseServer(); };
    }

    protected override bool ShowWithoutActivation { get { return background; } }

    private async Task StartDesktop() {
        try {
            var endpoint = await StartServer();
            if (closing) return;
            string label = Regex.Match(File.ReadAllText(Path.Combine(Root, "map-stream-version.js")), "titleBuild=\"([0-9a-f]{12})\"").Groups[1].Value;
            string profile = Path.Combine(Local, "World Desktop", benchmark ? "Benchmark profiles/" + label : "Profile");
            var options = new CoreWebView2EnvironmentOptions(background ? "--disable-features=CalculateNativeWinOcclusion" : null);
            var env = await CoreWebView2Environment.CreateAsync(null, profile, options);
            await view.EnsureCoreWebView2Async(env);
            if (closing) return;
            var core = view.CoreWebView2;
            core.Settings.IsStatusBarEnabled = false;
            // Scope the requested drawing buffer to the local entrance only.
            // Keep OS scaling, CSS, gameplay and external documents untouched.
            await core.AddScriptToExecuteOnDocumentCreatedAsync(
                "if (window === window.top && location.origin === 'http://127.0.0.1:3181' && location.pathname === '/') " +
                "Object.defineProperty(window,'maxDesktopIntroHeight',{value:" + introHeight + "});");
            core.ContainsFullScreenElementChanged += (sender, e) => {
                if (benchmark) return;
                if (core.ContainsFullScreenElement) {
                    FormBorderStyle = FormBorderStyle.None;
                    WindowState = FormWindowState.Maximized;
                } else { FormBorderStyle = FormBorderStyle.Sizable; }
            };
            if (benchmark) {
                core.WebMessageReceived += async (sender, e) => {
                    if (new Uri(e.Source).GetLeftPart(UriPartial.Authority) != endpoint.GetLeftPart(UriPartial.Authority)) return;
                    string json = e.WebMessageAsJson;
                    if (profileCpu && json == "\"start-profile\"") {
                        await core.CallDevToolsProtocolMethodAsync("Profiler.enable", "{}");
                        await core.CallDevToolsProtocolMethodAsync("Profiler.start", "{}");
                        return;
                    }
                    if (!json.StartsWith("{\"type\":\"world-benchmark\"")) return;
                    try {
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
                    } catch (Exception ex) { Fail(ex); return; }
                    if (!background) MessageBox.Show("Benchmark saved to " + report, Text);
                    Close();
                };
                await core.AddScriptToExecuteOnDocumentCreatedAsync(File.ReadAllText(Path.Combine(Root, "local-world", "desktop", "benchmark.js")));
            }
            status.Hide();
            core.Navigate(endpoint.AbsoluteUri);
            if (benchmark) {
                await Task.Delay(TimeSpan.FromMinutes(3));
                if (!closing) Fail(new TimeoutException("Desktop benchmark timed out."));
            }
        } catch (Exception error) { if (!closing) Fail(error); }
    }

    private void Fail(Exception error) {
        Environment.ExitCode = 1;
        status.Text = "World Desktop could not start.\n" + error.GetBaseException().Message;
        status.Show();
        if (benchmark) {
            Directory.CreateDirectory(Path.GetDirectoryName(report));
            File.WriteAllText(report + ".error.txt", error.ToString());
            Close();
        }
    }

    private async Task<Uri> StartServer() {
        var ready = new TaskCompletionSource<Uri>(TaskCreationOptions.RunContinuationsAsynchronously);
        string lastError = "";
        string executable = Path.Combine(Root, "local-world", "runtime", "node.exe");
        string bridge = Path.Combine(Root, "local-world", "desktop", "server-bridge.mjs");
        var start = new ProcessStartInfo(executable, "\"" + bridge + "\"") {
            WorkingDirectory = Root, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true
        };
        if (benchmark) start.EnvironmentVariables["MAX_WORLD_DATA"] = Path.Combine(Local, "World Desktop", "Benchmark world");
        server = new Process { StartInfo = start, EnableRaisingEvents = true };
        server.ErrorDataReceived += (sender, e) => { if (!String.IsNullOrWhiteSpace(e.Data)) lastError = e.Data; };
        server.OutputDataReceived += (sender, e) => {
            if (e.Data == "READY http://127.0.0.1:3181/") ready.TrySetResult(new Uri(e.Data.Substring(6)));
        };
        server.Exited += (sender, e) => {
            // Wait for the asynchronous output handlers, including READY on a reused server.
            try { ((Process)sender).WaitForExit(); } catch (InvalidOperationException) {}
            ready.TrySetException(new IOException(String.IsNullOrWhiteSpace(lastError) ? "The local world server exited during startup." : lastError));
        };
        server.Start();
        server.BeginOutputReadLine();
        server.BeginErrorReadLine();
        if (await Task.WhenAny(ready.Task, Task.Delay(TimeSpan.FromSeconds(95))) != ready.Task)
            throw new TimeoutException("The local world server did not finish starting.");
        return await ready.Task;
    }

    private void ReleaseServer() {
        if (server == null) return;
        try { server.StandardInput.Close(); } catch (InvalidOperationException) {}
        // The bridge signals the bundled server and waits for its database to close.
    }
}
