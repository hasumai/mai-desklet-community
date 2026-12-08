using System;
using System.Text;
using System.Web.Script.Serialization;
using Windows.Media.Control;
using Windows.Foundation;
using System.Threading;

static class MediaSession {
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    static GlobalSystemMediaTransportControlsSessionManager manager;

    static T Result<T>(IAsyncOperation<T> operation) {
        var info = (IAsyncInfo)operation;
        try {
            while (info.Status == AsyncStatus.Started) Thread.Sleep(10);
            return operation.GetResults();
        } finally { info.Close(); }
    }

    static object Execute(string line) {
        if (manager == null)
            manager = Result(GlobalSystemMediaTransportControlsSessionManager.RequestAsync());
        var session = manager.GetCurrentSession();
        if (session == null) return new { state = "empty" };
        var parts = line.Split(' ');
        var source = Convert.ToBase64String(Encoding.UTF8.GetBytes(session.SourceAppUserModelId));
        var info = session.GetPlaybackInfo();
        var controls = info.Controls;
        bool accepted = true;
        if (parts[0] != "read") {
            if (parts.Length != 2 || parts[1] != source) return new { state = "changed" };
            switch (parts[0]) {
                case "play": accepted = controls.IsPlayEnabled && Result(session.TryPlayAsync()); break;
                case "pause": accepted = controls.IsPauseEnabled && Result(session.TryPauseAsync()); break;
                case "next": accepted = controls.IsNextEnabled && Result(session.TrySkipNextAsync()); break;
                case "prev": accepted = controls.IsPreviousEnabled && Result(session.TrySkipPreviousAsync()); break;
                default: return new { state = "unavailable" };
            }
        }
        var media = Result(session.TryGetMediaPropertiesAsync());
        info = session.GetPlaybackInfo();
        controls = info.Controls;
        return new { state = "active", source, title = media.Title, artist = media.Artist, accepted,
            playing = info.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing,
            play = controls.IsPlayEnabled, pause = controls.IsPauseEnabled,
            next = controls.IsNextEnabled, prev = controls.IsPreviousEnabled };
    }

    static void Main() {
        Console.OutputEncoding = new UTF8Encoding(false);
        string line;
        while ((line = Console.ReadLine()) != null) {
            try { Console.WriteLine(Json.Serialize(Execute(line))); }
            catch (Exception) { manager = null; Console.WriteLine("{\"state\":\"unavailable\"}"); }
        }
    }
}
