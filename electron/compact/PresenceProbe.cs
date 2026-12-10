using System;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Threading;
using System.Windows.Forms;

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
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr hwnd,uint cmd);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr hwnd);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr hwnd,int index);
    [DllImport("user32.dll")] static extern int GetWindowRgn(IntPtr hwnd,IntPtr region);
    [DllImport("gdi32.dll")] static extern IntPtr CreateRectRgn(int l,int t,int r,int b);
    [DllImport("gdi32.dll")] static extern int CombineRgn(IntPtr dest,IntPtr a,IntPtr b,int mode);
    [DllImport("gdi32.dll")] static extern int OffsetRgn(IntPtr region,int x,int y);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr obj);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr hwnd,int attr,out int value,int size);
    [DllImport("dwmapi.dll",EntryPoint="DwmGetWindowAttribute")] static extern int GetCaptionButtons(IntPtr hwnd,int attr,out Rect value,int size);
    // Subtract only visible, opaque windows above our HWND. The inset avoids DWM shadows.
    static bool Covered(IntPtr hwnd) {
        Rect b;if(hwnd==IntPtr.Zero||!IsWindowVisible(hwnd)||!GetWindowRect(hwnd,out b))return false;
        var remaining=CreateRectRgn(b.L,b.T,b.R,b.B);
        try {
            var other=hwnd;
            for(int i=0;i<256 && (other=GetWindow(other,3))!=IntPtr.Zero;i++){
                int cloaked;Rect r;
                if(!IsWindowVisible(other)||IsIconic(other)||(GetWindowLong(other,-20)&0x80000)!=0||
                   DwmGetWindowAttribute(other,14,out cloaked,4)==0 && cloaked!=0||!GetWindowRect(other,out r))continue;
                if(r.R<=b.L||r.L>=b.R||r.B<=b.T||r.T>=b.B)continue;
                var cover=CreateRectRgn(r.L+8,r.T+8,r.R-8,r.B-8);
                try{
                    var shape=CreateRectRgn(0,0,0,0);
                    try{if(GetWindowRgn(other,shape)>0){OffsetRgn(shape,r.L,r.T);CombineRgn(cover,cover,shape,1);}}
                    finally{DeleteObject(shape);}
                    if(CombineRgn(remaining,remaining,cover,4)==1)return true;
                }finally{DeleteObject(cover);}
            }
        }finally{DeleteObject(remaining);}
        return false;
    }
    static bool Current(IVirtualDesktopManager manager,IntPtr hwnd){
        int active=1;try{return manager==null||hwnd==IntPtr.Zero||manager.IsWindowOnCurrentVirtualDesktop(hwnd,out active)!=0||active!=0;}catch(COMException){return true;}
    }
    static string Sample(IntPtr island,bool onDesktop,IntPtr pet,IVirtualDesktopManager manager) {
        string fullscreen="null",caret="null",window="null",caption="null",app=""; int state=0;
        try{SHQueryUserNotificationState(out state);}catch(EntryPointNotFoundException){}
        IntPtr fg=GetForegroundWindow(); uint pid, own; uint thread=GetWindowThreadProcessId(fg,out pid);
        GetWindowThreadProcessId(island,out own);
        if(fg!=IntPtr.Zero && pid!=own){
            var cls=new StringBuilder(80);GetClassName(fg,cls,cls.Capacity);
            var name=cls.ToString(); Rect r;var m=new MonitorInfo();m.Size=Marshal.SizeOf(m);
            if(name!="Progman"&&name!="WorkerW"&&name!="Shell_TrayWnd"&&GetWindowRect(fg,out r)&&GetMonitorInfo(MonitorFromWindow(fg,2),ref m)){
                window=r.Json();
                if(IsZoomed(fg)){
                    Rect buttons;
                    if(GetCaptionButtons(fg,5,out buttons,Marshal.SizeOf(typeof(Rect)))==0 && buttons.R>buttons.L && buttons.B>buttons.T){
                        buttons.L+=r.L;buttons.R+=r.L;buttons.T+=r.T;buttons.B+=r.T;caption=buttons.Json();
                    }
                }
                try{using(var process=System.Diagnostics.Process.GetProcessById((int)pid)){app=Convert.ToBase64String(Encoding.UTF8.GetBytes(process.ProcessName));}}catch(System.ComponentModel.Win32Exception){}catch(ArgumentException){}catch(InvalidOperationException){}
                var b=m.Monitor;if(r.L<=b.L&&r.T<=b.T&&r.R>=b.R&&r.B>=b.B)fullscreen=r.Json();
            }
            var i=new ThreadInfo();i.Size=Marshal.SizeOf(i);
            if(thread!=0&&GetGUIThreadInfo(thread,ref i)&&i.Caret!=IntPtr.Zero){
                var a=new Point{X=i.Bounds.L,Y=i.Bounds.T};var b=new Point{X=i.Bounds.R,Y=i.Bounds.B};
                if(ClientToScreen(i.Caret,ref a)&&ClientToScreen(i.Caret,ref b))caret=new Rect{L=a.X,T=a.Y,R=b.X,B=b.Y}.Json();
            }
        }
        return "{\"islandCovered\":"+(Covered(island)?"true":"false")+",\"petCovered\":"+(Covered(pet)?"true":"false")+",\"petDesktop\":"+(Current(manager,pet)?"true":"false")+",\"maximized\":"+(fg!=IntPtr.Zero&&IsZoomed(fg)?"true":"false")+",\"caption\":"+caption+",\"windowId\":\""+fg.ToInt64().ToString("x")+"\",\"application\":\""+app+"\",\"window\":"+window+",\"presenting\":"+(state==4?"true":"false")+",\"onDesktop\":"+(onDesktop?"true":"false")+",\"fullscreen\":"+fullscreen+",\"caret\":"+caret+"}";
    }
    sealed class SessionWindow : NativeWindow {
        [DllImport("wtsapi32.dll")] static extern bool WTSRegisterSessionNotification(IntPtr hwnd,int flags);
        [DllImport("wtsapi32.dll")] static extern bool WTSUnRegisterSessionNotification(IntPtr hwnd);
        protected override void WndProc(ref Message message) {
            if(message.Msg==0x02B1) {
                int change=message.WParam.ToInt32();
                if(change==1 || change==3)Console.WriteLine("transport:up");
                if(change==2 || change==4)Console.WriteLine("transport:down");
            }
            base.WndProc(ref message);
        }
        public void Listen() {
            CreateHandle(new CreateParams { Parent=new IntPtr(-3) });
            bool registered=WTSRegisterSessionNotification(Handle,0);
            try { if(registered)Application.Run(); }
            finally { if(registered)WTSUnRegisterSessionNotification(Handle);DestroyHandle(); }
        }
    }
    [MTAThread] static int Main(string[] args){
        long handle;if(args.Length!=1||!long.TryParse(args[0],NumberStyles.HexNumber,CultureInfo.InvariantCulture,out handle))return 1;
        var hwnd=new IntPtr(handle);
        try{SetProcessDpiAwarenessContext(new IntPtr(-4));}catch(EntryPointNotFoundException){}
        var events=new Thread(()=>new SessionWindow().Listen());events.IsBackground=true;events.SetApartmentState(ApartmentState.STA);events.Start();
        IVirtualDesktopManager manager=null;try{manager=(IVirtualDesktopManager)new DesktopManager();}catch(COMException){}
        bool? previous=null;Task<string> line=Task.Run(()=>Console.ReadLine());
        for(;;){
            int active=1;bool current=true;try{if(manager!=null&&manager.IsWindowOnCurrentVirtualDesktop(hwnd,out active)==0)current=active!=0;}catch(COMException){}
            if(current!=previous){Console.WriteLine(current?"present":"away");previous=current;}
            if(!line.Wait(900))continue;
            if(line.Result==null)break;
            if(line.Result.StartsWith("sample",StringComparison.Ordinal)){
                long peer=0;if(line.Result.StartsWith("sample ",StringComparison.Ordinal))long.TryParse(line.Result.Substring(7),NumberStyles.HexNumber,CultureInfo.InvariantCulture,out peer);
                Console.WriteLine(Sample(hwnd,current,new IntPtr(peer),manager));
            }
            line=Task.Run(()=>Console.ReadLine());
        }
        return 0;
    }
}