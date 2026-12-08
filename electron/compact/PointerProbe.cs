using System;
 using System.Globalization;
 using System.Runtime.InteropServices;
 using System.Threading;
 
 // Only report pointer samples in the narrow strip around our own window.
 // Closing the parent pipe also terminates the background sampling thread.
 class PointerProbe {
     [StructLayout(LayoutKind.Sequential)] struct Point { public int X, Y; }
     [StructLayout(LayoutKind.Sequential)] struct Rect { public int Left, Top, Right, Bottom; }
     [DllImport("user32.dll")] static extern bool GetCursorPos(out Point point);
     [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hwnd, out Rect rect);
     [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
     [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr context);
     static volatile int generation;
     static readonly AutoResetEvent changed = new AutoResetEvent(false);
     static void Sample(IntPtr hwnd) {
         int lastGeneration = 0;
         bool wasNear = false;
         int lastX=0,lastY=0,lastButton=0,lastAlt=0,stableTicks=0;
         while (true) {
             int current = generation;
             if (current == 0) { changed.WaitOne(); continue; }
             Rect r; Point p;
             if (!GetWindowRect(hwnd, out r) || r.Right <= r.Left) { Environment.Exit(1); return; }
             if (!GetCursorPos(out p)) {
                 if(wasNear || lastGeneration!=current)Console.WriteLine("{0} out",current);
                 wasNear=false;lastGeneration=current;changed.WaitOne(100);continue;
             }
             double factor = 270.0 / (r.Right-r.Left);
             int x = (int)Math.Round((p.X-r.Left)*factor), y = (int)Math.Round((p.Y-r.Top)*factor);
             bool near = x >= -60 && x <= 330 && y >= -8 && y <= 130;
             if (near) {
                 int down = (GetAsyncKeyState(1) | GetAsyncKeyState(2)) < 0 ? 1 : 0;
                 int alt = GetAsyncKeyState(0x12) < 0 ? 1 : 0;
                 bool moved = !wasNear || current!=lastGeneration || x!=lastX || y!=lastY || down!=lastButton || alt!=lastAlt;
                 stableTicks=moved?0:Math.Min(30,stableTicks+1);
                 if (moved || stableTicks==6 || stableTicks==24)
                     Console.WriteLine("{0} {1} {2} {3} {4}", current, x, y, down, alt);
                 lastX=x;lastY=y;lastButton=down;lastAlt=alt;
             } else if (wasNear || current != lastGeneration) Console.WriteLine("{0} out", current);
             wasNear = near; lastGeneration = current;
             changed.WaitOne(near ? 15 : 40);
         }
     }
     static int Main(string[] args) {
         ulong handle;
         if (args.Length != 1 || !ulong.TryParse(args[0], NumberStyles.HexNumber, CultureInfo.InvariantCulture, out handle)) return 1;
         try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch (EntryPointNotFoundException) {}
         var thread = new Thread(delegate() { Sample(new IntPtr(unchecked((long)handle))); });
         thread.IsBackground = true; thread.Start();
         string line;
         while ((line=Console.ReadLine()) != null) {
             int n;
             if (int.TryParse(line,out n)) { generation=n; changed.Set(); }
         }
         return 0;
     }
 }
 