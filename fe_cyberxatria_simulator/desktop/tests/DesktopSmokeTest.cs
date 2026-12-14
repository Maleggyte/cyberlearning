using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;

internal static class DesktopSmokeTest
{
    private const string Browser = "document.querySelector('#simulator-window-browser')";
    private const string Explorer = "document.querySelector('#simulator-window-explorer')";
    private const string Address = "input[aria-label=\"Alamat browser simulasi\"]";
    private const string PublicHome = "https://www.iana.org/";
    private const string PublicSecond = "https://www.iana.org/domains/reserved";
    private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

    [STAThread]
    private static int Main(string[] arguments)
    {
        Application.EnableVisualStyles();
        var profile = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "smoke-profiles", Guid.NewGuid().ToString("N"));
        var url = new Uri("http://127.0.0.1:3000");
        var result = 1;
        using (var portable = arguments.Length == 1 ? PortableServer.Start(Path.GetFullPath(arguments[0])) : null)
        using (var host = new SimulatorHost(portable == null ? url : portable.Address, profile))
        {
            var shell = host.Controls.OfType<WebView2>().Single();
            shell.CoreWebView2InitializationCompleted += async (sender, args) =>
            {
                if (!args.IsSuccess) return;
                var core = shell.CoreWebView2;
                core.GetDevToolsProtocolEventReceiver("Runtime.exceptionThrown").DevToolsProtocolEventReceived +=
                    (eventSender, error) => Console.Error.WriteLine(error.ParameterObjectAsJson);
                await core.CallDevToolsProtocolMethodAsync("Runtime.enable", "{}");
            };
            host.Shown += async (sender, args) =>
            {
                try
                {
                    try { await Exercise(host, profile); result = 0; }
                    catch (Exception error) { Console.Error.WriteLine(error); }
                    if (result != 0)
                    {
                        var surface = host.Controls.OfType<Panel>().Single();
                        Console.Error.WriteLine("Desktop visible={0}; surface visible={1}; bounds={2}; web views={3}",
                            host.Visible, surface.Visible, surface.Bounds, surface.Controls.Count);
                        if (shell.CoreWebView2 != null)
                            Console.Error.WriteLine(await shell.ExecuteScriptAsync("({ heading: document.querySelector('h1')?.textContent," +
                                " ready: document.readyState, resources: performance.getEntriesByType('resource').length," +
                                " hydrated: Object.keys(document.querySelector('button') ?? {}).some(key => key.startsWith('__react'))," +
                                " source: document.querySelector('[data-source]')?.getAttribute('data-source')," +
                                " browser: " + Browser + "?.innerText.slice(-420)," +
                                " viewport: (() => { const n=document.querySelector('[data-browser-engine=webview2]'); if(!n) return;" +
                                " const r=n.getBoundingClientRect(); return {rect:r.toJSON(), size:[innerWidth,innerHeight]," +
                                " blocking: !!document.querySelector('dialog[open],[data-native-occlusion]')," +
                                " at: [[r.left+9,r.top+9],[r.right-9,r.top+9],[r.left+9,r.bottom-9],[r.right-9,r.bottom-9],[(r.left+r.right)/2,(r.top+r.bottom)/2]]" +
                                " .map(([x,y]) => { const hit=document.elementFromPoint(x,y); return n.contains(hit) ? 'browser' : hit?.outerHTML.slice(0,120); })}; })() })"));
                    }
                }
                finally { host.Close(); }
            };
            Application.Run(host);
        }
        return result;
    }

    private static async Task Exercise(SimulatorHost host, string profile)
    {
        var shell = host.Controls.OfType<WebView2>().Single();
        var surface = host.Controls.OfType<Panel>().Single();
        await WaitFor("simulator sign-in", async () => shell.CoreWebView2 != null && await Check(shell, "!!document.querySelector('#login-email')"));
        await WaitFor("demo credentials filled after hydration", () => Check(shell,
            "(() => { const email = document.querySelector('#login-email'); if (!email) return false;" +
            " if (!email.value) Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'Isi otomatis')?.click();" +
            " return !!email.value; })()"));
        await ClickText(shell, "Masuk");
        await WaitFor("scenario and desktop loaded", () => Check(shell,
            "!!document.querySelector('[data-source=server]') && Array.from(document.querySelectorAll('button')).some(b => b.textContent.trim() === 'Microsoft Edge')"));
        await ClickText(shell, "Microsoft Edge");
        await WaitFor("training page rendered locally", () => Check(shell, Browser + "?.querySelector('[data-browser-engine=scenario] [data-layout]') !== null && !!" + Browser));
        Console.WriteLine("SAT scenario page rendered by the simulator.");

        await Click(shell, "button[aria-label=\"Tab baru\"]");
        await TypeAddress(shell, "https://iana.org/");
        await WaitFor("Chromium public document", async () => surface.Controls.OfType<WebView2>().Any(view => view.CoreWebView2 != null) &&
            await Check(surface.Controls.OfType<WebView2>().Single(), "document.title.includes('Internet Assigned Numbers Authority') && document.body.innerText.length > 100"));
        await WaitFor("public document visible in Browser window", () => Task.FromResult(surface.Visible));
        await WaitFor("redirect committed at the canonical IANA address", () => HasAddress(shell, PublicHome));
        Console.WriteLine("IANA public page and HTTP redirect rendered by Chromium.");
        var web = surface.Controls.OfType<WebView2>().Single(view => view.Visible);
        await web.ExecuteScriptAsync("localStorage.setItem('sat-smoke','ok'); document.cookie='sat-smoke=ok; SameSite=Lax; Secure'; true");
        await TypeAddress(shell, PublicSecond);
        await WaitFor("second navigation", () => HasAddress(shell, PublicSecond));
        await Click(shell, "button[aria-label=\"Kembali\"]");
        await WaitFor("toolbar back", () => HasAddress(shell, PublicHome));
        await Click(shell, "button[aria-label=\"Maju\"]");
        await WaitFor("toolbar forward", () => HasAddress(shell, PublicSecond));
        await Click(shell, "button[aria-label=\"Muat ulang\"]");
        await WaitFor("Chromium site storage after reload", async () => await HasAddress(shell, PublicSecond) &&
            await Check(web, "localStorage.getItem('sat-smoke')==='ok' && document.cookie.includes('sat-smoke=ok')"));
        Console.WriteLine("WebView2 public page, back, forward, reload, JavaScript, cookies and local storage passed.");

        var deferredUrl = PublicSecond + "?sat-smoke=stop";
        CoreWebView2Deferral heldRequest = null;
        EventHandler<CoreWebView2WebResourceRequestedEventArgs> delay = (sender, e) =>
        {
            if (e.Request.Uri == deferredUrl) heldRequest = e.GetDeferral();
        };
        web.CoreWebView2.WebResourceRequested += delay;
        try
        {
            await TypeAddress(shell, deferredUrl);
            await WaitFor("pending navigation", () => Task.FromResult(heldRequest != null));
            await Click(shell, "button[aria-label=\"Hentikan pemuatan\"]");
            await WaitFor("stop returned to the committed address", () => HasAddress(shell, PublicSecond));
        }
        finally
        {
            web.CoreWebView2.WebResourceRequested -= delay;
            if (heldRequest != null) heldRequest.Complete();
        }

        var downloads = Path.Combine(profile, "Downloads");
        Directory.CreateDirectory(downloads);
        web.CoreWebView2.Profile.DefaultDownloadFolderPath = downloads;
        await web.ExecuteScriptAsync("(() => { const a = document.createElement('a'); a.download='sat-browser-smoke.txt';" +
            " a.href=URL.createObjectURL(new Blob(['WebView2 test'], {type:'text/plain'})); document.body.append(a); a.click(); a.remove(); })()");
        var downloadedFile = Path.Combine(downloads, "sat-browser-smoke.txt");
        await WaitFor("native download completed", () => Task.FromResult(File.Exists(downloadedFile) && File.ReadAllText(downloadedFile) == "WebView2 test"));
        await Click(shell, "button[aria-label=\"Pengaturan dan lainnya\"]");
        await Click(shell, "button[role=menuitem][aria-label=Unduhan]");
        await WaitFor("native download shown in Browser", () => Check(shell, Browser + ".querySelector('section[aria-label=Unduhan]')?.textContent.includes('sat-browser-smoke.txt') === true"));
        await Click(shell, "button[aria-label=\"Tutup panel browser\"]");

        await shell.ExecuteScriptAsync(Browser + ".querySelector('[data-active=true] button[aria-pressed=true]')" +
            ".dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:180,clientY:90}))");
        await ClickText(shell, "Bisukan tab");
        await WaitFor("tab context action reaches WebView2", () => Task.FromResult(web.CoreWebView2.IsMuted));
        await Click(shell, "button[aria-label=\"Pengaturan dan lainnya\"]");
        await Click(shell, "button[role=menuitem][aria-label=Riwayat]");
        await WaitFor("history lists public visits", () => Check(shell, Browser + ".querySelector('section[aria-label=Riwayat]')?.textContent.includes('www.iana.org') === true"));
        await Click(shell, "button[aria-label=\"Tutup panel browser\"]");

        await Click(shell, "button[aria-label=\"Tambah atau hapus favorit\"]");
        await WaitFor("favorite added", () => Check(shell, "!!" + Browser + "?.querySelector('[aria-label=\"Bilah favorit\"] button[title=\"" + PublicSecond + "\"]')"));
        await Click(shell, "button[aria-label=\"Pengaturan dan lainnya\"]");
        await ClickText(shell, "Pengaturan");
        await WaitFor("settings displayed above native view", async () => !surface.Visible && await Check(shell, "!!" + Browser + "?.querySelector('section[aria-label=Pengaturan] select')"));
        await shell.ExecuteScriptAsync("(() => { const select=" + Browser + ".querySelector('section[aria-label=Pengaturan] select:has(option[value=duckduckgo])');" +
            " select.value='duckduckgo'; select.dispatchEvent(new Event('change',{bubbles:true})); })()");
        await WaitFor("search preference persisted", () => Check(shell, "JSON.parse(localStorage.getItem('mtm-simulator.browser-preferences'))?.searchEngine === 'duckduckgo'"));
        await Click(shell, "button[aria-label=\"Tutup panel browser\"]");
        await WaitFor("public surface restored after settings", () => Task.FromResult(surface.Visible));

        var original = surface.Bounds;
        await Drag(shell, Browser + ".firstElementChild", 40, 25);
        await WaitFor("native surface moved with the window", () => Task.FromResult(surface.Bounds.X > original.X + 25 && surface.Bounds.Y > original.Y + 15));
        var moved = surface.Bounds;
        await Drag(shell, Browser + ".querySelector('[data-resize-edge=se]')", 60, 45);
        await WaitFor("native surface resized with the window", () => Task.FromResult(surface.Width > moved.Width + 35 && surface.Height > moved.Height + 25));
        await Click(shell, "button[title=Maximize]");
        await WaitFor("maximized native surface", async () => surface.Visible && await Check(shell, "!!" + Browser + "?.querySelector('button[title=\"Restore Down\"]')"));
        await Click(shell, "button[title=Minimize]");
        await WaitFor("minimized native surface", () => Task.FromResult(!surface.Visible));
        await WaitFor("taskbar restores Browser", () => Check(shell, "!!document.querySelector('button[aria-label=\"Microsoft Edge\"]')"));
        await shell.ExecuteScriptAsync("document.querySelector('button[aria-label=\"Microsoft Edge\"]').click()");
        await WaitFor("restored native surface", () => Task.FromResult(surface.Visible));
        await Click(shell, "button[aria-label=\"Tab baru\"]");
        await WaitFor("new tab hides previous public surface", () => Task.FromResult(!surface.Visible));
        await Click(shell, "div[data-active=true] button[aria-label=\"Tutup tab\"]");
        await WaitFor("closing new tab restores public surface", () => Task.FromResult(surface.Visible));
        await Click(shell, "button[aria-label=Beranda]");
        await WaitFor("home returns to the SAT portal", () => Check(shell, "!!" + Browser + ".querySelector('[data-browser-engine=scenario] [data-layout]')"));
        await Click(shell, "button[title=Close]");
        await WaitFor("native views released on close", () => Task.FromResult(surface.Controls.Count == 0));
        Console.WriteLine("Stop, Downloads, Favorites, History, tab context actions, Settings, drag, resize, maximize, minimize, restore, Home and close passed.");
        await ExerciseExplorer(shell);
        await WaitFor("malware warning ready to dismiss", () => Check(shell, "Array.from(document.querySelectorAll('dialog[open] button')).some(b => b.textContent === 'Kembali ke skenario')"));
        await ClickText(shell, "Kembali ke skenario");
        await ExerciseLabs(shell);
    }

    private static async Task StartLab(WebView2 shell, string lab, string scenario, string id)
    {
        await ClickText(shell, "LAB");
        await WaitFor("LAB catalog", () => Check(shell, "!!document.querySelector('dialog[open] nav[aria-label=\"Pilih LAB\"]')"));
        foreach (var label in new[] { lab, scenario, "Mulai skenario" })
        {
            await WaitFor("select " + label, () => Check(shell, "(() => { const button=Array.from(document.querySelectorAll('dialog[open] button')).find(b => b.textContent.trim() === " +
                Json.Serialize(label) + "); if (!button) return false; button.click(); return true; })()"));
        }
        await WaitFor("loaded LAB " + id, () => Check(shell, "document.querySelector('[data-source]')?.dataset.source === 'server' && " +
            "document.querySelector('select[aria-label=\"Pilih skenario\"]')?.value === " + Json.Serialize(id)));
    }

    private static async Task CompleteLab(WebView2 shell)
    {
        await ClickText(shell, "Selesaikan LAB");
        await WaitFor("LAB report, passing score and backend confirmation", () => Check(shell,
            "Array.from(document.querySelectorAll('dialog[open]')).some(d => d.textContent.includes('100/100') && " +
            "d.textContent.includes('LAB berhasil') && d.textContent.includes('Hasil terkonfirmasi oleh server'))"));
        await ClickDocument(shell, "dialog[open] button[aria-label=Tutup]");
    }

    private static async Task ExerciseLabs(WebView2 shell)
    {
        await StartLab(shell, "Email", "Email Phishing", "lab-email-phishing");
        await shell.ExecuteScriptAsync("Array.from(document.querySelectorAll('#simulator-window-mail button strong')).find(x => x.textContent === 'Pengiriman gagal').closest('button').click()");
        await ClickDocument(shell, "#simulator-window-mail button[aria-label='Report Phishing']");
        await CompleteLab(shell);

        await StartLab(shell, "Browser", "HTTPS dan Sertifikat", "lab-browser-certificate");
        await ClickDocument(shell, "#simulator-window-browser [aria-label='Bilah favorit'] button[title='https://akses-mtm-lab.test/']");
        await WaitFor("LAB certificate warning", () => Check(shell,
            Browser + ".innerText.includes('Peringatan sertifikat simulasi')"));
        await ClickText(shell, "Laporkan situs");
        await CompleteLab(shell);

        await StartLab(shell, "File Explorer", "Ekstensi File Berbahaya", "lab-explorer-extension");
        await ExplorerClick(shell, "button[data-file-format=executable]");
        await shell.ExecuteScriptAsync(Explorer + ".querySelector('button[data-file-format=executable]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',altKey:true,bubbles:true,cancelable:true}))");
        await ClickText(shell, "Laporkan file");
        await CompleteLab(shell);

        await StartLab(shell, "Command Prompt", "Perintah Dasar CMD", "lab-cmd-basics");
        await TerminalInput(shell, "whoami", true);
        await TerminalInput(shell, "ver", true);
        await CompleteLab(shell);

        await StartLab(shell, "Chat", "Social Engineering di Chat", "lab-chat-social");
        await ClickDocument(shell, "#simulator-window-chat aside[aria-label='Daftar chat'] button:has(strong)");
        await ClickDocument(shell, "#simulator-window-chat button[aria-label='Opsi pesan dari Koordinator Acara']");
        await ClickText(shell, "Laporkan pesan");
        await CompleteLab(shell);

        await StartLab(shell, "Keamanan Sistem", "Keamanan Akun", "lab-system-account");
        await ClickText(shell, "Periksa pengaturan");
        await ClickDocument(shell, "dialog[open] input[type=checkbox]");
        await ClickDocument(shell, "dialog[open] button[aria-label=Tutup]");
        await ClickText(shell, "Keamanan Sistem");
        await WaitFor("virtual security setting persists when reopening the panel", () => Check(shell,
            "document.querySelector('dialog[open] input[type=checkbox]')?.checked === true"));
        await ClickDocument(shell, "dialog[open] button[aria-label=Tutup]");
        await CompleteLab(shell);
        Console.WriteLine("All six LAB interfaces, their selected activities and authenticated backend evaluation passed.");
    }

    private static async Task ExerciseExplorer(WebView2 shell)
    {
        await ClickText(shell, "File Explorer");
        await WaitFor("Explorer loaded", () => Check(shell, "!!" + Explorer + "?.querySelector('button[data-file-format=word]')"));
        await ExplorerClick(shell, "button[data-file-format=word]");
        await WaitFor("inline DOCX preview", () => Check(shell,
            Explorer + ".querySelector('aside [data-format=word] article')?.textContent.includes('Laporan Kuartal IV') === true"));
        await ExplorerClick(shell, "nav[aria-label='Folder Explorer'] button[title=Downloads]");
        await ExplorerClick(shell, "button[data-file-format=pdf]");
        await WaitFor("inline PDF preview", () => Check(shell,
            Explorer + ".querySelector('aside [data-format=pdf] article')?.textContent.includes('MTM Handbook') === true"));
        await ExerciseExplorerMenus(shell);
        await ExplorerClick(shell, "button[aria-label=Kembali]");
        await WaitFor("back to Documents", () => Check(shell, Explorer + ".querySelector('[aria-current=location]')?.textContent === 'Documents'"));
        await ExplorerClick(shell, "button[aria-label=Maju]");
        await WaitFor("forward to Downloads", () => Check(shell, Explorer + ".querySelector('[aria-current=location]')?.textContent === 'Downloads'"));
        await ExplorerClick(shell, "button[aria-label='Tab folder baru']");
        await WaitFor("second Explorer tab", () => Check(shell, Explorer + ".querySelectorAll('[aria-label=\"Tab folder\"] [aria-pressed]').length === 2"));
        await ExerciseExplorerCommands(shell);
        await ExerciseTerminal(shell);

        await shell.ExecuteScriptAsync("(() => { const select=document.querySelector('select[aria-label=\"Pilih skenario\"]');" +
            " select.value='unsafe-download'; select.dispatchEvent(new Event('change',{bubbles:true})); })()");
        await WaitFor("unsafe-download scenario loaded", () => Check(shell, "!!" + Explorer + "?.querySelector('button[data-file-format=executable]')"));
        await ExplorerClick(shell, "button[data-file-format=executable]");
        await WaitFor("selecting executable previews without firing open-file event", () => Check(shell,
            "!!" + Explorer + ".querySelector('aside [data-format=executable]') && !document.querySelector('dialog[open]')"));
        await shell.ExecuteScriptAsync(Explorer + ".querySelector('button[data-file-format=executable]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))");
        await WaitFor("opening executable fires scenario warning", () => Check(shell, "!!document.querySelector('dialog[open]')"));
        Console.WriteLine("Explorer inline DOCX and PDF, folder history, tabs and explicit file-opening events passed.");
    }

    private static async Task ExerciseTerminal(WebView2 shell)
    {
        const string terminal = "document.querySelector('#simulator-window-terminal')";
        await shell.ExecuteScriptAsync("(() => { const fetch = window.fetch; window.satTerminalTest = [];" +
            " window.fetch = function(input, init) { const pending=fetch.call(window,input,init);" +
            " if (typeof input==='string' && input.endsWith('/activities') && init?.body) { const body=JSON.parse(init.body);" +
            " if (body.metadata?.application==='terminal') void pending.then(response=>window.satTerminalTest.push({status:response.status, command:body.metadata.command,result:body.metadata.result})); }" +
            " return pending; }; })()");
        await ClickText(shell, "Terminal");
        await WaitFor("Command Prompt opens", () => Check(shell, "!!" + terminal + "?.querySelector('#terminal-command')"));
        await TerminalInput(shell, "cd Documents && mkdir \"QA command folder\" && cd \"QA command folder\" && echo terminal test > \"QA file.txt\"", true);
        await WaitFor("interactive command and file activity recorded by the active API session", () => Check(shell,
            "window.satTerminalTest?.some(event=>event.status===201 && event.command==='echo' && event.result==='success') === true"));

        await ClickText(shell, "File Explorer");
        await ExplorerClick(shell, "nav[aria-label='Folder Explorer'] button[title=Documents]");
        await WaitFor("CMD-created folder appears in Explorer", () => Check(shell, "!!" + Explorer + ".querySelector('button[data-file-row] [title=\"QA command folder\"]')"));
        await shell.ExecuteScriptAsync(Explorer + ".querySelector('[title=\"QA command folder\"]').closest('button').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))");
        await ExplorerClick(shell, "button[data-file-row]");
        await ExplorerClick(shell, "button[aria-label=Rename]");
        await SubmitExplorerName(shell, "Explorer renamed.txt");
        await WaitFor("Explorer renamed the CMD file", () => Check(shell, "!!" + Explorer + ".querySelector('button[data-file-row] [title=\"Explorer renamed.txt\"]')"));

        await ClickText(shell, "Terminal");
        await TerminalInput(shell, "type \"Explorer renamed.txt\"", true);
        await WaitFor("CMD reads the Explorer rename and original content", () => Check(shell,
            "Array.from(" + terminal + ".querySelectorAll('[data-kind=out]')).some(line=>line.textContent==='terminal test')"));
        await shell.ExecuteScriptAsync("document.querySelector('#terminal-command').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true}))");
        await WaitFor("CMD history", () => Check(shell, "document.querySelector('#terminal-command').value === 'type \"Explorer renamed.txt\"'"));
        await TerminalInput(shell, "ipco", false);
        await shell.ExecuteScriptAsync("document.querySelector('#terminal-command').dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}))");
        await WaitFor("CMD autocomplete", () => Check(shell, "document.querySelector('#terminal-command').value === 'ipconfig '"));
        await TerminalInput(shell, "ping portal.mtm.test", true);
        await WaitFor("CMD running virtual ping", () => Check(shell, "document.querySelector('#terminal-command').readOnly"));
        await shell.ExecuteScriptAsync("document.querySelector('#terminal-command').dispatchEvent(new KeyboardEvent('keydown',{key:'c',ctrlKey:true,bubbles:true,cancelable:true}))");
        await WaitFor("virtual ping cancellation recorded", () => Check(shell, "window.satTerminalTest?.some(event=>event.command==='ping' && event.result==='cancelled') === true"));
        await TerminalInput(shell, "powershell", true);
        await WaitFor("host command denied and recorded", () => Check(shell, "window.satTerminalTest?.some(event=>event.command==='powershell' && event.result==='blocked') === true"));
        await TerminalInput(shell, "title CMD Lab", true);
        await WaitFor("title command updates window caption", () => Check(shell, terminal + ".firstElementChild.textContent.includes('CMD Lab')"));
        await TerminalInput(shell, "shutdown /r /t 30 && shutdown /a", true);
        await WaitFor("CMD cancels a scheduled virtual restart", () => Check(shell, terminal + ".textContent.includes('scheduled shutdown was canceled')"));
        await TerminalInput(shell, "exit", true);
        await WaitFor("exit closes only the simulated CMD window", () => Check(shell, "!" + terminal + " || " + terminal + ".inert"));
        await ClickText(shell, "Terminal");
        await WaitFor("CMD reopens after exit", () => Check(shell, "!!" + terminal + "?.querySelector('#terminal-command') && !" + terminal + ".inert"));
        await TerminalInput(shell, "shutdown /s /t 0", true);
        await WaitFor("virtual shutdown screen", () => Check(shell, "!!document.querySelector('[aria-label=\"Daya simulator\"]')"));
        await ClickText(shell, "Nyalakan simulator");
        await ClickText(shell, "Terminal");
        await TerminalInput(shell, "cd Documents && cd \"QA command folder\" && type \"Explorer renamed.txt\"", true);
        await WaitFor("virtual storage survives power cycle", () => Check(shell,
            "Array.from(" + terminal + ".querySelectorAll('[data-kind=out]')).some(line=>line.textContent==='terminal test')"));
        Console.WriteLine("CMD shared files, chaining, history, autocomplete, cancellation, blocked commands, API records and window commands passed.");
    }

    private static async Task TerminalInput(WebView2 shell, string input, bool submit)
    {
        if (!await Check(shell, "(() => { const field=document.querySelector('#terminal-command'); if (!field || field.readOnly) return false;" +
            " Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field," + Json.Serialize(input) + ");" +
            " field.dispatchEvent(new Event('input',{bubbles:true})); return true; })()")) throw new InvalidOperationException("CMD input unavailable");
        if (submit) await shell.ExecuteScriptAsync("document.querySelector('#terminal-command').form.requestSubmit()");
    }

    private static async Task ExerciseExplorerMenus(WebView2 shell)
    {
        await ExplorerClick(shell, "button[aria-label=View]");
        await WaitFor("Explorer commands, View items and search have no native borders", () => Check(shell,
            "(() => { const e=" + Explorer + "; const controls=e.querySelectorAll('[aria-label=\"File commands\"] button,input[aria-label=\"Cari file dalam folder\"]');" +
            " const column=e.querySelector('button[aria-label=\"Urutkan menurut Name\"]');" +
            " const flat=n=>{const s=getComputedStyle(n); return s.appearance==='none' && s.borderTopWidth==='0px' && s.borderBottomWidth==='0px';};" +
            " return !!e.querySelector('[aria-label=\"View menu\"]') && Array.from(controls).every(flat) && flat(column); })()"));
        await shell.ExecuteScriptAsync("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))");
        await ExplorerClick(shell, "button[aria-label=Preview]");
        await WaitFor("toolbar hides preview", () => Check(shell, "!" + Explorer + ".querySelector('aside[aria-label=\"Panel pratinjau\"]')"));
        await ExplorerClick(shell, "button[aria-label=Preview]");
        await WaitFor("toolbar restores selected PDF preview", () => Check(shell, "!!" + Explorer + ".querySelector('aside [data-format=pdf] article')"));

        await ExplorerClick(shell, "button[aria-label=Sort]");
        await WaitFor("Sort is anchored to its button within the Explorer window", () => Check(shell,
            "(() => { const e=" + Explorer + "; const a=e.querySelector('button[aria-label=Sort]').getBoundingClientRect();" +
            " const popup=e.querySelector('[aria-label=\"Sort menu\"]'); if(!popup) return false;" +
            " const r=popup.getBoundingClientRect(); const b=e.querySelector('[data-explorer-window]').getBoundingClientRect();" +
            " const x=Math.max(b.left+5, Math.min(a.left,b.right-r.width-5));" +
            " return Math.abs(x-r.left)<4 && r.top>=b.top && r.bottom<=b.bottom+1 &&" +
            " (a.bottom+r.height+10>b.bottom || r.top>=a.bottom); })()"));
        await ClickText(shell, "Group by");
        await WaitFor("Group by opens beside the visible parent menu", () => Check(shell,
            "!!" + Explorer + ".querySelector('[aria-label=\"Sort menu\"]') && !!" + Explorer + ".querySelector('[aria-label=\"Group by\"]')"));
        await ClickText(shell, "Size");
        await WaitFor("Size group applied", () => Check(shell, "!!" + Explorer + ".querySelector('section[aria-label=\"1–128 MB\"]')"));

        await shell.ExecuteScriptAsync("(() => { const e=" + Explorer + "; const bounds=e.querySelector('[data-explorer-window]').getBoundingClientRect();" +
            " e.querySelector('button[data-file-format=pdf]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:bounds.right-2,clientY:bounds.bottom-2})); })()");
        await WaitFor("right-click menu and PDF preview coexist", () => Check(shell,
            "!!" + Explorer + ".querySelector('[aria-label=\"Menu konteks Explorer\"]') && !!" + Explorer + ".querySelector('aside [data-format=pdf] article')"));
        await WaitFor("context menu stays within the window", () => Check(shell,
            "(() => { const e=" + Explorer + "; const a=e.querySelector('[data-explorer-window]').getBoundingClientRect();" +
            " const r=e.querySelector('[aria-label=\"Menu konteks Explorer\"]').getBoundingClientRect();" +
            " return r.left>=a.left && r.top>=a.top && r.right<=a.right+1 && r.bottom<=a.bottom+1; })()"));
        await shell.ExecuteScriptAsync("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))");
        await WaitFor("Escape restores file row focus", () => Check(shell,
            "!document.querySelector('[aria-label=\"Menu konteks Explorer\"]') && document.activeElement.matches('[data-file-format=pdf]')"));
        await shell.ExecuteScriptAsync("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'F10',shiftKey:true,bubbles:true,cancelable:true}))");
        await WaitFor("Shift+F10 opens the file context menu", () => Check(shell, "!!document.querySelector('[aria-label=\"Menu konteks Explorer\"]')"));
        await ExplorerClick(shell, "[aria-label='Menu konteks Explorer'] button[aria-label=Properties]");
        await WaitFor("context Properties shows selected file", () => Check(shell, "document.querySelector('dialog[open]')?.textContent.includes('MTM_Handbook.pdf') === true"));
        await ExplorerClick(shell, "dialog[open] button[aria-label='Tutup dialog']");
        Console.WriteLine("Explorer toolbar placement, side submenus, preview toggle, context menu boundaries and keyboard actions passed.");
    }

    private static async Task ExerciseExplorerCommands(WebView2 shell)
    {
        await ExplorerClick(shell, "nav[aria-label='Folder Explorer'] button[title=Documents]");
        await ExplorerClick(shell, "button[data-file-format=word]");
        await ExplorerClick(shell, "button[aria-label=Copy]");
        await ExplorerClick(shell, "button[aria-label=New]");
        await ClickText(shell, "Folder");
        await SubmitExplorerName(shell, "QA folder");
        await WaitFor("new virtual folder", () => Check(shell, "!!" + Explorer + ".querySelector('button[data-file-row] span[title=\"QA folder\"]')"));
        await shell.ExecuteScriptAsync(Explorer + ".querySelector('span[title=\"QA folder\"]').closest('button').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))");
        await ExplorerClick(shell, "button[aria-label=Paste]");
        await WaitFor("copied DOCX appears in new folder", () => Check(shell, "!!" + Explorer + ".querySelector('button[data-file-format=word]')"));
        await ExplorerClick(shell, "button[data-file-format=word]");
        await ExplorerClick(shell, "button[aria-label=Rename]");
        await SubmitExplorerName(shell, "QA report.docx");
        await WaitFor("renamed DOCX keeps the preview", () => Check(shell, Explorer + ".querySelector('aside [data-format=word] article')?.textContent.includes('Laporan Kuartal IV') === true"));
        await ExplorerClick(shell, "button[aria-label=View]");
        await ClickText(shell, "Tiles");
        await WaitFor("Tiles layout active", () => Check(shell, "!!" + Explorer + ".querySelector('[aria-label=\"Daftar file\"][data-view=tiles]')"));
        await ExplorerClick(shell, "button[aria-label=Share]");
        await WaitFor("Share offers the virtual file path", () => Check(shell, "document.querySelector('dialog[open] textarea')?.value.endsWith('QA report.docx') === true"));
        await ExplorerClick(shell, "dialog[open] button[aria-label='Tutup dialog']");
        await ExplorerClick(shell, "button[aria-label='More options']");
        await ClickText(shell, "Properties");
        await WaitFor("Properties displays file metadata", () => Check(shell, "document.querySelector('dialog[open]')?.textContent.includes('QA report.docx') === true"));
        await ExplorerClick(shell, "dialog[open] button[aria-label='Tutup dialog']");
        await ExplorerClick(shell, "button[aria-label='More options']");
        await ClickText(shell, "Add to favorites");
        await ExplorerClick(shell, "button[aria-label='More options']");
        await ClickText(shell, "Compress to ZIP file");
        await WaitFor("ZIP previews its contents", () => Check(shell,
            Explorer + ".querySelector('aside [data-format=archive]')?.textContent.includes('QA report.docx') === true"));
        await ExplorerClick(shell, "button[data-file-format=word]");
        await ExplorerClick(shell, "button[aria-label=Cut]");
        await ExplorerClick(shell, "nav[aria-label='Folder Explorer'] button[title=Downloads]");
        await ExplorerClick(shell, "button[aria-label=Paste]");
        await WaitFor("moved file and favorite updated", () => Check(shell,
            Explorer + ".querySelector('button[data-file-format=word]')?.textContent.includes('QA report.docx') === true"));
        await ExplorerClick(shell, "button[data-file-format=word]");
        await ExplorerClick(shell, "button[aria-label=Delete]");
        await ExplorerClick(shell, "dialog[open] button[type=submit]");
        await WaitFor("virtual file deleted", () => Check(shell, "!" + Explorer + ".querySelector('button[data-file-row] span[title=\"QA report.docx\"]')"));
        await ExplorerClick(shell, "button[aria-label=Sort]");
        await ClickText(shell, "Descending");
        await ExplorerClick(shell, "button[aria-label='More options']");
        await ClickText(shell, "Select all");
        await WaitFor("visible files selected", () => Check(shell, "!!" + Explorer + ".querySelector('button[data-file-row][aria-pressed=true]')"));
        await ExplorerClick(shell, "button[aria-label='More options']");
        await ClickText(shell, "Invert selection");
        await WaitFor("selection inverted", () => Check(shell, "!" + Explorer + ".querySelector('button[data-file-row][aria-pressed=true]')"));
        Console.WriteLine("Explorer New, Copy, Paste, Rename, Tiles, Share, Properties, Favorites, ZIP, Cut, Delete, Sort and selection passed.");
    }

    private static async Task SubmitExplorerName(WebView2 shell, string name)
    {
        if (!await Check(shell, "(() => { const field=document.querySelector('dialog[open] input[name=name]'); if(!field) return false;" +
            " field.value=" + Json.Serialize(name) + "; field.form.requestSubmit(); return true; })()")) throw new InvalidOperationException("Explorer name dialog");
    }

    private static async Task ExplorerClick(WebView2 view, string selector)
    {
        if (!await Check(view, "(() => { const button=" + Explorer + ".querySelector(" + Json.Serialize(selector) +
            "); if (!button || button.disabled) return false; button.click(); return true; })()")) throw new InvalidOperationException(selector);
    }

    private static async Task Drag(WebView2 view, string target, int dx, int dy)
    {
        // Synthetic pointer events cannot own OS pointer capture. Target all three events at the same handle.
        var script = "((dx, dy) => { const element=" + target + "; const rect=element.getBoundingClientRect();" +
            " const x=rect.left+Math.min(rect.width/2,100), y=rect.top+rect.height/2;" +
            " const emit=(type, clientX, clientY) => element.dispatchEvent(new PointerEvent(type," +
            " {bubbles:true,cancelable:true,pointerId:7001,pointerType:'mouse',isPrimary:true,button:0,clientX,clientY}));" +
            " const capture=element.setPointerCapture; element.setPointerCapture=()=>{};" +
            " try { emit('pointerdown',x,y); emit('pointermove',x+dx,y+dy); emit('pointerup',x+dx,y+dy); }" +
            " finally { element.setPointerCapture=capture; } return true; })(" + Json.Serialize(dx) + "," + Json.Serialize(dy) + ")";
        if (!await Check(view, script)) throw new InvalidOperationException("Could not send window pointer events.");
    }

    private static Task<bool> HasAddress(WebView2 view, string url)
    {
        return Check(view, Browser + ".querySelector(" + Json.Serialize(Address) + ").value === " + Json.Serialize(url) +
            " && !!" + Browser + ".querySelector('[data-browser-engine=webview2]') && !" + Browser +
            ".querySelector('progress[aria-label=\"Memuat halaman\"], [data-browser-engine=webview2] h2')");
    }

    private static async Task TypeAddress(WebView2 view, string url)
    {
        await view.ExecuteScriptAsync("(() => { const input=" + Browser + ".querySelector(" + Json.Serialize(Address) + ");" +
            " Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input," + Json.Serialize(url) + ");" +
            " input.dispatchEvent(new Event('input',{ bubbles:true })); input.form.requestSubmit(); })()");
    }

    private static async Task Click(WebView2 view, string selector)
    {
        if (!await Check(view, "(() => { const button=" + Browser + ".querySelector(" + Json.Serialize(selector) +
            "); if (!button || button.disabled) return false; button.click(); return true; })()")) throw new InvalidOperationException(selector);
    }

    private static async Task ClickText(WebView2 view, string label)
    {
        if (!await Check(view, "(() => { const button=Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === " +
            Json.Serialize(label) + "); if (!button) return false; button.click(); return true; })()")) throw new InvalidOperationException(label);
    }

    private static async Task ClickDocument(WebView2 view, string selector)
    {
        await WaitFor("click " + selector, () => Check(view, "(() => { const button=document.querySelector(" + Json.Serialize(selector) +
            "); if (!button || button.disabled) return false; button.click(); return true; })()"));
    }

    private static async Task<bool> Check(WebView2 view, string script) { return await view.ExecuteScriptAsync(script) == "true"; }

    private static async Task WaitFor(string step, Func<Task<bool>> ready)
    {
        var deadline = DateTime.UtcNow.AddSeconds(20);
        while (DateTime.UtcNow < deadline)
        {
            if (await ready()) return;
            await Task.Delay(100);
        }
        throw new TimeoutException(step);
    }
}
