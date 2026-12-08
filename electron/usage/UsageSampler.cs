using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

// Process names and idle duration only. Never reads window titles or typed text.
class UsageSampler {
    [StructLayout(LayoutKind.Sequential)] struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LASTINPUTINFO info);
    [DllImport("kernel32.dll")] static extern ulong GetTickCount64();
    static string Escape(string value) {
        var result = new System.Text.StringBuilder();
        foreach (char c in value) {
            if (c == '\\' || c == '"') result.Append('\\');
            if (c < 32) result.Append(' '); else result.Append(c);
        }
        return result.ToString();
    }
    static int Main(string[] args) {
        Console.OutputEncoding = new System.Text.UTF8Encoding(false);
        int parentId = 0, samples = 0;
        for (int i = 0; i + 1 < args.Length; i += 2) {
            if (args[i] == "--parent") int.TryParse(args[i + 1], out parentId);
            else if (args[i] == "--samples") int.TryParse(args[i + 1], out samples);
            else return 2;
        }
        if (parentId <= 0) return 2;
        try {
            using (Process parent = Process.GetProcessById(parentId)) {
                var input = new Thread(() => { try { while (Console.In.Read() >= 0) {} } catch {} Environment.Exit(0); });
                input.IsBackground = true; input.Start();
                int count = 0;
                while (!parent.HasExited) {
                    uint pid = 0;
                    IntPtr window = GetForegroundWindow();
                    if (window != IntPtr.Zero) GetWindowThreadProcessId(window, out pid);
                    string name = "";
                    if (pid != 0) try { using (Process p = Process.GetProcessById((int)pid)) name = p.ProcessName; } catch {}
                    var info = new LASTINPUTINFO(); info.cbSize = (uint)Marshal.SizeOf(info);
                    if (!GetLastInputInfo(ref info)) return 3;
                    ulong tick = GetTickCount64();
                    uint idle = unchecked((uint)tick - info.dwTime);
                    Console.WriteLine("{\"pid\":" + pid + ",\"app\":\"" + Escape(name) + "\",\"tick\":" + tick + ",\"idleMs\":" + idle + "}");
                    Console.Out.Flush();
                    if (samples > 0 && ++count >= samples) break;
                    Thread.Sleep(2000);
                }
            }
        } catch { return 1; }
        return 0;
    }
}
