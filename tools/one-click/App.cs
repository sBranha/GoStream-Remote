using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("One Click")]
[assembly: AssemblyProduct("One Click")]
[assembly: AssemblyVersion("1.3.0.0")]

namespace OneClick
{
    public class MainForm : Form
    {
        static readonly Color Bg = Color.FromArgb(15, 18, 22), Card = Color.FromArgb(32, 38, 47), Ink = Color.FromArgb(240, 243, 247), Dim = Color.FromArgb(168, 178, 191), Blue = Color.FromArgb(37, 99, 235);
        readonly Button back, save, more, unlock, pick, cancel, yes, no; readonly Label head, msg; readonly CheckedListBox list; List<Win> shown = new List<Win>();
        readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer { Interval = 300 }; bool extras; Runner run; Keeper keep; bool quit; readonly NotifyIcon tray; readonly ToolStripItem trayUnlock;
        public static EventWaitHandle GoNow, ShowNow, QuitNow;

        Button Make(string t, Color c, float size, int h)
        {
            var b = new Button { Text = t, Dock = DockStyle.Fill, Height = h, BackColor = c, ForeColor = Ink, FlatStyle = FlatStyle.Flat, Font = new Font("Segoe UI", size, FontStyle.Bold), Margin = new Padding(0, 0, 0, 10), Cursor = Cursors.Hand };
            b.FlatAppearance.BorderColor = Color.FromArgb(70, 80, 95); return b;
        }
        public MainForm() : this(false) { }
        public MainForm(bool go)
        {
            Text = "One Click"; BackColor = Bg; ForeColor = Ink; Font = new Font("Segoe UI", 11F); AutoScaleDimensions = new SizeF(96F, 96F); AutoScaleMode = AutoScaleMode.Dpi;
            ClientSize = new Size(440, 450); FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false; StartPosition = FormStartPosition.CenterScreen; Padding = new Padding(18);
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch (Exception) { Icon = SystemIcons.Application; }
            back = Make("Open everything", Blue, 17F, 84); save = Make("Save this layout", Card, 13F, 56); pick = Make("Save the ones I ticked", Blue, 13F, 56); cancel = Make("Cancel", Card, 11F, 42); unlock = Make("", Card, 11F, 44); more = Make("Other programs to open", Card, 11F, 44); yes = Make("Yes, lock them", Blue, 14F, 64); no = Make("No, let them move", Card, 13F, 56);
            head = new Label { AutoSize = true, MaximumSize = new Size(400, 0), Margin = new Padding(0, 0, 0, 10) };
            msg = new Label { AutoSize = true, MaximumSize = new Size(400, 0), ForeColor = Dim, Margin = new Padding(0, 2, 0, 0) };
            list = new CheckedListBox { Dock = DockStyle.Fill, Height = 160, BackColor = Card, ForeColor = Ink, BorderStyle = BorderStyle.None, CheckOnClick = true, IntegralHeight = false, HorizontalScrollbar = true, Margin = new Padding(0, 0, 0, 12) };
            var p = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, AutoSize = false }; p.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
            foreach (Control c in new Control[] { head, list, back, save, more, unlock, pick, cancel, yes, no, msg }) { p.RowStyles.Add(new RowStyle(SizeType.AutoSize)); p.Controls.Add(c); }
            Controls.Add(p);
            back.Click += delegate { Go(); }; save.Click += delegate { Choose(); }; cancel.Click += delegate { Home(""); }; more.Click += delegate { ChooseExtras(); }; unlock.Click += delegate { if (keep != null) Unlock(); else { Core.Locks = true; Lock(); Home("Locked in place."); } }; yes.Click += delegate { Answer(true); }; no.Click += delegate { Answer(false); };
            pick.Click += delegate { Keep(); };
            var menu = new ContextMenuStrip(); trayUnlock = menu.Items.Add("Unlock so I can move them", null, delegate { Unlock(); Front(); }); menu.Items.Add("Open everything", null, delegate { Go(); }); menu.Items.Add("One Click", null, delegate { Front(); }); menu.Items.Add("Turn it off", null, delegate { quit = true; Close(); });
            tray = new NotifyIcon { Icon = Icon, Text = "One Click", ContextMenuStrip = menu }; tray.DoubleClick += delegate { Front(); };
            FormClosing += (o, e) => { if (!quit && keep != null && e.CloseReason == CloseReason.UserClosing) { e.Cancel = true; Hide(); } }; FormClosed += delegate { timer.Stop(); tray.Visible = false; tray.Dispose(); };
            timer.Tick += delegate { Tick(); }; Home(""); timer.Start();
            if (go && Core.Load().Count > 0) { Go(); }
            else if (Core.Load().Count > 0 && Core.Locks == null) AskLock();
        }
        void Only(params Control[] on) { foreach (Control c in new Control[] { head, list, back, save, more, unlock, pick, cancel, yes, no, msg }) c.Visible = on.Contains(c); }
        void Home(string t)
        {
            var l = Core.Load(); back.Enabled = l.Count > 0; back.BackColor = l.Count > 0 ? Blue : Card;
            head.Text = l.Count > 0 ? "Saved: " + string.Join(", ", l.Select(s => Short(s.Name))) : "Open your windows and put each one where you want it. Then press Save this layout.";
            unlock.Text = keep != null ? "Unlock so I can move them" : "Lock them in place"; msg.Text = t; Only(new Control[] { head, back, save, msg }.Concat(l.Count > 0 ? new[] { more, unlock } : new Control[0]).ToArray()); if (l.Count > 0) back.Select(); else save.Select();
        }
        static string Short(string t) { return t.Length > 34 ? t.Substring(0, 33).Trim() + "\u2026" : t; }
        public void Choose()
        {
            extras = false;
            shown = Core.Open().Where(w => !Core.Minimized(w)).ToList(); var was = Core.Pair(Core.Load(), shown).Values.Select(w => w.Handle).ToList();
            list.Items.Clear(); foreach (Win w in shown) list.Items.Add(w.Now.Name, was.Contains(w.Handle));
            head.Text = shown.Count > 0 ? "Tick the ones to remember, just as they are now." : "Nothing is open. Open your windows first, and don\u2019t minimize them.";
            pick.Enabled = shown.Count > 0; msg.Text = ""; Only(head, list, pick, cancel, msg);
        }
        public void ChooseExtras()
        {
            extras = true; var open = Core.Open(); var spots = Core.Pair(Core.Load(), open).Values.Select(w => w.Handle).ToList(); var saved = Core.LoadExtras();
            open = open.Where(w => !spots.Contains(w.Handle) && Core.Target(w.Now) != null).ToList(); var was = Core.Pair(saved, open);
            // Ones saved before that aren't open right now stay on the list too
            shown = open.Concat(saved.Where(s => !was.ContainsKey(s)).Select(s => new Win { Now = s })).ToList();
            list.Items.Clear(); foreach (Win w in shown) list.Items.Add(w.Now.Name, w.Handle == IntPtr.Zero || was.Values.Any(x => x.Handle == w.Handle));
            head.Text = shown.Count > 0 ? "Tick the other programs to open. They don\u2019t get a spot and aren\u2019t locked." : "Open the program first, then come back here to tick it."; pick.Enabled = shown.Count > 0;
            msg.Text = shown.Count > 0 ? "Not on the list? Open it, then come back here." : ""; Only(head, list, pick, cancel, msg);
        }
        void KeepExtras()
        {
            var l = list.CheckedIndices.Cast<int>().Select(i => shown[i].Now).ToList();
            try { Core.SaveExtras(l); Home(l.Count > 0 ? "Saved. Open everything also opens: " + string.Join(", ", l.Select(s => Short(s.Name))) + "." : "Saved. No other programs will open."); } catch (Exception e) { msg.Text = "It couldn\u2019t save: " + e.Message; }
        }
        void Keep()
        {
            if (extras) { KeepExtras(); return; }
            var ticked = list.CheckedIndices.Cast<int>().Select(i => shown[i].Handle).ToList(); if (ticked.Count == 0) { msg.Text = "Tick at least one."; return; }
            // Look again, in case something was moved while this list was up
            var l = Core.Open().Where(w => ticked.Contains(w.Handle) && !Core.Minimized(w)).Select(w => w.Now).ToList();
            if (l.Count < ticked.Count) { Choose(); msg.Text = "One of those was closed or minimized. Tick them again."; return; }
            try { Core.Save(l); var x = Core.LoadExtras(); var dup = Core.Pair(x, l.Select((w, i) => new Win { Handle = new IntPtr(i + 1), Now = w }).ToList()); if (dup.Count > 0) Core.SaveExtras(x.Where(e => !dup.ContainsKey(e)).ToList()); Icons(); keep = null; AskLock(); } catch (Exception e) { msg.Text = "It couldn\u2019t save: " + e.Message; }
        }
        void Front() { Show(); WindowState = FormWindowState.Normal; TopMost = true; TopMost = false; Activate(); if (run == null) Home(""); }
        void AskLock() { head.Text = "Do you want to lock them in place?"; msg.Text = "Locked windows go right back if somebody moves or minimizes them. Other programs, like your music, still open and move like always."; Only(head, yes, no, msg); }
        void Answer(bool on)
        {
            try { Core.Locks = on; } catch (Exception e) { msg.Text = "It couldn\u2019t save that: " + e.Message; return; }
            if (on) Lock(); Home((on ? "Saved and locked in place. " : "Saved. ") + "From now on, double-click One Click on the desktop.");
        }
        void Lock() { keep = new Keeper(Core.Load()); tray.Visible = true; trayUnlock.Enabled = true; }
        void Unlock() { keep = null; trayUnlock.Enabled = false; Home("Unlocked. Move them where you want, then press Save this layout. Or press Open everything to put them back."); }
        public void Go()
        {
            var l = Core.Load(); if (l.Count == 0) { Front(); return; }
            keep = null; var x = Core.LoadExtras(); run = new Runner(l, x); head.Text = "Opening " + string.Join(", ", l.Concat(x).Select(s => Short(s.Name))) + "\u2026"; msg.Text = "Give it a moment. They\u2019ll move into place by themselves."; Only(head, msg);
        }
        void Tick()
        {
            if (QuitNow != null && QuitNow.WaitOne(0)) { quit = true; Close(); return; }
            if (GoNow != null && GoNow.WaitOne(0) && run == null) { Go(); }
            if (ShowNow != null && ShowNow.WaitOne(0)) Front();
            if (run == null) { if (keep != null) keep.Step(); return; }
            if (!run.Step()) return; var r = run.Result; run = null; if (Core.Locks == true) Lock(); var t = new List<string>();
            if (r.Missing.Count > 0) t.Add("Couldn\u2019t open: " + string.Join(", ", r.Missing.Select(Short)) + ". Open " + (r.Missing.Count > 1 ? "them" : "it") + " yourself.");
            if (r.Refused.Count > 0) t.Add("Windows wouldn\u2019t let me move: " + string.Join(", ", r.Refused.Select(Short)) + ".");
            // Out of the way, so nobody finds it behind something and presses it again
            if (t.Count == 0) { Home(""); if (keep != null) Hide(); else { quit = true; Close(); } return; }
            if (!Visible) Show(); Home(string.Join("\n", t));
        }
        // The program keeps its own copy, so the one in Downloads can be thrown away
        public static string Kept { get { return Path.Combine(Core.Folder, "One Click.exe"); } }
        public static void Icons()
        {
            string to = Kept, me = Application.ExecutablePath;
            if (!string.Equals(me, to, StringComparison.OrdinalIgnoreCase)) File.Copy(me, to, true);
            dynamic sh = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            foreach (var x in new[] { new[] { Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "One Click.lnk"), "--go" }, new[] { Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "One Click.lnk"), "" } })
            { dynamic k = sh.CreateShortcut(x[0]); k.TargetPath = to; k.Arguments = x[1]; k.WorkingDirectory = Core.Folder; k.Save(); }
        }
    }
    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            bool go = args.Contains("--go"), kept = string.Equals(Application.ExecutablePath, MainForm.Kept, StringComparison.OrdinalIgnoreCase);
            MainForm.GoNow = new EventWaitHandle(false, EventResetMode.AutoReset, "OneClick.Go"); MainForm.ShowNow = new EventWaitHandle(false, EventResetMode.AutoReset, "OneClick.Show"); MainForm.QuitNow = new EventWaitHandle(false, EventResetMode.AutoReset, "OneClick.Quit");
            using (var one = new Mutex(false, "OneClick.One"))
            {
                if (!Get(one, 0))
                {
                    // It's already running: hand it the job. A newly downloaded one takes over instead.
                    if (kept) { (go ? MainForm.GoNow : MainForm.ShowNow).Set(); return; }
                    MainForm.QuitNow.Set(); if (!Get(one, 8000)) return; MainForm.QuitNow.Reset();
                }
                FromOldName();
                if (!kept && Core.Load().Count > 0) for (int i = 0; i < 10; i++) try { MainForm.Icons(); break; } catch (Exception) { Thread.Sleep(300); }
                Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false); Application.Run(new MainForm(go)); one.ReleaseMutex();
            }
        }
        // The first version was called Window Spots. Bring its saved layout over and clear away what it made.
        static void FromOldName()
        {
            try
            {
                string old = Path.Combine(Path.GetDirectoryName(Core.Folder), "Window Spots"), was = Path.Combine(old, "layout.json"); if (!File.Exists(was)) return;
                Directory.CreateDirectory(Core.Folder); if (Core.Load().Count == 0) File.Copy(was, Path.Combine(Core.Folder, "layout.json"), true);
                if (Core.Load().Count == 0) return;
                foreach (string f in new[] { Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Open Everything.lnk"), Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Window Spots.lnk"), was, Path.Combine(old, "Window Spots.exe") }) File.Delete(f);
                Directory.Delete(old);
            }
            catch (Exception) { }
        }
        static bool Get(Mutex m, int ms) { try { return m.WaitOne(ms); } catch (AbandonedMutexException) { return true; } }
    }
}
