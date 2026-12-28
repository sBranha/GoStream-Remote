// Finding windows, remembering where they are, and putting them back. No screens here, so the test can use it.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace OneClick
{
    public class Spot
    {
        public string Name { get; set; }      // what the person sees: the window's title when it was saved
        public string Program { get; set; }   // chrome, Pickup Caller, ApplicationFrameHost (Windows' own apps like Camera)
        public string AppId { get; set; }     // Windows' own id for the app, when it has one
        public string Class { get; set; }
        public int X { get; set; }
        public int Y { get; set; }
        public int W { get; set; }
        public int H { get; set; }
        public bool Max { get; set; }
        public string Path { get; set; }      // the program's file, to open it again
    }

    public class Win
    {
        public IntPtr Handle;
        public Spot Now;
    }

    public class Result
    {
        public List<string> Moved = new List<string>();
        public List<string> Missing = new List<string>();
        public List<string> Refused = new List<string>();
    }

    public static class Core
    {
        delegate bool EnumProc(IntPtr h, IntPtr l);
        [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
        [StructLayout(LayoutKind.Sequential, Pack = 4)] struct PKEY { public Guid Id; public uint Pid; }
        [StructLayout(LayoutKind.Sequential)] struct PROPVARIANT { public ushort Vt; public ushort A, B, C; public IntPtr P; public IntPtr P2; }
        [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IPropertyStore
        {
            [PreserveSig] int GetCount(out uint n);
            [PreserveSig] int GetAt(uint i, out PKEY k);
            [PreserveSig] int GetValue(ref PKEY k, out PROPVARIANT v);
        }
        [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
        [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
        [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
        [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
        [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
        [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint c);
        [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
        [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
        [DllImport("user32.dll", SetLastError = true)] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int t, uint f);
        [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
        [StructLayout(LayoutKind.Sequential)] struct GUITHREADINFO { public int Size, Flags; public IntPtr Active, Focus, Capture, Menu, MoveSize, Caret; public RECT CaretAt; }
        [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread, ref GUITHREADINFO i);
        [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint a, bool i, uint pid);
        [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, uint f, StringBuilder s, ref int n);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern int GetApplicationUserModelId(IntPtr h, ref int n, StringBuilder s);
        [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);
        [DllImport("shell32.dll")] static extern int SHGetPropertyStoreForWindow(IntPtr h, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out IPropertyStore s);
        [DllImport("ole32.dll")] static extern int PropVariantClear(ref PROPVARIANT v);

        public static string Folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "One Click");
        static string FilePath { get { return Path.Combine(Folder, "layout.json"); } }

        static string AppIdOf(IntPtr h)
        {
            Guid iid = new Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"); IPropertyStore s;
            try
            {
                if (SHGetPropertyStoreForWindow(h, ref iid, out s) != 0 || s == null) return "";
                PKEY k = new PKEY(); k.Id = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"); k.Pid = 5; PROPVARIANT v;
                if (s.GetValue(ref k, out v) != 0) return "";
                string t = v.Vt == 31 ? Marshal.PtrToStringUni(v.P) : ""; PropVariantClear(ref v); Marshal.ReleaseComObject(s);
                return t ?? "";
            }
            catch (Exception) { return ""; }
        }

        // The program's file, and Windows' id for it if it came from the Microsoft Store
        static void ProgramOf(uint pid, out string path, out string id)
        {
            path = ""; id = ""; IntPtr p = OpenProcess(0x1000, false, pid); if (p == IntPtr.Zero) return;
            try
            {
                var s = new StringBuilder(1024); int n = 1024; if (QueryFullProcessImageName(p, 0, s, ref n)) path = s.ToString();
                var a = new StringBuilder(300); int m = 300; if (GetApplicationUserModelId(p, ref m, a) == 0) id = a.ToString();
            }
            finally { CloseHandle(p); }
        }

        /// <summary>The windows a person would say are open, front one first.</summary>
        public static List<Win> Open()
        {
            var l = new List<Win>(); uint me = (uint)Process.GetCurrentProcess().Id;
            EnumWindows(delegate(IntPtr h, IntPtr x)
            {
                if (!IsWindowVisible(h) || GetWindow(h, 4) != IntPtr.Zero || (GetWindowLong(h, -20) & 0x80) != 0) return true;
                int cloaked; if (DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0) return true;
                var t = new StringBuilder(400); GetWindowText(h, t, 400); if (t.ToString().Trim().Length == 0) return true;
                uint pid; GetWindowThreadProcessId(h, out pid); if (pid == me) return true;
                var c = new StringBuilder(260); GetClassName(h, c, 260); if (c.ToString() == "Progman") return true;
                string prog = ""; try { prog = Process.GetProcessById((int)pid).ProcessName; } catch (Exception) { return true; }
                RECT r; GetWindowRect(h, out r); string path, store; ProgramOf(pid, out path, out store); string id = AppIdOf(h); if (id == "") id = store;
                l.Add(new Win { Handle = h, Now = new Spot { Name = t.ToString().Trim(), Program = prog, Class = c.ToString(), AppId = id, Path = path, X = r.L, Y = r.T, W = r.R - r.L, H = r.B - r.T, Max = IsZoomed(h) } });
                return true;
            }, IntPtr.Zero);
            return l;
        }
        public static bool Minimized(Win w) { return IsIconic(w.Handle); }

        // How sure we are that this open window is the saved one. 0 = it isn't.
        static int Match(Spot s, Spot w)
        {
            if (!string.Equals(s.Program, w.Program, StringComparison.OrdinalIgnoreCase)) return 0;
            bool sameTitle = string.Equals(s.Name, w.Name, StringComparison.OrdinalIgnoreCase);
            bool ids = !string.IsNullOrEmpty(s.AppId) && !string.IsNullOrEmpty(w.AppId);
            // Camera, Settings and the rest share one program, and a web app shares Chrome's: only the id or the title tells them apart
            if (ids && s.AppId != w.AppId) return 0;
            if (string.Equals(s.Program, "ApplicationFrameHost", StringComparison.OrdinalIgnoreCase) && !ids && !sameTitle) return 0;
            int n = 10; if (ids) n += 30; if (sameTitle) n += 50; if (s.Class == w.Class) n += 5;
            var a = Words(s.Name); var b = Words(w.Name); return n + Math.Min(30, 10 * a.Intersect(b).Count());
        }
        static IEnumerable<string> Words(string t)
        {
            return t.ToLowerInvariant().Split(" -|:,.()[]\u2013\u2014".ToCharArray(), StringSplitOptions.RemoveEmptyEntries).Where(x => x.Length > 2 && x != "google" && x != "chrome" && x != "microsoft" && x != "edge").Distinct();
        }

        /// <summary>Which open window is each saved one. Best matches are taken first, and no window is used twice.</summary>
        public static Dictionary<Spot, Win> Pair(List<Spot> spots, List<Win> open)
        {
            var d = new Dictionary<Spot, Win>(); var used = new HashSet<IntPtr>();
            var all = from s in spots from w in open let n = Match(s, w.Now) where n > 0 orderby n descending select new { s, w };
            foreach (var p in all.ToList()) if (!d.ContainsKey(p.s) && used.Add(p.w.Handle)) d[p.s] = p.w;
            return d;
        }

        /// <summary>If the spot isn't on any screen that's plugged in now, bring it onto the main one.</summary>
        public static Rectangle OnScreen(Rectangle r)
        {
            foreach (Screen s in Screen.AllScreens) { var i = Rectangle.Intersect(s.WorkingArea, r); if (i.Width >= Math.Min(100, r.Width) && i.Height >= Math.Min(60, r.Height)) return r; }
            var a = Screen.PrimaryScreen.WorkingArea; int w = Math.Min(r.Width, a.Width), h = Math.Min(r.Height, a.Height);
            return new Rectangle(a.X + (a.Width - w) / 2, a.Y + (a.Height - h) / 2, w, h);
        }

        static bool Near(IntPtr h, Rectangle r) { RECT n; GetWindowRect(h, out n); return Math.Abs(n.L - r.X) <= 3 && Math.Abs(n.T - r.Y) <= 3 && Math.Abs(n.R - r.Right) <= 3 && Math.Abs(n.B - r.Bottom) <= 3; }

        public static bool There(Win w, Spot s)
        {
            if (IsIconic(w.Handle)) return false;
            return s.Max ? IsZoomed(w.Handle) : !IsZoomed(w.Handle) && Near(w.Handle, OnScreen(new Rectangle(s.X, s.Y, s.W, s.H)));
        }
        /// <summary>Put one window in its spot. False if Windows won't allow it.</summary>
        public static bool Place(Win w, Spot s)
        {
            var r = OnScreen(new Rectangle(s.X, s.Y, s.W, s.H));
            if (IsIconic(w.Handle)) ShowWindow(w.Handle, 9);
            if (IsZoomed(w.Handle) && !s.Max) ShowWindow(w.Handle, 9);
            if (s.Max && IsZoomed(w.Handle)) return SetWindowPos(w.Handle, IntPtr.Zero, 0, 0, 0, 0, 0x43);   // only bring it to the front
            // Twice: going to a screen with another zoom level makes a window resize itself on the way
            for (int i = 0; i < 2; i++) { if (!SetWindowPos(w.Handle, IntPtr.Zero, r.X, r.Y, r.Width, r.Height, 0x40)) return false; if (Near(w.Handle, r)) break; }
            if (s.Max) ShowWindow(w.Handle, 3);
            return true;
        }

        /// <summary>Behind everything else, so it doesn't cover the ones with a spot. The taskbar brings it up.</summary>
        public static void Behind(Win w) { SetWindowPos(w.Handle, new IntPtr(1), 0, 0, 0, 0, 0x13); }
        public static bool Alive(IntPtr h) { return IsWindow(h) && IsWindowVisible(h); }
/// <summary>Is somebody dragging or resizing a window right now? Windows keeps track of that itself.</summary>
        public static bool Dragging { get { var i = new GUITHREADINFO(); i.Size = Marshal.SizeOf(i); return GetGUIThreadInfo(0, ref i) && (i.Flags & 2) != 0; } }
        public static Rectangle Where(IntPtr h) { RECT r; GetWindowRect(h, out r); return Rectangle.FromLTRB(r.L, r.T, r.R, r.B); }
        /// <summary>Put it back without bringing it to the front or taking over the keyboard.</summary>
        public static void Nudge(Win w, Spot s)
        {
            if (IsIconic(w.Handle)) ShowWindow(w.Handle, 4);
            if (s.Max) { if (!IsZoomed(w.Handle)) ShowWindow(w.Handle, 3); return; }
            if (IsZoomed(w.Handle)) ShowWindow(w.Handle, 4);
            if (IsZoomed(w.Handle)) ShowWindow(w.Handle, 9);
            var r = OnScreen(new Rectangle(s.X, s.Y, s.W, s.H)); for (int i = 0; i < 2 && !Near(w.Handle, r); i++) SetWindowPos(w.Handle, IntPtr.Zero, r.X, r.Y, r.Width, r.Height, 0x14);
        }

        /// <summary>What to run to open this one: an app id Windows knows, or the program's file. Null if there's nothing to go on.</summary>
        public static string Target(Spot s)
        {
            string id = s.AppId ?? "";
            if (id.Contains("!") || id.Contains("_crx_")) return @"shell:AppsFolder\" + id;   // from the Store, or a website installed as an app
            string p = s.Path ?? ""; if (p == "") return null;
            // Some programs keep each version in its own folder (app-1.2.3) and a starter one folder up, so an update moves the file
            string dir = Path.GetDirectoryName(p), file = Path.GetFileName(p);
            if (Path.GetFileName(dir).StartsWith("app-", StringComparison.OrdinalIgnoreCase))
            {
                string up = Path.GetDirectoryName(dir), starter = Path.Combine(up, file); if (File.Exists(starter)) return starter;
                if (!File.Exists(p) && Directory.Exists(up)) { var d = new DirectoryInfo(up).GetDirectories("app-*").Where(x => File.Exists(Path.Combine(x.FullName, file))).OrderByDescending(x => x.LastWriteTimeUtc).FirstOrDefault(); if (d != null) return Path.Combine(d.FullName, file); }
            }
            return File.Exists(p) ? p : null;
        }
        public static bool Launch(string target)
        {
            try
            {
                if (target.StartsWith("shell:")) Process.Start("explorer.exe", target);
                else Process.Start(new ProcessStartInfo(target) { UseShellExecute = true, WorkingDirectory = Path.GetDirectoryName(target) });
                return true;
            }
            catch (Exception) { return false; }
        }

        /// <summary>Other programs to open. They have no spot and are never locked.</summary>
        public static List<Spot> LoadExtras() { return Read(Path.Combine(Folder, "extras.json")); }
        public static void SaveExtras(List<Spot> l) { Write(Path.Combine(Folder, "extras.json"), l); }
        public static List<Spot> Load() { return Read(FilePath); }
        public static void Save(List<Spot> l) { Write(FilePath, l); }
        static List<Spot> Read(string path)
        {
            try { return new JavaScriptSerializer().Deserialize<List<Spot>>(File.ReadAllText(path)) ?? new List<Spot>(); }
            catch (Exception) { return new List<Spot>(); }
        }
        /// <summary>Lock them in place? Null until somebody has answered.</summary>
        public static bool? Locks
        {
            get { try { return File.ReadAllText(Path.Combine(Folder, "lock.txt")).Trim() == "yes"; } catch (Exception) { return null; } }
            set { Directory.CreateDirectory(Folder); File.WriteAllText(Path.Combine(Folder, "lock.txt"), value == true ? "yes" : "no"); }
        }
        static void Write(string path, List<Spot> l)
        {
            Directory.CreateDirectory(Folder); string t = path + ".new"; File.WriteAllText(t, new JavaScriptSerializer().Serialize(l));
            if (File.Exists(path)) File.Delete(path); File.Move(t, path);
        }
    }

    /// <summary>Opens what isn't open and keeps each window in its spot until it settles. Call Step a few times a second.</summary>
    public class Runner
    {
        class Job { public Spot Spot; public IntPtr Handle; public DateTime Found, Still; public bool Done, Refused, Extra, Ours; }
        readonly List<Job> jobs; readonly DateTime start = DateTime.UtcNow; public int Patience = 60; bool opened;
        public Runner(List<Spot> spots, List<Spot> extras) { jobs = spots.Select(s => new Job { Spot = s }).Concat(extras.Select(s => new Job { Spot = s, Extra = true })).ToList(); }
        /// <summary>True when there's nothing left to do.</summary>
        public bool Step()
        {
            var now = DateTime.UtcNow; var pairs = Core.Pair(jobs.Select(j => j.Spot).ToList(), Core.Open());
            foreach (Job j in jobs)
            {
                if (j.Done) continue; Win w;
                if (!pairs.TryGetValue(j.Spot, out w)) { j.Handle = IntPtr.Zero; continue; }
                if (j.Extra)
                {
                    if (!j.Ours) { j.Handle = w.Handle; j.Done = true; continue; }   // it was already open: leave it alone
                    if (j.Handle != w.Handle) { j.Handle = w.Handle; j.Found = now; }
                    Core.Behind(w); if ((now - j.Found).TotalSeconds > 3) j.Done = true; continue;
                }
                // A new window, or the real one after a loading screen
                if (j.Handle != w.Handle) { j.Handle = w.Handle; j.Found = j.Still = now; if (!Core.Place(w, j.Spot)) { j.Refused = j.Done = true; } continue; }
                // Some programs move themselves once they finish loading. It counts when it has stayed put a while.
                if (!Core.There(w, j.Spot)) { j.Still = now; Core.Place(w, j.Spot); }
                if ((now - j.Still).TotalSeconds > 3 || (now - j.Found).TotalSeconds > 15) j.Done = true;
            }
            if (!opened) { opened = true; foreach (Job j in jobs) j.Ours = j.Handle == IntPtr.Zero; foreach (string t in jobs.Where(j => j.Handle == IntPtr.Zero).Select(j => Core.Target(j.Spot)).Where(t => t != null).Distinct().ToList()) Core.Launch(t); }
            return jobs.All(j => j.Done) || (now - start).TotalSeconds > Patience;
        }
        public Result Result { get { var r = new Result(); foreach (Job j in jobs) (j.Refused ? r.Refused : j.Handle != IntPtr.Zero ? r.Moved : r.Missing).Add(j.Spot.Name); return r; } }
    }

    /// <summary>The lock. Call Step a few times a second: a window that was moved, resized, minimized or maximized goes back.</summary>
    public class Keeper
    {
        readonly List<Spot> spots; Dictionary<Spot, Win> pairs = new Dictionary<Spot, Win>(); readonly Dictionary<IntPtr, Rectangle> settled = new Dictionary<IntPtr, Rectangle>(); DateTime looked;
        public Keeper(List<Spot> s) { spots = s; }
        public void Step()
        {
            if (Core.Dragging) return;   // let go first, or it fights the drag
            // Look for new windows now and then, for a program that was closed and opened again
            if ((DateTime.UtcNow - looked).TotalSeconds > 2 || pairs.Values.Any(w => !Core.Alive(w.Handle))) { looked = DateTime.UtcNow; pairs = Core.Pair(spots, Core.Open()); }
            foreach (var p in pairs)
            {
                Rectangle r; if (!Core.Alive(p.Value.Handle) || Core.There(p.Value, p.Key)) continue;
                // One that can't be exactly the saved size is left where it ended up, not pushed forever
                if (!Core.Minimized(p.Value) && settled.TryGetValue(p.Value.Handle, out r) && r == Core.Where(p.Value.Handle)) continue;
                Core.Nudge(p.Value, p.Key); settled[p.Value.Handle] = Core.Where(p.Value.Handle);
            }
        }
    }
}
