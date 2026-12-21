// Runs outside the directory being replaced. Never elevates or modifies user data.
// Compatible with the .NET Framework shipped with Windows 10/11.
using System;
using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;
using System.Threading;
using Microsoft.Win32;

class ForjaUpdate {
    const string Uninstall = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\Forja";
    static readonly string Cache = AppDomain.CurrentDomain.BaseDirectory;
    static string Hash(Stream input) {
        using (var sha = SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(input)).Replace("-", "").ToLowerInvariant();
    }

    // Leave unknown files and junctions alone, even inside a previous installation.
    static void Clean(string root) {
        try {
            if (!Directory.Exists(root) || (File.GetAttributes(root) & FileAttributes.ReparsePoint) != 0) return;
            var inventory = Path.Combine(root, "forja-files.txt");
            foreach (var file in File.ReadAllLines(inventory)) {
                if (file.Length == 0 || file.Contains("..") || file.Contains(":") || Path.IsPathRooted(file)) continue;
                var path = Path.Combine(root, file);
                var parent = Path.GetDirectoryName(path);
                bool safe = true;
                while (parent != root) {
                    if (parent == null || !Directory.Exists(parent) ||
                        (File.GetAttributes(parent) & FileAttributes.ReparsePoint) != 0) { safe = false; break; }
                    parent = Path.GetDirectoryName(parent);
                }
                if (!safe) continue;
                if (File.Exists(path)) File.Delete(path);
                else if (Directory.Exists(path) && (File.GetAttributes(path) & FileAttributes.ReparsePoint) == 0)
                    try { Directory.Delete(path); } catch (IOException) {}
            }
            File.Delete(inventory);
            Directory.Delete(root);
        } catch { /* Unrecognized files remain available for manual recovery. */ }
    }

    static void Move(string from, string to) {
        for (int i = 0; ; i++) {
            try { Directory.Move(from, to); return; }
            catch (IOException) { if (i >= 24) throw; }
            catch (UnauthorizedAccessException) { if (i >= 24) throw; }
            Thread.Sleep(250);
        }
    }
    static Process Start(string file, string args, string cwd) {
        return Process.Start(new ProcessStartInfo(file, args) {
            WorkingDirectory = cwd, UseShellExecute = false
        });
    }
    static void Register(string root, string version) {
        using (var key = Registry.CurrentUser.OpenSubKey(Uninstall, true)) {
            if (key != null && String.Equals(key.GetValue("InstallLocation") as string, root,
                                            StringComparison.OrdinalIgnoreCase))
                key.SetValue("DisplayVersion", version);
        }
    }
    static int Main(string[] args) {
        if (args.Length != 5) return 2;
        string root = Path.GetFullPath(args[1]), version = args[2], hash = args[3];
        bool restart = args[4] == "restart";
        string exe = Path.Combine(root, "Forja.exe"), marker = "forja-installed.txt";
        string stage = root + ".stage-" + Guid.NewGuid().ToString("N");
        string old = root + ".previous-" + Guid.NewGuid().ToString("N");
        string setup = Path.Combine(Cache, "Forja-Windows-x64.exe");
        string profile = "--user-data-dir=\"" + Directory.GetParent(Cache.TrimEnd('\\')).FullName + "\"";
        bool swapped = false;
        try {
            if ((File.GetAttributes(root) & FileAttributes.ReparsePoint) != 0) return 3;
            string previous = File.ReadAllText(Path.Combine(root, marker)).Trim();
            if (!File.Exists(exe) || previous == version) return 4;
            try {
                using (var parent = Process.GetProcessById(Int32.Parse(args[0]))) {
                    if (!parent.WaitForExit(60000)) return 5;
                }
            } catch (ArgumentException) { /* Parent already exited. */ }
            // Hold the verified file open without write/delete sharing through execution.
            using (var input = new FileStream(setup, FileMode.Open, FileAccess.Read, FileShare.Read)) {
                if (Hash(input) != hash) throw new InvalidDataException();
                Directory.CreateDirectory(stage);
                using (var install = Start(setup, "/S /ForjaStage /D=" + stage, Cache)) {
                    install.WaitForExit();
                    if (install.ExitCode != 0) throw new InvalidDataException();
                }
            }
            if (File.ReadAllText(Path.Combine(stage, marker)).Trim() != version ||
                !File.Exists(Path.Combine(stage, "Forja.exe")) ||
                !File.Exists(Path.Combine(stage, "resources", "app", "main.mjs")) ||
                !File.Exists(Path.Combine(stage, "Desinstalar.exe"))) throw new InvalidDataException();
            Move(root, old);
            try {
                Move(stage, root);
                swapped = true;
                Register(root, version);
                if (restart) {
                    using (var app = Start(exe, profile, root)) {
                        if (app.WaitForExit(6000) && app.ExitCode != 0) throw new InvalidOperationException();
                    }
                }
            } catch {
                if (swapped) Move(root, stage);
                Move(old, root);
                swapped = false;
                Register(root, previous);
                throw;
            }
            Clean(old);
            return 0;
        } catch {
            if (restart && !swapped && File.Exists(exe)) {
                try { Start(exe, profile, root).Dispose(); } catch {}
            }
            return 1;
        } finally { Clean(stage); }
    }
}
