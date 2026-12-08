using System;
using System.Collections.Specialized;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

// The result of the shell drop, including Esc and drops on invalid targets,
// is returned by OLE. The shelf retains its snapshots in all cases.
internal static class ShelfExport {
    [DllImport("user32.dll")]
    private static extern short GetAsyncKeyState(int key);

    internal static DataObject FileDropData(string[] paths) {
        if (paths.Length == 0 || paths.Length > 10) throw new ArgumentException("File count");
        var names = new StringCollection();
        foreach (string path in paths) {
            if (!Path.IsPathRooted(path) || !File.Exists(path)) throw new FileNotFoundException();
            names.Add(path);
        }
        var data = new DataObject();
        data.SetFileDropList(names);
        return data;
    }

    internal static DragDropEffects Export(Control source, string[] paths) {
        var data = FileDropData(paths);
        if (GetAsyncKeyState(1) >= 0) return DragDropEffects.None;
        return source.DoDragDrop(data, DragDropEffects.Copy);
    }

    [STAThread]
    private static void Main() {
        Console.InputEncoding = new UTF8Encoding(false);
        Console.OutputEncoding = new UTF8Encoding(false);
        using (var source = new Control()) {
            var handle = source.Handle;
            Console.WriteLine("ready");
            string line;
            while ((line = Console.ReadLine()) != null) {
                try {
                    var encoded = line.Split('|');
                    var paths = Array.ConvertAll(encoded, value => Encoding.UTF8.GetString(Convert.FromBase64String(value)));
                    var effect = Export(source, paths);
                    Console.WriteLine(effect == DragDropEffects.Copy ? "copied" : "cancelled");
                } catch { Console.WriteLine("failed"); }
            }
        }
    }
}
