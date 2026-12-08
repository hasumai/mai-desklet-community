using System.Runtime.InteropServices;
using System.Threading;

class ShortcutGesture {
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    static int Main() {
        // Sample only for an explicitly activated shortcut. No cursor positions are read.
        while ((GetAsyncKeyState(1) | GetAsyncKeyState(2)) < 0) {
            if (GetAsyncKeyState(0x1b) < 0) return 2;
            Thread.Sleep(12);
        }
        return GetAsyncKeyState(0x1b) < 0 ? 2 : 0;
    }
}
