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
[assembly: AssemblyDescription("Opens your programs and puts each window in its place")]
[assembly: AssemblyCompany("Steven Branham")]
[assembly: AssemblyCopyright("Built by Steven Branham, techboothapps.com")]
[assembly: AssemblyVersion("1.4.0.0")]

namespace OneClick
{
    public class MainForm : Form
    {
        static readonly Color Bg = Color.FromArgb(15, 18, 22), Card = Color.FromArgb(32, 38, 47), Ink = Color.FromArgb(240, 243, 247), Dim = Color.FromArgb(168, 178, 191), Blue = Color.FromArgb(37, 99, 235);
        readonly Button back, save, more, unlock, pick, cancel, yes, no; readonly Label head, msg; readonly CheckedListBox list; List<Win> shown = new List<Win>();
        readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer { Interval = 300 }; bool extras, quiet; Runner run; Keeper keep; bool quit; readonly NotifyIcon tray; readonly ToolStripItem trayUnlock;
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
            ClientSize = new Size(440, 480); FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false; StartPosition = FormStartPosition.CenterScreen; Padding = new Padding(18);
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch (Exception) { Icon = SystemIcons.Application; }
            back = Make("Open everything", Blue, 17F, 84); save = Make("Save this layout", Card, 13F, 56); pick = Make("Save the ones I ticked", Blue, 13F, 56); cancel = Make("Cancel", Card, 11F, 42); unlock = Make("", Card, 11F, 44); more = Make("Other programs to open", Card, 11F, 44); yes = Make("Yes, lock them", Blue, 14F, 64); no = Make("No, let them move", Card, 13F, 56);
            head = new Label { AutoSize = true, MaximumSize = new Size(400, 0), Margin = new Padding(0, 0, 0, 10) };
            msg = new Label { AutoSize = true, MaximumSize = new Size(400, 0), ForeColor = Dim, Margin = new Padding(0, 2, 0, 0) };
            list = new CheckedListBox { Dock = DockStyle.Fill, Height = 160, BackColor = Card, ForeColor = Ink, BorderStyle = BorderStyle.None, CheckOnClick = true, IntegralHeight = false, HorizontalScrollbar = true, Margin = new Padding(0, 0, 0, 12) };
            var p = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, AutoSize = false }; p.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
            foreach (Control c in new Control[] { head, list, back, save, more, unlock, pick, cancel, yes, no, msg }) { p.RowStyles.Add(new RowStyle(SizeType.AutoSize)); p.Controls.Add(c); }
            var by = new LinkLabel { Text = "Built by Steven Branham  \u00b7  techboothapps.com", Dock = DockStyle.Bottom, Height = 24, TextAlign = ContentAlignment.BottomCenter, Font = new Font("Segoe UI", 9F), ForeColor = Dim, LinkColor = Dim, ActiveLinkColor = Ink, LinkBehavior = LinkBehavior.HoverUnderline };
            by.LinkArea = new LinkArea(by.Text.IndexOf("techbooth"), 17); by.LinkClicked += delegate { try { System.Diagnostics.Process.Start("https://techboothapps.com"); } catch (Exception) { } };
            Controls.Add(p); Controls.Add(by);
            back.Click += delegate { Go(); }; save.Click += delegate { Choose(); }; cancel.Click += delegate { Home(""); }; more.Click += delegate { ChooseExtras(); }; unlock.Click += delegate { if (keep != null) Unlock(); else { Core.Locks = true; Lock(); Home("Locked in place."); } }; yes.Click += delegate { Answer(true); }; no.Click += delegate { Answer(false); };
            pick.Click += delegate { Keep(); };
            var menu = new ContextMenuStrip(); trayUnlock = menu.Items.Add("Unlock so I can move them", null, delegate { Unlock(); Front(); }); menu.Items.Add("Open everything", null, delegate { Go(); }); menu.Items.Add("One Click", null, delegate { Front(); }); menu.Items.Add("Turn it off", null, delegate { Leave(); });
            tray = new NotifyIcon { Icon = Icon, Text = "One Click", ContextMenuStrip = menu }; tray.DoubleClick += delegate { Front(); };
            FormClosing += (o, e) => { if (!quit && keep != null && e.CloseReason == CloseReason.UserClosing) { e.Cancel = true; Hide(); } }; FormClosed += delegate { timer.Stop(); tray.Visible = false; tray.Dispose(); };
            timer.Tick += delegate { Tick(); }; Home(""); timer.Start();
            if (go && Core.Load().Count > 0) { quiet = true; Go(); }
            else if (Core.Load().Count > 0 && Core.Locks == null) AskLock();
        }
        // Started from the desktop icon: no window at all, unless something needs saying
        protected override void SetVisibleCore(bool v) { if (quiet) { if (!IsHandleCreated) CreateHandle(); v = false; } base.SetVisibleCore(v); }
        void Leave() { quit = true; timer.Stop(); tray.Visible = false; Close(); Application.ExitThread(); }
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
            try { Core.Save(l); var x = Core.LoadExtras(); var dup = Core.Pair(x, l.Select((w, i) => new Win { Handle = new IntPtr(i + 1), Now = w }).ToList()); if (dup.Count > 0) Core.SaveExtras(x.Where(e => !dup.ContainsKey(e)).ToList()); keep = null; AskLock(); } catch (Exception e) { msg.Text = "It couldn\u2019t save: " + e.Message; }
        }
        void Front() { quiet = false; Show(); WindowState = FormWindowState.Normal; TopMost = true; TopMost = false; Activate(); if (run == null) Home(""); }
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
            keep = null; var x = Core.LoadExtras(); run = new Runner(l, x); head.Text = "Opening " + string.Join(", ", l.Concat(x).Select(s => Short(s.Name))) + "\u2026"; msg.Text = "Give it a moment. They\u2019ll move into place by themselves."; Only(head, msg); tray.Visible = true; Hide();
        }
        void Tick()
        {
            if (QuitNow != null && QuitNow.WaitOne(0)) { Leave(); return; }
            if (GoNow != null && GoNow.WaitOne(0) && run == null) { Go(); }
            if (ShowNow != null && ShowNow.WaitOne(0)) Front();
            if (run == null) { if (keep != null) keep.Step(); return; }
            if (!run.Step()) return; var r = run.Result; run = null; if (Core.Locks == true) Lock(); var t = new List<string>();
            if (r.Missing.Count > 0) t.Add("Couldn\u2019t open: " + string.Join(", ", r.Missing.Select(Short)) + ". Open " + (r.Missing.Count > 1 ? "them" : "it") + " yourself.");
            if (r.Refused.Count > 0) t.Add("Windows wouldn\u2019t let me move: " + string.Join(", ", r.Refused.Select(Short)) + ".");
            // Out of the way, so nobody finds it behind something and presses it again
            if (t.Count == 0) { Home(""); if (keep != null) Hide(); else { Leave(); } return; }
            Front(); Home(string.Join("\n", t));
        }
    }
    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            bool go = args.Contains("--go");
            MainForm.GoNow = new EventWaitHandle(false, EventResetMode.AutoReset, "OneClick.Go"); MainForm.ShowNow = new EventWaitHandle(false, EventResetMode.AutoReset, "OneClick.Show"); MainForm.QuitNow = new EventWaitHandle(false, EventResetMode.AutoReset, "OneClick.Quit");
            using (var one = new Mutex(false, "OneClick.One"))
            {
                if (args.Contains("--quit")) { if (Get(one, 0)) { one.ReleaseMutex(); return; } MainForm.QuitNow.Set(); if (Get(one, 8000)) one.ReleaseMutex(); return; }   // the installer, before it updates
                if (!Get(one, 0)) { (go ? MainForm.GoNow : MainForm.ShowNow).Set(); return; }   // already running: hand it the job
                FromOldName(); Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false); Application.Run(new MainForm(go)); one.ReleaseMutex();
            }
        }
        // The first version was called Window Spots. Bring its saved layout over.
        static void FromOldName()
        {
            try { string was = Path.Combine(Path.GetDirectoryName(Core.Folder), "Window Spots", "layout.json"); if (!File.Exists(was) || Core.Load().Count > 0) return; Directory.CreateDirectory(Core.Folder); File.Copy(was, Path.Combine(Core.Folder, "layout.json"), true); }
            catch (Exception) { }
        }
        static bool Get(Mutex m, int ms) { try { return m.WaitOne(ms); } catch (AbandonedMutexException) { return true; } }
    }
}
