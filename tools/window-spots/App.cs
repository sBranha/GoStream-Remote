using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Window Spots")]
[assembly: AssemblyProduct("Window Spots")]
[assembly: AssemblyVersion("1.0.0.0")]

namespace WindowSpots
{
    public class MainForm : Form
    {
        static readonly Color Bg = Color.FromArgb(15, 18, 22), Card = Color.FromArgb(32, 38, 47), Ink = Color.FromArgb(240, 243, 247), Dim = Color.FromArgb(168, 178, 191), Blue = Color.FromArgb(37, 99, 235);
        readonly Button back, save, pick, cancel; readonly Label head, msg; readonly CheckedListBox list; List<Win> shown = new List<Win>();
        readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer { Interval = 300 }; Runner run; bool closeAfter;

        Button Make(string t, Color c, float size, int h)
        {
            var b = new Button { Text = t, Dock = DockStyle.Fill, Height = h, BackColor = c, ForeColor = Ink, FlatStyle = FlatStyle.Flat, Font = new Font("Segoe UI", size, FontStyle.Bold), Margin = new Padding(0, 0, 0, 10), Cursor = Cursors.Hand };
            b.FlatAppearance.BorderColor = Color.FromArgb(70, 80, 95); return b;
        }
        public MainForm() : this(false) { }
        public MainForm(bool go)
        {
            Text = "Window Spots"; BackColor = Bg; ForeColor = Ink; Font = new Font("Segoe UI", 11F); AutoScaleDimensions = new SizeF(96F, 96F); AutoScaleMode = AutoScaleMode.Dpi;
            ClientSize = new Size(440, 340); FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false; StartPosition = FormStartPosition.CenterScreen; Padding = new Padding(18);
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch (Exception) { }
            back = Make("Open everything", Blue, 17F, 84); save = Make("Save this layout", Card, 13F, 56); pick = Make("Save the ones I ticked", Blue, 13F, 56); cancel = Make("Cancel", Card, 11F, 42);
            head = new Label { AutoSize = true, MaximumSize = new Size(400, 0), Margin = new Padding(0, 0, 0, 10) };
            msg = new Label { AutoSize = true, MaximumSize = new Size(400, 0), ForeColor = Dim, Margin = new Padding(0, 2, 0, 0) };
            list = new CheckedListBox { Dock = DockStyle.Fill, Height = 190, BackColor = Card, ForeColor = Ink, BorderStyle = BorderStyle.None, CheckOnClick = true, IntegralHeight = false, HorizontalScrollbar = true, Margin = new Padding(0, 0, 0, 12) };
            var p = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, AutoSize = false }; p.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
            foreach (Control c in new Control[] { head, list, back, save, pick, cancel, msg }) { p.RowStyles.Add(new RowStyle(SizeType.AutoSize)); p.Controls.Add(c); }
            Controls.Add(p);
            back.Click += delegate { Go(); }; save.Click += delegate { Choose(); }; cancel.Click += delegate { Home(""); };
            pick.Click += delegate { Keep(); };
            timer.Tick += delegate { Tick(); }; Home("");
            if (go && Core.Load().Count > 0) { closeAfter = true; Go(); }
        }
        void Show(params Control[] on) { foreach (Control c in new Control[] { head, list, back, save, pick, cancel, msg }) c.Visible = on.Contains(c); }
        void Home(string t)
        {
            var l = Core.Load(); back.Enabled = l.Count > 0; back.BackColor = l.Count > 0 ? Blue : Card;
            head.Text = l.Count > 0 ? "Saved: " + string.Join(", ", l.Select(s => Short(s.Name))) : "Open your windows and put each one where you want it. Then press Save this layout.";
            msg.Text = t; Show(head, back, save, msg); if (l.Count > 0) back.Select(); else save.Select();
        }
        static string Short(string t) { return t.Length > 34 ? t.Substring(0, 33).Trim() + "\u2026" : t; }
        public void Choose()
        {
            shown = Core.Open().Where(w => !Core.Minimized(w)).ToList(); var was = Core.Pair(Core.Load(), shown).Values.Select(w => w.Handle).ToList();
            list.Items.Clear(); foreach (Win w in shown) list.Items.Add(w.Now.Name, was.Contains(w.Handle));
            head.Text = shown.Count > 0 ? "Tick the ones to remember, just as they are now." : "Nothing is open. Open your windows first, and don\u2019t minimize them.";
            pick.Enabled = shown.Count > 0; msg.Text = ""; Show(head, list, pick, cancel, msg);
        }
        void Keep()
        {
            var ticked = list.CheckedIndices.Cast<int>().Select(i => shown[i].Handle).ToList(); if (ticked.Count == 0) { msg.Text = "Tick at least one."; return; }
            // Look again, in case something was moved while this list was up
            var l = Core.Open().Where(w => ticked.Contains(w.Handle) && !Core.Minimized(w)).Select(w => w.Now).ToList();
            if (l.Count < ticked.Count) { Choose(); msg.Text = "One of those was closed or minimized. Tick them again."; return; }
            try { Core.Save(l); Icons(); Home("Saved. From now on, double-click Open Everything on the desktop."); } catch (Exception e) { msg.Text = "It couldn\u2019t save: " + e.Message; }
        }
        public void Go()
        {
            var l = Core.Load(); run = new Runner(l); head.Text = "Opening " + string.Join(", ", l.Select(s => Short(s.Name))) + "\u2026"; msg.Text = "Give it a moment. They\u2019ll move into place by themselves."; Show(head, msg); timer.Start();
        }
        void Tick()
        {
            if (!run.Step()) return; timer.Stop(); var r = run.Result; var t = new List<string>();
            if (r.Missing.Count > 0) t.Add("Couldn\u2019t open: " + string.Join(", ", r.Missing.Select(Short)) + ". Open " + (r.Missing.Count > 1 ? "them" : "it") + " yourself, then press Open everything.");
            if (r.Refused.Count > 0) t.Add("Windows wouldn\u2019t let me move: " + string.Join(", ", r.Refused.Select(Short)) + ".");
            if (t.Count == 0 && closeAfter) { Close(); return; }
            closeAfter = false; Home(t.Count > 0 ? string.Join("\n", t) : "Done. Everything\u2019s where you had it."); Activate();
        }
        // The program keeps its own copy, so the one in Downloads can be thrown away
        static void Icons()
        {
            string to = Path.Combine(Core.Folder, "Window Spots.exe"), me = Application.ExecutablePath;
            if (!string.Equals(me, to, StringComparison.OrdinalIgnoreCase)) File.Copy(me, to, true);
            dynamic sh = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            foreach (var x in new[] { new[] { Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Open Everything.lnk"), "--go" }, new[] { Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Window Spots.lnk"), "" } })
            { dynamic k = sh.CreateShortcut(x[0]); k.TargetPath = to; k.Arguments = x[1]; k.WorkingDirectory = Core.Folder; k.Save(); }
        }
    }
    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            bool first; using (new Mutex(true, "WindowSpots.One", out first))
            {
                if (!first) return;
                Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false); Application.Run(new MainForm(args.Contains("--go")));
            }
        }
    }
}
