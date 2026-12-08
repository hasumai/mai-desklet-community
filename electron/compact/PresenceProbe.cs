using System;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;

class PresenceProbe {
    [ComImport, Guid("AA509086-5CA9-4C25-8F95-589D3C07B48A")] class DesktopManager {}
    [ComImport, Guid("A5CD92FF-29BE-454C-8D04-D82879FB3F1B"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IVirtualDesktopManager {
        [PreserveSig] int IsWindowOnCurrentVirtualDesktop(IntPtr hwnd, out int current);
    }
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int L,T,R,B;
        public string Json(){return String.Format("{{\"x\":{0},\"y\":{1},\"width\":{2},\"height\":{3}}}",L,T,Math.Max(1,R-L),Math.Max(1,B-T));}
    }
    [StructLayout(LayoutKind.Sequential)] struct Point { public int X,Y; }
    [StructLayout(LayoutKind.Sequential)] struct MonitorInfo {public int Size; public Rect Monitor, Work; public uint Flags;}
    [StructLayout(LayoutKind.Sequential)] struct ThreadInfo {public int Size, Flags; public IntPtr Active, Focus, Capture, Menu, Move, Caret; public Rect Bounds;}
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr hwnd,int flags);
    [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr monitor,ref MonitorInfo info);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hwnd,out Rect bounds);
    [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread,ref ThreadInfo info);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr hwnd,ref Point point);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint pid);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd,StringBuilder name,int max);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr dpi);
    [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);
    static string Sample(IntPtr island,bool onDesktop) {
        string fullscreen="null",caret="null",window="null",app=""; int state=0;
        try{SHQueryUserNotificationState(out state);}catch(EntryPointNotFoundException){}
        IntPtr fg=GetForegroundWindow(); uint pid, own; uint thread=GetWindowThreadProcessId(fg,out pid);
        GetWindowThreadProcessId(island,out own);
        if(fg!=IntPtr.Zero && pid!=own){
            var cls=new StringBuilder(80);GetClassName(fg,cls,cls.Capacity);
            var name=cls.ToString(); Rect r;var m=new MonitorInfo();m.Size=Marshal.SizeOf(m);
            if(name!="Progman"&&name!="WorkerW"&&name!="Shell_TrayWnd"&&GetWindowRect(fg,out r)&&GetMonitorInfo(MonitorFromWindow(fg,2),ref m)){
                window=r.Json();
                try{using(var process=System.Diagnostics.Process.GetProcessById((int)pid)){app=Convert.ToBase64String(Encoding.UTF8.GetBytes(process.ProcessName));}}catch(System.ComponentModel.Win32Exception){}catch(ArgumentException){}catch(InvalidOperationException){}
                var b=m.Monitor;if(r.L<=b.L&&r.T<=b.T&&r.R>=b.R&&r.B>=b.B)fullscreen=r.Json();
            }
            var i=new ThreadInfo();i.Size=Marshal.SizeOf(i);
            if(thread!=0&&GetGUIThreadInfo(thread,ref i)&&i.Caret!=IntPtr.Zero){
                var a=new Point{X=i.Bounds.L,Y=i.Bounds.T};var b=new Point{X=i.Bounds.R,Y=i.Bounds.B};
                if(ClientToScreen(i.Caret,ref a)&&ClientToScreen(i.Caret,ref b))caret=new Rect{L=a.X,T=a.Y,R=b.X,B=b.Y}.Json();
            }
        }
        return "{\"windowId\":\""+fg.ToInt64().ToString("x")+"\",\"application\":\""+app+"\",\"window\":"+window+",\"presenting\":"+(state==4?"true":"false")+",\"onDesktop\":"+(onDesktop?"true":"false")+",\"fullscreen\":"+fullscreen+",\"caret\":"+caret+"}";
    }
    [MTAThread] static int Main(string[] args){
        long handle;if(args.Length!=1||!long.TryParse(args[0],NumberStyles.HexNumber,CultureInfo.InvariantCulture,out handle))return 1;
        var hwnd=new IntPtr(handle);
        try{SetProcessDpiAwarenessContext(new IntPtr(-4));}catch(EntryPointNotFoundException){}
        IVirtualDesktopManager manager=null;try{manager=(IVirtualDesktopManager)new DesktopManager();}catch(COMException){}
        bool? previous=null;Task<string> line=Task.Run(()=>Console.ReadLine());
        for(;;){
            int active=1;bool current=true;try{if(manager!=null&&manager.IsWindowOnCurrentVirtualDesktop(hwnd,out active)==0)current=active!=0;}catch(COMException){}
            if(current!=previous){Console.WriteLine(current?"present":"away");previous=current;}
            if(!line.Wait(900))continue;
            if(line.Result==null)break;
            if(line.Result=="sample")Console.WriteLine(Sample(hwnd,current));
            line=Task.Run(()=>Console.ReadLine());
        }
        return 0;
    }
}