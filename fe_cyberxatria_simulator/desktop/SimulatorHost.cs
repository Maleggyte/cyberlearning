using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        var directory = AppDomain.CurrentDomain.BaseDirectory;
        if (args.Length == 0 && (File.Exists(Path.Combine(directory, "portable.cjs")) || Directory.Exists(Path.Combine(directory, "runtime"))))
        {
            try
            {
                CoreWebView2Environment.GetAvailableBrowserVersionString();
                using (var server = PortableServer.Start(directory)) Application.Run(new SimulatorHost(server.Address));
            }
            catch (WebView2RuntimeNotFoundException)
            {
                MessageBox.Show("Microsoft Edge WebView2 Runtime diperlukan. Lihat BACA-DULU.txt untuk tautan pemasangan.", "Simulator SAT",
                    MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            catch (Exception error)
            {
                MessageBox.Show(error.Message, "Simulator SAT", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            return;
        }
        Uri simulator;
        var input = args.Length > 0 ? args[0] : "http://127.0.0.1:3000";
        if (!Uri.TryCreate(input, UriKind.Absolute, out simulator) ||
            (simulator.Scheme != Uri.UriSchemeHttps &&
             (simulator.Scheme != Uri.UriSchemeHttp || !simulator.IsLoopback)) ||
            simulator.UserInfo.Length != 0)
        {
            MessageBox.Show("Use an HTTPS simulator URL or an HTTP loopback URL.", "Simulator SAT",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        Application.Run(new SimulatorHost(simulator));
    }
}

internal sealed class SimulatorHost : Form
{
    private readonly Uri simulator;
    private readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill };
    private readonly Panel overlay = new Panel { Visible = false, BackColor = Color.White };
    private readonly NativeBrowserSurface surface;
    private readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 512 * 1024, RecursionLimit = 8 };
    private readonly string simulatorProfile;
    private string scope;

    public SimulatorHost(Uri url, string profileRoot = null)
    {
        simulator = url;
        var profiles = profileRoot ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "WindowsOsSat", "WebView2");
        simulatorProfile = Path.Combine(profiles, "Simulator");
        Text = "Windows OS Simulator";
        Size = new Size(1400, 900);
        MinimumSize = new Size(760, 540);
        StartPosition = FormStartPosition.CenterScreen;
        Controls.Add(view);
        Controls.Add(overlay);
        overlay.BringToFront();
        surface = new NativeBrowserSurface(overlay, Path.Combine(profiles, "PublicWeb"), simulator, Send);
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        base.OnFormClosing(e);
        if (!e.Cancel) Release();
    }

    protected override async void OnShown(EventArgs e)
    {
        base.OnShown(e);
        try
        {
            var environment = await CoreWebView2Environment.CreateAsync(null, simulatorProfile);
            if (IsDisposed) return;
            await view.EnsureCoreWebView2Async(environment);
            if (IsDisposed) return;
            var core = view.CoreWebView2;
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.IsZoomControlEnabled = false;
            core.NavigationStarting += (sender, args) =>
            {
                args.Cancel = !IsSimulatorOrigin(args.Uri);
                if (!args.Cancel) Release();
            };
            core.NewWindowRequested += (sender, args) => { args.Handled = true; };
            core.WebMessageReceived += OnMessage;
            core.Navigate(simulator.AbsoluteUri);
        }
        catch (Exception error)
        {
            if (!IsDisposed)
                MessageBox.Show("WebView2 could not start.\n\n" + error.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private bool IsSimulatorOrigin(string value)
    {
        Uri address;
        return Uri.TryCreate(value, UriKind.Absolute, out address) &&
            address.UserInfo.Length == 0 && NativeBrowserSurface.Origin(address) == NativeBrowserSurface.Origin(simulator);
    }

    private void OnMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (!IsSimulatorOrigin(e.Source) || !IsSimulatorOrigin(view.CoreWebView2.Source)) return;
        var raw = e.WebMessageAsJson;
        if (raw.Length > json.MaxJsonLength) return;
        Dictionary<string, object> message;
        try { message = json.DeserializeObject(raw) as Dictionary<string, object>; }
        catch (ArgumentException) { return; }
        catch (InvalidOperationException) { return; }
        if (message == null) return;
        var source = NativeBrowserSurface.Text(message, "scope");
        var type = NativeBrowserSurface.Text(message, "type");
        const string prefix = "sat.edge.embedded.";
        if (String.IsNullOrEmpty(source) || source.Length > 100 || !type.StartsWith(prefix, StringComparison.Ordinal)) return;
        var action = type.Substring(prefix.Length);
        if (action == "probe")
        {
            if (scope != source) Release();
            scope = source;
            Send(new Dictionary<string, object> { { "type", prefix + "ready" }, { "version", view.CoreWebView2.Environment.BrowserVersionString } });
        }
        else if (scope == source)
        {
            if (action == "release") Release();
            else surface.Handle(action, message, view.ClientSize);
        }
    }

    private void Send(Dictionary<string, object> message)
    {
        if (scope == null || IsDisposed || !IsSimulatorOrigin(view.CoreWebView2.Source)) return;
        message["scope"] = scope;
        view.CoreWebView2.PostWebMessageAsJson(json.Serialize(message));
    }

    private void Release()
    {
        scope = null;
        surface.Release();
    }
}
