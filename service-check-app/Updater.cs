// Looks on techboothapps.com for a newer Service Check and has it ready. It goes on after the window is closed, so it's never in the way before service.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

namespace ServiceCheck
{
    public static class Updater
    {
        static readonly string Test = Environment.GetEnvironmentVariable("SERVICE_CHECK_FEED"), Feed = Test ?? "https://techboothapps.com/updates/", Files = Test ?? "https://techboothapps.com/get/gostream/service-check-v@/"; static readonly object one = new object();
        public static volatile string Ready; static string file; public static bool Again;
        const string Odd = "The update page didn't answer right. Try again later.";
        class Said : Exception { public Said(string m) : base(m) { } }
        static byte[] Get(string at, int most)
        {
            ServicePointManager.SecurityProtocol |= (SecurityProtocolType)3072; var q = (HttpWebRequest)WebRequest.Create(at); q.MaximumAutomaticRedirections = 5;   // the site sends downloads on to GitHub
            q.UserAgent = "Service Check";  q.Timeout = q.ReadWriteTimeout = 60000;
            HttpWebResponse r; try { r = (HttpWebResponse)q.GetResponse(); } catch (WebException e) { if (e.Response != null) { e.Response.Dispose(); throw new Said(Odd); } throw new Said("Couldn't reach techboothapps.com. See if the internet is working."); }
            using (r) using (var s = r.GetResponseStream()) using (var m = new MemoryStream()) { if (r.StatusCode != HttpStatusCode.OK || Test == null && r.ResponseUri.Scheme != "https") throw new Said(Odd); var b = new byte[65536]; int n; while ((n = s.Read(b, 0, b.Length)) > 0) { m.Write(b, 0, n); if (m.Length > most) throw new Said(Odd); } return m.ToArray(); }
        }
        /// Null when it went fine, or the words for what went wrong
        public static string Look()
        {
            lock (one) try
                {
                    var j = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(Get(Feed + "service-check.json", 65536))); object o; var v = j.TryGetValue("version", out o) ? o as string : null; System.Version there;
                    if (v == null || !Regex.IsMatch(v, @"^\d{1,4}(\.\d{1,4}){1,3}$") || !System.Version.TryParse(v, out there)) return Odd;
                    var dir = Path.Combine(Settings.Folder, "update"); if (there <= new System.Version(MainWindow.Version)) { Ready = null; try { if (Directory.Exists(dir)) Directory.Delete(dir, true); } catch (Exception) { } return null; }
                    if (Ready == v && File.Exists(file)) return null;
                    var f = (Dictionary<string, object>)((Dictionary<string, object>)j["files"])["win"]; var at = (string)f["at"]; if (!Regex.IsMatch(at, "^[A-Za-z0-9.-]{1,80}$")) return Odd;
                    var b = Get(Files.Replace("@", v) + at, 60 << 20); using (var h = SHA256.Create()) if (string.Concat(h.ComputeHash(b).Select(x => x.ToString("x2"))) != (string)f["sha256"]) return "The update didn't come through right, so it was thrown away. Try again later.";
                    Directory.CreateDirectory(dir); var to = Path.Combine(dir, "Service-Check-Setup-" + v + ".exe"); File.WriteAllBytes(to, b); file = to; Ready = v; return null;
                }
                catch (Said e) { return e.Message; }
                catch (Exception) { return Odd; }
        }
        /// After the window is gone. Nothing shows. Again: open the new one right after.
        public static void Install()
        {
            if (Ready == null || file == null || !File.Exists(file)) return;
            try { Process.Start(new ProcessStartInfo(file, "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART" + (Again ? " /RELAUNCH=1" : "")) { UseShellExecute = false }); } catch (Exception) { }
        }
    }
}
