using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Net;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class NativeBrowserSurface
{
    private sealed class Tab
    {
        public int Id;
        public int Revision;
        public ulong Navigation;
        public WebView2 View;
        public Task Initialization;
        public bool Replace;
        public string Requested;
        public string NavigationTarget;
        public string PendingTool;
        public bool DownloadNavigation;
        public bool Private;
        public bool IsPopup;
        public bool Back;
        public bool Forward;
        public bool Visible;
        public readonly Dictionary<string, CoreWebView2ContextMenuItem> Menu = new Dictionary<string, CoreWebView2ContextMenuItem>();
    }

    private sealed class Popup
    {
        public Tab Parent;
        public CoreWebView2NewWindowRequestedEventArgs Request;
        public CoreWebView2Deferral Deferral;
        public Timer Timeout;
    }

    private static readonly HashSet<string> DownloadExtensions = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
        ".pdf", ".txt", ".md", ".csv", ".json", ".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif",
        ".mp3", ".mp4", ".wav", ".webm", ".ogv", ".ogg", ".docx", ".xlsx", ".pptx", ".odt", ".ods", ".odp"
    };
    private static readonly string[] LocalSuffixes = { ".test", ".local", ".localhost", ".invalid", ".internal", ".home.arpa", ".onion" };

    private readonly Panel overlay;
    private readonly string profile;
    private readonly string simulatorOrigin;
    private readonly Action<Dictionary<string, object>> send;
    private readonly Dictionary<int, Tab> tabs = new Dictionary<int, Tab>();
    private readonly HashSet<string> training = new HashSet<string>(StringComparer.Ordinal);
    private readonly Dictionary<int, Popup> popups = new Dictionary<int, Popup>();
    private readonly Dictionary<int, CoreWebView2DownloadOperation> downloads = new Dictionary<int, CoreWebView2DownloadOperation>();
    private int nextPopup;
    private int nextDownload;
    private Task<CoreWebView2Environment> environment;
    private string apiOrigin;
    private bool configured;
    private int presented;
    private int zoom = 100;
    private readonly JavaScriptSerializer historyJson = new JavaScriptSerializer();

    public NativeBrowserSurface(Panel panel, string userProfile, Uri simulator, Action<Dictionary<string, object>> publish)
    {
        overlay = panel;
        profile = userProfile;
        simulatorOrigin = Origin(simulator);
        send = publish;
    }

    public static string Origin(Uri uri)
    {
        return uri.Scheme + "://" + uri.IdnHost.TrimEnd('.').ToLowerInvariant() + ":" + uri.Port;
    }

    public static string Text(Dictionary<string, object> message, string key)
    {
        object value;
        return message.TryGetValue(key, out value) ? value as string ?? "" : "";
    }

    private static int Number(Dictionary<string, object> message, string key)
    {
        object value;
        return message.TryGetValue(key, out value) && value is int ? (int)value : 0;
    }

    private static bool Flag(Dictionary<string, object> message, string key)
    {
        object value;
        return message.TryGetValue(key, out value) && value is bool && (bool)value;
    }

    public void Handle(string action, Dictionary<string, object> message, Size viewport)
    {
        var id = Number(message, "tab");
        switch (action)
        {
            case "protect": ConfigurePolicy(message); return;
            case "present": Present(id, message, viewport); return;
            case "navigate": Navigate(id, message); return;
            case "attachPopup": AttachPopup(id, message); return;
            case "cancelDownload":
                CoreWebView2DownloadOperation download;
                if (downloads.TryGetValue(Number(message, "id"), out download)) download.Cancel();
                return;
            case "close": Close(id); return;
            case "closeAllTabs":
                presented = 0;
                CloseAllTabs();
                UpdateVisibility();
                return;
        }
        Tab tab;
        if (!tabs.TryGetValue(id, out tab)) return;
        var core = tab.View.CoreWebView2;
        if (action == "stop")
        {
            tab.Requested = null;
            tab.Navigation = 0;
            tab.NavigationTarget = null;
            if (core != null) core.Stop();
            Publish(tab, "stopped", core == null ? "" : core.Source, tab.Replace);
        }
        else if (core != null && (action == "print" || action == "find"))
        {
            if (id == presented && overlay.Visible) RunTool(tab, action);
            else tab.PendingTool = action;
        }
        else if (action == "mute" && core != null) core.IsMuted = Flag(message, "muted");
    }

    private void RunTool(Tab tab, string action)
    {
        try
        {
            var core = tab.View.CoreWebView2;
            switch (action)
            {
                case "print": core.ShowPrintUI(CoreWebView2PrintDialogKind.Browser); break;
                case "find": Find(tab); break;
            }
        }
        catch (InvalidOperationException) { /* The view can close between input and COM dispatch. */ }
    }

    private void ConfigurePolicy(Dictionary<string, object> message)
    {
        object values;
        var addresses = message.TryGetValue("training", out values) ? values as object[] : null;
        configured = addresses != null;
        training.Clear();
        if (addresses != null)
        {
            foreach (var entry in addresses)
            {
                Uri url;
                if (Uri.TryCreate(entry as string, UriKind.Absolute, out url)) training.Add(PathKey(url));
            }
        }
        Uri api;
        apiOrigin = Uri.TryCreate(Text(message, "api"), UriKind.Absolute, out api) ? Origin(api) : null;
        foreach (var tab in tabs.Values)
        {
            var core = tab.View.CoreWebView2;
            if (core != null && core.Source != "about:blank" && !IsAllowed(core.Source))
            {
                core.Stop();
                Publish(tab, "error", core.Source, true, "Alamat ini dipakai oleh simulator atau skenario SAT.");
            }
        }
    }

    private static string PathKey(Uri url) { return Origin(url) + url.AbsolutePath; }

    private string Classify(string address)
    {
        Uri uri;
        if (String.IsNullOrWhiteSpace(address) || address.Length > 8192 || !Uri.TryCreate(address, UriKind.Absolute, out uri)) return "INVALID_URL";
        if (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps) return "UNSUPPORTED_PROTOCOL";
        if (!configured || uri.UserInfo.Length != 0 || uri.IsLoopback || Origin(uri) == simulatorOrigin || Origin(uri) == apiOrigin) return "RESTRICTED_URL";
        if (training.Contains(PathKey(uri))) return "TRAINING_SCENARIO_URL";
        var host = uri.IdnHost.TrimEnd('.');
        foreach (var suffix in LocalSuffixes)
            if (host.EndsWith(suffix, StringComparison.OrdinalIgnoreCase)) return "RESTRICTED_URL";
        IPAddress ip;
        if (!IPAddress.TryParse(host.Trim('[', ']'), out ip))
            return host.Contains(".") && !host.Equals("home.arpa", StringComparison.OrdinalIgnoreCase) ? "GENERAL_PUBLIC_URL" : "RESTRICTED_URL";
        if (ip.IsIPv4MappedToIPv6) ip = ip.MapToIPv4();
        var bytes = ip.GetAddressBytes();
        if (bytes.Length == 16)
            return (bytes[0] & 224) == 32 ? "GENERAL_PUBLIC_URL" : "RESTRICTED_URL";
        bool allowed = bytes[0] != 0 && bytes[0] != 10 && bytes[0] != 127 && bytes[0] < 224 &&
            !(bytes[0] == 100 && bytes[1] >= 64 && bytes[1] <= 127) &&
            !(bytes[0] == 198 && (bytes[1] == 18 || bytes[1] == 19)) &&
            !(bytes[0] == 169 && bytes[1] == 254) && !(bytes[0] == 192 && bytes[1] == 168) &&
            !(bytes[0] == 172 && bytes[1] >= 16 && bytes[1] <= 31);
        return allowed ? "GENERAL_PUBLIC_URL" : "RESTRICTED_URL";
    }

    private bool IsAllowed(string address) { return Classify(address) == "GENERAL_PUBLIC_URL"; }

    private Tab CreateTab(int id, bool privateTab, bool popup = false)
    {
        var view = new WebView2 { Dock = DockStyle.Fill, Visible = false, AllowExternalDrop = false };
        var tab = new Tab { Id = id, View = view, Private = privateTab, IsPopup = popup };
        tabs.Add(id, tab);
        overlay.Controls.Add(view);
        tab.Initialization = Initialize(tab, privateTab);
        return tab;
    }

    private async void Navigate(int id, Dictionary<string, object> message)
    {
        var address = Text(message, "url");
        var revision = Number(message, "revision");
        if (id <= 0 || revision <= 0) return;
        Tab tab;
        if (!tabs.TryGetValue(id, out tab))
        {
            if (tabs.Count >= 24 || !IsAllowed(address))
            {
                Reject(id, revision, address, tabs.Count >= 24 ? "Batas tab web tercapai." : "Alamat ini tidak dapat dibuka di WebView2.");
                return;
            }
            tab = CreateTab(id, Flag(message, "privateTab"));
        }
        if (!IsAllowed(address))
        {
            Reject(id, revision, address, "Alamat ini tidak dapat dibuka di WebView2.");
            return;
        }
        tab.Revision = revision;
        tab.Navigation = 0;
        tab.NavigationTarget = null;
        tab.Replace = true;
        tab.Requested = address;
        try
        {
            await tab.Initialization;
            if (tab.View.IsDisposed || tab.Revision != revision || tab.Requested != address) return;
            var core = tab.View.CoreWebView2;
            core.IsMuted = Flag(message, "muted");
            var direction = Number(message, "direction");
            if (direction == 1 || direction == -1)
            {
                var matches = await MatchesAdjacentHistory(core, address, direction);
                if (tab.View.IsDisposed || tab.Revision != revision || tab.Requested != address) return;
                if (matches)
                {
                    if (direction < 0) core.GoBack(); else core.GoForward();
                    return;
                }
            }
            if (Flag(message, "reload") && core.Source == address) core.Reload();
            else core.Navigate(address);
        }
        catch (Exception error)
        {
            if (!tab.View.IsDisposed && tab.Revision == revision)
                Publish(tab, "error", address, true, error.Message);
        }
    }

    private async Task<bool> MatchesAdjacentHistory(CoreWebView2 core, string address, int direction)
    {
        if (direction < 0 ? !core.CanGoBack : !core.CanGoForward) return false;
        try
        {
            var raw = await core.CallDevToolsProtocolMethodAsync("Page.getNavigationHistory", "{}");
            var history = historyJson.Deserialize<Dictionary<string, object>>(raw);
            var entries = history["entries"] as System.Collections.IList;
            var index = (int)history["currentIndex"] + direction;
            return entries != null && index >= 0 && index < entries.Count &&
                Text((Dictionary<string, object>)entries[index], "url") == address;
        }
        catch (Exception) { return false; }
    }

    private async Task Initialize(Tab tab, bool privateTab)
    {
        if (environment == null || environment.IsFaulted)
            environment = CoreWebView2Environment.CreateAsync(null, profile);
        var runtime = await environment;
        if (tab.View.IsDisposed) return;
        var options = runtime.CreateCoreWebView2ControllerOptions();
        options.IsInPrivateModeEnabled = privateTab;
        await tab.View.EnsureCoreWebView2Async(runtime, options);
        if (tab.View.IsDisposed) return;
        var core = tab.View.CoreWebView2;
        core.Settings.IsWebMessageEnabled = false;
        core.Settings.AreHostObjectsAllowed = false;
        core.Settings.IsZoomControlEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false;
        core.Settings.IsGeneralAutofillEnabled = false;
        core.Settings.IsReputationCheckingRequired = true;
        core.ContextMenuRequested += (sender, e) => AdaptContextMenu(tab, e);
        core.PermissionRequested += (sender, e) => {
            if (e.PermissionKind == CoreWebView2PermissionKind.FileReadWrite) e.State = CoreWebView2PermissionState.Deny;
        };
        core.NavigationStarting += (sender, e) =>
        {
            var classification = Classify(e.Uri);
            if (classification != "GENERAL_PUBLIC_URL" && !(e.Uri == "about:blank" && tab.IsPopup && tab.Requested == "about:blank"))
            {
                e.Cancel = true;
                Publish(tab, "error", tab.Requested ?? core.Source, true, "Tujuan halaman diblokir oleh kebijakan simulator.", classification);
                tab.Requested = null;
                tab.Navigation = 0;
                tab.NavigationTarget = null;
                return;
            }
            if (!e.IsRedirected) { tab.Replace = tab.Requested != null; tab.DownloadNavigation = false; }
            tab.Navigation = e.NavigationId;
            tab.NavigationTarget = e.Uri;
            Publish(tab, "loading", e.Uri, tab.Replace);
        };
        core.NavigationCompleted += (sender, e) =>
        {
            if (e.NavigationId != tab.Navigation) return;
            // A main-frame response handed off to the download manager never commits a document.
            var download = tab.DownloadNavigation && !e.IsSuccess;
            var stopped = !e.IsSuccess && e.WebErrorStatus == CoreWebView2WebErrorStatus.OperationCanceled;
            Publish(tab, download ? "download" : stopped ? "stopped" : e.IsSuccess ? "loaded" : "error",
                e.IsSuccess || download || stopped ? core.Source : tab.NavigationTarget ?? tab.Requested ?? core.Source,
                tab.Replace, e.IsSuccess ? null : "Edge WebView2: " + e.WebErrorStatus);
            tab.Requested = null;
            tab.Navigation = 0;
            if (e.IsSuccess || download) tab.NavigationTarget = null;
        };
        core.SourceChanged += (sender, e) =>
        {
            if (!e.IsNewDocument && IsAllowed(core.Source))
            {
                Publish(tab, "loaded", core.Source, tab.Requested != null);
                tab.Requested = null;
                tab.Navigation = 0;
                tab.NavigationTarget = null;
            }
        };
        core.DocumentTitleChanged += (sender, e) => { if (IsAllowed(core.Source)) Publish(tab, "title", core.Source, true); };
        core.FrameNavigationStarting += (sender, e) => { if (!IsEmbeddedResource(e.Uri) && !IsAllowed(e.Uri)) e.Cancel = true; };
        core.LaunchingExternalUriScheme += (sender, e) => { e.Cancel = true; };
        core.NewWindowRequested += (sender, e) => RequestPopup(tab, e);
        core.WindowCloseRequested += (sender, e) => {
            if (tab.View.IsDisposed || !tab.IsPopup) return;
            send(new Dictionary<string, object> { { "type", "sat.edge.embedded.closeTab" }, { "tab", tab.Id } });
        };
        core.DownloadStarting += (sender, e) => StartDownload(tab, e);
        if (!tab.IsPopup) ProtectResources(core);
        UpdateVisibility();
    }

    private void AdaptContextMenu(Tab tab, CoreWebView2ContextMenuRequestedEventArgs e)
    {
        ReplaceContextCommand(tab, e.MenuItems, "back", "Kembali", tab.Back);
        ReplaceContextCommand(tab, e.MenuItems, "forward", "Maju", tab.Forward);
        ReplaceContextCommand(tab, e.MenuItems, "reload", "Muat ulang", true);
    }

    private void ReplaceContextCommand(Tab tab, IList<CoreWebView2ContextMenuItem> items, string command, string label, bool enabled)
    {
        for (var i = 0; i < items.Count; i++)
        {
            if (items[i].Name != command) continue;
            CoreWebView2ContextMenuItem replacement;
            if (!tab.Menu.TryGetValue(command, out replacement))
            {
                replacement = tab.View.CoreWebView2.Environment.CreateContextMenuItem(label, null, CoreWebView2ContextMenuItemKind.Command);
                replacement.CustomItemSelected += (sender, args) => send(new Dictionary<string, object> {
                    { "type", "sat.edge.embedded.command" }, { "tab", tab.Id }, { "command", command },
                });
                tab.Menu.Add(command, replacement);
            }
            replacement.IsEnabled = enabled;
            items.RemoveAt(i);
            items.Insert(i, replacement);
            return;
        }
    }

    private void ProtectResources(CoreWebView2 core)
    {
        core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
        core.WebResourceRequested += (sender, e) =>
        {
            var uri = e.Request.Uri;
            if (!IsAllowed(uri) && !IsEmbeddedResource(uri))
                e.Response = core.Environment.CreateWebResourceResponse(null, 403, "Blocked", "");
        };
    }

    private static bool IsEmbeddedResource(string uri)
    {
        return uri == "about:blank" || uri == "about:srcdoc" ||
            uri.StartsWith("data:", StringComparison.OrdinalIgnoreCase) || uri.StartsWith("blob:", StringComparison.OrdinalIgnoreCase);
    }

    private void RequestPopup(Tab tab, CoreWebView2NewWindowRequestedEventArgs e)
    {
        e.Handled = true;
        if (!e.IsUserInitiated || tabs.Count + popups.Count >= 24 || (!IsAllowed(e.Uri) && e.Uri != "about:blank")) return;
        var id = ++nextPopup;
        var popup = new Popup { Parent = tab, Request = e, Deferral = e.GetDeferral(), Timeout = new Timer { Interval = 12000 } };
        popups.Add(id, popup);
        popup.Timeout.Tick += (sender, args) => FinishPopup(id);
        popup.Timeout.Start();
        send(new Dictionary<string, object> { { "type", "sat.edge.embedded.popup" }, { "tab", tab.Id }, { "url", e.Uri }, { "popupId", id } });
    }

    private async void AttachPopup(int tabId, Dictionary<string, object> message)
    {
        var id = Number(message, "popupId");
        var revision = Number(message, "revision");
        Popup popup;
        if (!popups.TryGetValue(id, out popup) || tabId <= 0 || revision <= 0 || tabs.ContainsKey(tabId)) return;
        var address = popup.Request.Uri;
        if (tabs.Count >= 24 || (!IsAllowed(address) && address != "about:blank"))
        {
            FinishPopup(id);
            Reject(tabId, revision, address, "Tab baru diblokir oleh kebijakan simulator.");
            return;
        }
        var tab = CreateTab(tabId, popup.Parent.Private, true);
        tab.Revision = revision;
        tab.Requested = address;
        try
        {
            await tab.Initialization;
            if (tab.View.IsDisposed) return;
            if (!popups.ContainsKey(id)) throw new InvalidOperationException();
            var core = tab.View.CoreWebView2;
            popup.Request.NewWindow = core;
            ProtectResources(core);
        }
        catch (Exception)
        {
            Publish(tab, "error", address, true, "Tab baru tidak dapat dimuat.");
        }
        finally { FinishPopup(id); }
    }

    private void FinishPopup(int id)
    {
        Popup popup;
        if (!popups.TryGetValue(id, out popup)) return;
        popups.Remove(id);
        popup.Timeout.Dispose();
        popup.Deferral.Complete();
    }

    private void StartDownload(Tab tab, CoreWebView2DownloadStartingEventArgs e)
    {
        e.Handled = true;
        var operation = e.DownloadOperation;
        if (operation.Uri == tab.NavigationTarget)
        {
            // Some runtimes report the aborted document before raising DownloadStarting.
            tab.DownloadNavigation = true;
            if (tab.Navigation == 0)
            {
                Publish(tab, "download", tab.View.CoreWebView2.Source, true);
                tab.NavigationTarget = null;
            }
        }
        var path = e.ResultFilePath;
        var name = Path.GetFileName(path);
        var mime = operation.MimeType ?? "";
        var id = ++nextDownload;
        var safeSource = IsAllowed(operation.Uri) || (operation.Uri.StartsWith("blob:", StringComparison.OrdinalIgnoreCase) && IsAllowed(operation.Uri.Substring(5)));
        var allowed = safeSource && !String.IsNullOrEmpty(name) && DownloadExtensions.Contains(Path.GetExtension(name)) &&
            !mime.StartsWith("application/x-ms", StringComparison.OrdinalIgnoreCase) &&
            !mime.StartsWith("application/x-dosexec", StringComparison.OrdinalIgnoreCase) &&
            !mime.StartsWith("application/x-executable", StringComparison.OrdinalIgnoreCase) &&
            !mime.StartsWith("text/html", StringComparison.OrdinalIgnoreCase);
        if (!allowed || downloads.Count >= 16)
        {
            e.Cancel = true;
            PublishDownload(id, operation, name ?? "Unduhan", null, "blocked", allowed ? "Batas unduhan aktif tercapai." :
                "Sumber atau jenis file diblokir oleh kebijakan unduhan.");
            return;
        }

        // Keep the Chromium-selected destination and its collision handling.
        downloads.Add(id, operation);
        EventHandler<object> progress = (sender, args) => PublishDownload(id, operation, name, operation.ResultFilePath, "running", null);
        EventHandler<object> state = null;
        state = (sender, args) => {
            if (operation.State == CoreWebView2DownloadState.InProgress) return;
            var completed = operation.State == CoreWebView2DownloadState.Completed;
            var cancelled = operation.InterruptReason == CoreWebView2DownloadInterruptReason.UserCanceled;
            operation.BytesReceivedChanged -= progress;
            operation.StateChanged -= state;
            downloads.Remove(id);
            PublishDownload(id, operation, name, operation.ResultFilePath,
                completed ? "completed" : cancelled ? "cancelled" : "interrupted",
                completed || cancelled ? null : "Edge menghentikan unduhan: " + operation.InterruptReason);
        };
        operation.BytesReceivedChanged += progress;
        operation.StateChanged += state;
        PublishDownload(id, operation, name, path, "running", null);
    }

    private void PublishDownload(int id, CoreWebView2DownloadOperation operation, string name, string path, string status, string warning)
    {
        send(new Dictionary<string, object> {
            { "type", "sat.edge.embedded.download" }, { "id", id }, { "name", name }, { "path", path },
            { "received", operation.BytesReceived }, { "total", operation.TotalBytesToReceive }, { "status", status }, { "warning", warning },
        });
    }

    private void Present(int id, Dictionary<string, object> message, Size destination)
    {
        presented = id;
        var viewportWidth = Number(message, "viewportWidth");
        var viewportHeight = Number(message, "viewportHeight");
        if (id == 0 || viewportWidth <= 0 || viewportHeight <= 0)
        {
            presented = 0;
            UpdateVisibility();
            return;
        }
        var sx = (double)destination.Width / viewportWidth;
        var sy = (double)destination.Height / viewportHeight;
        zoom = Math.Min(175, Math.Max(60, Number(message, "zoom")));
        Tab tab;
        if (tabs.TryGetValue(id, out tab))
        {
            tab.Back = Flag(message, "back");
            tab.Forward = Flag(message, "forward");
        }
        var bounds = new Rectangle((int)Math.Round(Number(message, "x") * sx), (int)Math.Round(Number(message, "y") * sy),
            (int)Math.Round(Number(message, "width") * sx), (int)Math.Round(Number(message, "height") * sy));
        overlay.Bounds = Rectangle.Intersect(bounds, new Rectangle(Point.Empty, destination));
        UpdateVisibility();
    }

    private void UpdateVisibility()
    {
        Tab selected;
        var visible = tabs.TryGetValue(presented, out selected) && selected.View.CoreWebView2 != null && !overlay.Bounds.IsEmpty;
        foreach (var tab in tabs.Values)
        {
            var show = visible && tab == selected;
            var core = tab.View.CoreWebView2;
            if (core != null && (tab.Visible != show || !tab.View.Visible))
            {
                try { core.MemoryUsageTargetLevel = show ? CoreWebView2MemoryUsageTargetLevel.Normal : CoreWebView2MemoryUsageTargetLevel.Low; }
                catch (NotImplementedException) { }
            }
            tab.Visible = show;
            tab.View.Visible = show;
        }
        overlay.Visible = visible;
        if (visible)
        {
            selected.View.ZoomFactor = zoom / 100.0;
            overlay.BringToFront();
            var tool = selected.PendingTool;
            selected.PendingTool = null;
            if (tool != null) RunTool(selected, tool);
        }
    }

    private async void Find(Tab tab)
    {
        try
        {
            var core = tab.View.CoreWebView2;
            var options = core.Environment.CreateFindOptions();
            options.FindTerm = "";
            await core.Find.StartAsync(options);
        }
        catch (Exception) { /* Older runtimes or a closed tab can reject the operation. */ }
    }

    private void Publish(Tab tab, string status, string url, bool replace, string error = null, string classification = "GENERAL_PUBLIC_URL")
    {
        if (tab.View.IsDisposed || !tabs.ContainsKey(tab.Id)) return;
        var core = tab.View.CoreWebView2;
        SendNavigation(tab.Id, tab.Revision, status, url, core == null ? "" : core.DocumentTitle, replace, error, classification);
    }

    private void Reject(int id, int revision, string url, string error)
    {
        SendNavigation(id, revision, "error", url, "", true, error, Classify(url));
    }

    private void SendNavigation(int tab, int revision, string status, string url, string title, bool replace, string error, string classification)
    {
        send(new Dictionary<string, object> {
            { "type", "sat.edge.embedded.navigation" }, { "tab", tab }, { "revision", revision },
            { "status", status }, { "url", url ?? "" }, { "title", title ?? "" }, { "replace", replace }, { "error", error }, { "classification", classification },
        });
    }

    private void Close(int id)
    {
        Tab tab;
        if (!tabs.TryGetValue(id, out tab)) return;
        foreach (var entry in new List<KeyValuePair<int, Popup>>(popups)) if (entry.Value.Parent == tab) FinishPopup(entry.Key);
        tabs.Remove(id);
        tab.View.Dispose();
        UpdateVisibility();
    }

    public void Release()
    {
        overlay.Visible = false;
        presented = 0;
        configured = false;
        foreach (var download in new List<CoreWebView2DownloadOperation>(downloads.Values)) download.Cancel();
        downloads.Clear();
        training.Clear();
        CloseAllTabs();
    }

    private void CloseAllTabs()
    {
        foreach (var id in new List<int>(popups.Keys)) FinishPopup(id);
        var old = new List<Tab>(tabs.Values);
        tabs.Clear();
        foreach (var tab in old) tab.View.Dispose();
    }
}
