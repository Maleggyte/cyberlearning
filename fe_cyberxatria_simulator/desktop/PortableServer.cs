using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;

internal sealed class PortableServer : IDisposable
{
    private readonly Process child;
    public Uri Address { get; private set; }

    private PortableServer(Process process) { child = process; }

    public static PortableServer Start(string directory)
    {
        var entry = Path.Combine(directory, "portable.cjs");
        var node = Path.Combine(directory, "runtime", "node.exe");
        if (!File.Exists(entry) || !File.Exists(node) || !File.Exists(Path.Combine(directory, "web", "index.html")))
            throw new IOException("Ekstrak seluruh isi ZIP ke satu folder sebelum menjalankan simulator.");
        var startup = new ProcessStartInfo(node, "portable.cjs") {
            WorkingDirectory = directory, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardOutput = true, RedirectStandardInput = true,
        };
        startup.EnvironmentVariables.Remove("NODE_OPTIONS");
        startup.EnvironmentVariables.Remove("NODE_PATH");
        startup.EnvironmentVariables["NODE_ENV"] = "production";
        var child = Process.Start(startup);
        if (child == null) throw new InvalidOperationException("Layanan lokal tidak dapat dijalankan.");
        var instance = new PortableServer(child);
        try
        {
            var startupLine = child.StandardOutput.ReadLineAsync();
            if (!startupLine.Wait(12000)) throw new TimeoutException("Layanan lokal tidak merespons.");
            var response = startupLine.Result;
            int port;
            if (response == null || !response.StartsWith("SAT_PORT=", StringComparison.Ordinal) ||
                !Int32.TryParse(response.Substring(9), NumberStyles.None, CultureInfo.InvariantCulture, out port) || port < 1 || port > 65535)
                throw new InvalidOperationException("Layanan lokal gagal dimulai. Tutup jendela simulator lain jika masih berjalan, lalu coba lagi.");
            instance.Address = new Uri("http://127.0.0.1:" + port + "/");
            return instance;
        }
        catch
        {
            instance.Dispose();
            throw;
        }
    }

    public void Dispose()
    {
        try
        {
            child.StandardInput.Close();
            if (!child.WaitForExit(1500)) child.Kill();
        }
        catch (InvalidOperationException) { }
        catch (IOException) { }
        finally { child.Dispose(); }
    }
}
