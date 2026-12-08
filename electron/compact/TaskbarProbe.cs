using System;
using System.Globalization;
using System.Runtime.InteropServices;

class TaskbarProbe {
     [StructLayout(LayoutKind.Sequential)] struct Rect { public int Left, Top, Right, Bottom; }
     [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr context);
     [StructLayout(LayoutKind.Sequential)] struct MonitorInfo { public int Size; public Rect Monitor, Work; public uint Flags; }
     [StructLayout(LayoutKind.Sequential)] struct AppBarData {
         public uint Size; public IntPtr Window; public uint Callback, Edge; public Rect Monitor; public IntPtr Param;
     }
     [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint flags);
     [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr monitor, ref MonitorInfo info);
     [DllImport("shell32.dll")] static extern UIntPtr SHAppBarMessage(uint message, ref AppBarData data);
     static int ReportAutoHideBars(IntPtr hwnd) {
         var info=new MonitorInfo(); info.Size=Marshal.SizeOf(typeof(MonitorInfo));
         if (!GetMonitorInfo(MonitorFromWindow(hwnd,0),ref info)) return 1;
         int edges=0;
         var data=new AppBarData(); data.Size=(uint)Marshal.SizeOf(typeof(AppBarData)); data.Monitor=info.Monitor;
         for(uint edge=0;edge<4;edge++) {
             data.Edge=edge;
             if (SHAppBarMessage(11,ref data)!=UIntPtr.Zero) edges |= 1<<(int)edge;
         }
         Console.WriteLine(edges); return 0;
     }
     static int Main(string[] args) {
         ulong handle;
         if(args.Length!=1 || !ulong.TryParse(args[0],NumberStyles.HexNumber,CultureInfo.InvariantCulture,out handle)) return 1;
         try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch(EntryPointNotFoundException) {}
         return ReportAutoHideBars(new IntPtr(unchecked((long)handle)));
     }
}
