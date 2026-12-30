using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Ellipse = System.Windows.Shapes.Ellipse;

[assembly: AssemblyTitle("Service Check")]
[assembly: AssemblyProduct("Service Check")]
[assembly: AssemblyDescription("Checks that everything in the booth is on and answering")]
[assembly: AssemblyCompany("Steven Branham")]
[assembly: AssemblyCopyright("Built by Steven Branham, techboothapps.com")]
[assembly: AssemblyVersion("1.2.0.0")]

namespace ServiceCheck
{
    public class MainWindow : Window
    {
        public const string Version = "1.2.0";
        static Brush B(string c) { var b = (Brush)new BrushConverter().ConvertFromString(c); b.Freeze(); return b; }
        static readonly Brush Bg = B("#0F1216"), Panel = B("#171B21"), Line = B("#39404B"), Ink = B("#ECEEF1"), Dim = B("#AAB2BD"), Amber = B("#F2A93B"), AmberInk = B("#1A1204"), Green = B("#1F9A5F"), GreenInk = B("#8FD9B2"), Red = B("#D2343A"), RedBg = B("#3A171A"), RedInk = B("#FFB3B5"), Grey = B("#4A525E");
        const string Look = @"<ResourceDictionary xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml'>
<ControlTemplate x:Key='b' TargetType='ButtonBase'><Border x:Name='r' Background='{TemplateBinding Background}' BorderBrush='{TemplateBinding BorderBrush}' BorderThickness='{TemplateBinding BorderThickness}' CornerRadius='10' Padding='{TemplateBinding Padding}'><ContentPresenter HorizontalAlignment='{TemplateBinding HorizontalContentAlignment}' VerticalAlignment='Center'/></Border>
<ControlTemplate.Triggers><Trigger Property='IsMouseOver' Value='True'><Setter TargetName='r' Property='Opacity' Value='.88'/></Trigger><Trigger Property='IsKeyboardFocused' Value='True'><Setter TargetName='r' Property='BorderBrush' Value='#FFFFFF'/></Trigger><Trigger Property='IsEnabled' Value='False'><Setter TargetName='r' Property='Opacity' Value='.55'/></Trigger></ControlTemplate.Triggers></ControlTemplate>
<ControlTemplate x:Key='t' TargetType='ToggleButton'><Border x:Name='r' Background='#171B21' BorderBrush='#39404B' BorderThickness='2' CornerRadius='10' Padding='14,9'><ContentPresenter HorizontalAlignment='Center' VerticalAlignment='Center'/></Border>
<ControlTemplate.Triggers><Trigger Property='IsChecked' Value='True'><Setter TargetName='r' Property='BorderBrush' Value='#F2A93B'/><Setter TargetName='r' Property='Background' Value='#33291A'/></Trigger><Trigger Property='IsKeyboardFocused' Value='True'><Setter TargetName='r' Property='BorderBrush' Value='#FFFFFF'/></Trigger></ControlTemplate.Triggers></ControlTemplate>
<ControlTemplate x:Key='e' TargetType='Control'><Border x:Name='r' Background='#171B21' BorderBrush='#39404B' BorderThickness='2' CornerRadius='10' Padding='12,9'><ScrollViewer x:Name='PART_ContentHost'/></Border><ControlTemplate.Triggers><Trigger Property='IsKeyboardFocused' Value='True'><Setter TargetName='r' Property='BorderBrush' Value='#F2A93B'/></Trigger></ControlTemplate.Triggers></ControlTemplate>
<Style TargetType='ScrollBar'><Setter Property='Width' Value='14'/><Setter Property='MinWidth' Value='14'/><Setter Property='Template'><Setter.Value><ControlTemplate TargetType='ScrollBar'><Border Background='#0F1216'><Track x:Name='PART_Track' IsDirectionReversed='True'>
<Track.DecreaseRepeatButton><RepeatButton Command='ScrollBar.PageUpCommand' Opacity='0' Focusable='False'/></Track.DecreaseRepeatButton><Track.IncreaseRepeatButton><RepeatButton Command='ScrollBar.PageDownCommand' Opacity='0' Focusable='False'/></Track.IncreaseRepeatButton>
<Track.Thumb><Thumb><Thumb.Template><ControlTemplate TargetType='Thumb'><Border Background='#4A525E' CornerRadius='5' Margin='2'/></ControlTemplate></Thumb.Template></Thumb></Track.Thumb></Track></Border></ControlTemplate></Setter.Value></Setter></Style>
</ResourceDictionary>";
        readonly ResourceDictionary look = (ResourceDictionary)XamlReader.Parse(Look);
        readonly Settings set; readonly Func<Item, Result> ask; List<Result> results = new List<Result>(); DateTime at; bool busy, onMain; int run; int wrong; DateTime lockUntil;
        string warn;

        public MainWindow(Settings s, Func<Item, Result> how)
        {
            set = s; ask = how; Resources.MergedDictionaries.Add(look); Title = "Service Check"; Background = Bg; Foreground = Ink; FontFamily = new FontFamily("Segoe UI"); FontSize = 16; UseLayoutRounding = true;
            Width = 1060; Height = 690; MinWidth = 620; MinHeight = 480; WindowStartupLocation = WindowStartupLocation.CenterScreen;
            MaxHeight = double.PositiveInfinity; var area = SystemParameters.WorkArea; if (area.Width > 0) { Width = Math.Min(Width, area.Width); Height = Math.Min(Height, area.Height); }
            try { Icon = BitmapFrame.Create(Assembly.GetExecutingAssembly().GetManifestResourceStream("icon.ico"), BitmapCreateOptions.None, BitmapCacheOption.OnLoad); } catch (Exception) { }
            KeyDown += (a, e) => { if (e.Key == Key.F5 && onMain) Go(); };
        }

        // ---- small pieces
        static TextBlock T(string s, double size, Brush c, bool bold = false) { return new TextBlock { Text = s, FontSize = size, Foreground = c, FontWeight = bold ? FontWeights.SemiBold : FontWeights.Normal, TextWrapping = TextWrapping.Wrap }; }
        Button Btn(string s, Action act, bool main = false, bool danger = false)
        {
            var b = new Button { Content = s, Template = (ControlTemplate)look["b"], Background = main ? Amber : danger ? Red : Panel, Foreground = main ? AmberInk : Ink, BorderBrush = main ? Amber : danger ? Red : Line, BorderThickness = new Thickness(2), Padding = new Thickness(18, 10, 18, 10), FontSize = 16, FontWeight = FontWeights.SemiBold, Cursor = Cursors.Hand, MinHeight = 46, Margin = new Thickness(0, 0, 10, 10) };
            b.Click += (a, e) => act(); return b;
        }
        ToggleButton Pick(string s, bool on) { return new RadioButton { Content = s, IsChecked = on, Template = (ControlTemplate)look["t"], Foreground = Ink, FontSize = 16, Margin = new Thickness(0, 0, 8, 8), Cursor = Cursors.Hand, MinHeight = 44 }; }
        TextBox Box(string s, int max) { return new TextBox { Text = s, MaxLength = max, Template = (ControlTemplate)look["e"], Foreground = Ink, CaretBrush = Ink, FontSize = 17, MaxWidth = 480, HorizontalAlignment = HorizontalAlignment.Left, Width = 480 }; }
        PasswordBox PinBox() { return new PasswordBox { MaxLength = 8, Template = (ControlTemplate)look["e"], Foreground = Ink, CaretBrush = Ink, FontSize = 22, Width = 220, HorizontalAlignment = HorizontalAlignment.Left, Margin = new Thickness(0, 6, 0, 14) }; }
        static StackPanel Stack(params UIElement[] c) { var s = new StackPanel(); foreach (var x in c) s.Children.Add(x); return s; }
        static WrapPanel Row(params UIElement[] c) { var s = new WrapPanel(); foreach (var x in c) s.Children.Add(x); return s; }
        static T1 At<T1>(T1 e, double l, double t, double r, double b) where T1 : FrameworkElement { e.Margin = new Thickness(l, t, r, b); return e; }
        void Put(UIElement e) { onMain = false; Content = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Content = new Border { Padding = new Thickness(32, 26, 32, 26), Child = e }, Focusable = false }; }
        static UIElement Dot(State s)
        {
            var g = new Grid { Width = 38, Height = 38, VerticalAlignment = VerticalAlignment.Center }; g.Children.Add(new Ellipse { Fill = s == State.Good ? Green : s == State.Bad ? Red : Grey });
            var p = new System.Windows.Shapes.Path { Stroke = Brushes.White, StrokeThickness = 3.4, StrokeStartLineCap = PenLineCap.Round, StrokeEndLineCap = PenLineCap.Round, StrokeLineJoin = PenLineJoin.Round, Data = Geometry.Parse(s == State.Good ? "M11,20 L17,26 L28,13" : s == State.Bad ? "M13,13 L25,25 M25,13 L13,25" : "M12,19 L12.1,19 M19,19 L19.1,19 M26,19 L26.1,19") };
            g.Children.Add(p); return g;
        }

        // ---- the front screen
        public void Home()
        {
            if (!busy && results.Count != set.Items.Count) { Go(); return; }   // no answers for this list yet
            var head = T(busy ? "Checking\u2026" : Words.Head(results), 36, Ink, true); var sub = T(busy ? "Give it a few seconds." : Words.Sub(results, at), 18, Dim);
            bool blank = set.Items.Count == 0; Action gear = () => { if (set.HasPin && set.StayIn) Admin(); else AskPin(); };
            var again = Btn(blank ? "Set it up" : busy ? "Checking\u2026" : "Check again", blank ? gear : Go, true); again.FontSize = 21; again.Padding = new Thickness(30, 15, 30, 15); again.IsEnabled = !busy; again.Margin = new Thickness(20, 0, 0, 0); again.VerticalAlignment = VerticalAlignment.Center;
            var top = new DockPanel { Margin = new Thickness(0, 0, 0, 22) }; DockPanel.SetDock(again, Dock.Right); top.Children.Add(again); top.Children.Add(Stack(head, sub));
            var groups = set.Items.Select(i => i.Group).Distinct().ToList(); double w = ActualWidth > 0 ? ActualWidth : Width; int cols = Math.Max(1, Math.Min(groups.Count, w < 800 ? 2 : groups.Count > 4 || w > 1300 ? 4 : 3)); if (groups.Count == 4 && w < 1300) cols = 2;
            var lists = new Grid(); for (int c = 0; c < cols; c++) lists.ColumnDefinitions.Add(new ColumnDefinition()); for (int r = 0; r <= groups.Count / cols; r++) lists.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            for (int g = 0; g < groups.Count; g++)
            {
                var s = Stack(At(T(groups[g], 16, Dim, true), 0, 0, 0, 10)); s.Margin = new Thickness(g % cols == 0 ? 0 : 10, 0, g % cols == cols - 1 ? 0 : 10, 14); Grid.SetColumn(s, g % cols); Grid.SetRow(s, g / cols);
                for (int n = 0; n < set.Items.Count; n++) if (set.Items[n].Group == groups[g]) s.Children.Add(Tile(set.Items[n], n < results.Count ? results[n] : null));
                lists.Children.Add(s);
            }
            var all = Stack(top, lists); if (!busy) { var f = Fixes(); if (f != null) all.Children.Add(f); }
            var admin = Btn("Admin", gear); admin.HorizontalAlignment = HorizontalAlignment.Right; admin.Margin = new Thickness(0, 14, 0, 0); all.Children.Add(admin);
            Put(all); onMain = true;
        }
        Border Tile(Item i, Result r)
        {
            var st = r == null ? State.Checking : r.State; var words = Stack(T(i.Name, 18, Ink, true), T(r == null ? "Checking\u2026" : r.Text, 15, st == State.Good ? GreenInk : st == State.Bad ? RedInk : Dim)); words.Margin = new Thickness(14, 0, 0, 0); words.VerticalAlignment = VerticalAlignment.Center;
            var d = new DockPanel(); d.Children.Add(Dot(st)); d.Children.Add(words); return new Border { CornerRadius = new CornerRadius(10), Background = st == State.Bad ? RedBg : Panel, Padding = new Thickness(16, 13, 16, 13), Margin = new Thickness(0, 0, 0, 10), Child = d };
        }
        Border Fixes()
        {
            var s = new StackPanel();
            if (Words.OffNetwork(set.Items, results)) { s.Children.Add(T("None of the boards are answering", 20, Ink, true)); s.Children.Add(T("This computer may not be on the church network. Check its own network cable or Wi-Fi first, then press Check again.", 17, Ink)); }
            else for (int n = 0; n < set.Items.Count; n++) if (results[n].State == State.Bad)
                {
                    var i = set.Items[n]; var h = T(i.Name + (results[n].Text == "Not working" ? " isn't working" : results[n].Text == "Something else answered" ? ": something else answered" : " isn't answering"), 20, Ink, true); if (s.Children.Count > 0) h.Margin = new Thickness(0, 12, 0, 0);
                    s.Children.Add(h); s.Children.Add(T(results[n].Fix, 17, Ink));
                }
            return s.Children.Count == 0 ? null : new Border { Background = RedBg, CornerRadius = new CornerRadius(10), Padding = new Thickness(20, 16, 20, 16), Child = s };
        }
        internal void Again() { if (onMain) Go(); }
        double lastW; internal void Resized() { if (onMain && Math.Abs(ActualWidth - lastW) > 30) { lastW = ActualWidth; Home(); } }
        public async void Go()
        {
            int me = ++run; busy = true; var items = set.Items.Select(i => i.Copy()).ToList(); var mine = items.Select(i => (Result)null).ToList(); results = mine; Home();
            var jobs = items.Select((it, n) => Task.Factory.StartNew(() => { Result r; try { r = ask(it); } catch (Exception) { r = new Result { State = State.Bad, Text = "Not answering", Fix = Kinds.Get(it.Kind).Fix }; } return r; }, CancellationToken.None, TaskCreationOptions.LongRunning, TaskScheduler.Default)).ToList();
            var left = jobs.ToList();
            while (left.Count > 0) { var d = await Task.WhenAny(left); left.Remove(d); if (me != run) return; mine[jobs.IndexOf(d)] = d.Result; if (left.Count > 0 && onMain) Home(); }   // the list changed or a newer check started: drop this one
            busy = false; at = DateTime.Now; if (onMain) Home();
        }

        // ---- Admin. Nothing about addresses shows until the PIN is right.
        void AskPin()
        {
            bool first = !set.HasPin; var box = PinBox(); var again = PinBox(); var msg = T("", 16, RedInk);
            Action open = () =>
            {
                if (first)
                {
                    if (!Settings.OkPin(box.Password)) { msg.Text = "Use 4 to 8 numbers."; return; } if (box.Password != again.Password) { msg.Text = "Those two don't match."; return; }
                    set.SetPin(box.Password); set.StayIn = true; if (!Save()) { set.Pin = null; set.StayIn = false; msg.Text = warn; return; } Admin(); return;
                }
                if (DateTime.Now < lockUntil) { msg.Text = "Too many tries. Wait 30 seconds."; return; }
                if (set.IsPin(box.Password)) { wrong = 0; set.StayIn = true; Save(); Admin(); return; }
                if (++wrong >= 5) { wrong = 0; lockUntil = DateTime.Now.AddSeconds(30); } msg.Text = "That's not the PIN."; box.Clear(); box.Focus();
            };
            var s = Stack(T(first ? "Choose an Admin PIN" : "Admin", 32, Ink, true), At(T(first ? "Pick 4 to 8 numbers you'll remember. Only people with it can add, change or remove things." : "Type the Admin PIN. You stay logged in until you press Log out.", 17, Dim), 0, 4, 0, 16), box);
            if (first) { s.Children.Add(T("Type it again", 17, Dim)); s.Children.Add(again); }
            s.Children.Add(Row(Btn(first ? "Save PIN" : "Open Admin", open, true), Btn("Back", Home))); s.Children.Add(msg); Put(s);
            KeyEventHandler k = (a, e) => { if (e.Key == Key.Enter) { if (first && a == box) again.Focus(); else open(); } if (e.Key == Key.Escape) Home(); }; box.KeyDown += k; again.KeyDown += k; box.Loaded += (a, e) => box.Focus();
        }
        bool Save() { try { set.Save(); warn = null; return true; } catch (Exception e) { warn = "That didn't save: " + e.Message; return false; } }
        void Admin() { Admin(null); }
        void Admin(string note)
        {
            var s = Stack(T("Admin", 32, Ink, true), At(T("Add, change or remove what gets checked.", 17, Dim), 0, 4, 0, 16)); if (warn != null) s.Children.Add(At(T(warn, 16, RedInk), 0, 0, 0, 10));
            s.Children.Add(Row(Btn("Add something", () => Edit(null), true), Btn("Change the PIN", NewPin), Btn("Done", Go), Btn("Log out", () => { set.StayIn = false; Save(); Home(); })));
            foreach (var g in set.Items.Select(i => i.Group).Distinct().ToList())
            {
                s.Children.Add(At(T(g, 16, Dim, true), 0, 14, 0, 8)); var mine = set.Items.Where(i => i.Group == g).ToList();
                foreach (var i in mine)
                {
                    var it = i; int spot = mine.IndexOf(i); var btns = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
                    var up = Btn("\u2191", () => Swap(it, mine[spot - 1])); up.IsEnabled = spot > 0; up.ToolTip = "Move up"; var dn = Btn("\u2193", () => Swap(it, mine[spot + 1])); dn.IsEnabled = spot < mine.Count - 1; dn.ToolTip = "Move down";
                    System.Windows.Automation.AutomationProperties.SetName(up, "Move " + it.Name + " up"); System.Windows.Automation.AutomationProperties.SetName(dn, "Move " + it.Name + " down");
                    var grip = T("\u2261", 26, Dim); grip.Cursor = Cursors.SizeNS; grip.Padding = new Thickness(2, 0, 14, 2); grip.VerticalAlignment = VerticalAlignment.Center; grip.ToolTip = "Drag to move"; grip.Background = Brushes.Transparent; System.Windows.Automation.AutomationProperties.SetName(grip, "Drag " + it.Name);
                    foreach (var b in new[] { up, dn, Btn("Change", () => Edit(it)), Btn("Remove", () => Remove(it)) }) { b.Margin = new Thickness(8, 0, 0, 0); btns.Children.Add(b); }
                    var k = Kinds.Get(i.Kind); var d = new DockPanel(); DockPanel.SetDock(btns, Dock.Right); d.Children.Add(btns); DockPanel.SetDock(grip, Dock.Left); d.Children.Add(grip); d.Children.Add(Stack(T(i.Name, 18, Ink, true), T(k.Id == "internet" ? k.Label : i.Address == "" ? "No address yet" : i.Address + (k.Port > 0 && i.Port != k.Port && i.Port > 0 || k.Port == 0 && i.Port > 0 ? ", port " + i.Port : ""), 15, Dim)));
                    var row = new Border { CornerRadius = new CornerRadius(10), Background = Panel, BorderBrush = Panel, BorderThickness = new Thickness(0, 3, 0, 3), Padding = new Thickness(16, 7, 12, 7), Margin = new Thickness(0, 0, 0, 8), Child = d }; Draggable(row, grip, it); s.Children.Add(row);
                }
            }
            var files = Row(Btn("Load a setup file", LoadFile)); if (set.Items.Count > 0) files.Children.Insert(0, Btn("Save my setup", SaveFile));
            s.Children.Add(At(T("Setup file", 16, Dim, true), 0, 18, 0, 6)); s.Children.Add(At(T(said ?? "Set it up once, then load the same list on another computer. The PIN isn't in the file.", 16, said == null ? Dim : GreenInk), 0, 0, 0, 10)); s.Children.Add(files); said = null;
            var upd = T(note ?? (Updater.Ready != null ? "Version " + Updater.Ready + " is ready. It goes on when you close this." : "It updates itself when you close it."), 16, Dim); s.Children.Add(At(T("Updates", 16, Dim, true), 0, 18, 0, 6)); s.Children.Add(At(upd, 0, 0, 0, 10)); Button go = null;
            go = Btn(Updater.Ready != null ? "Put it on now" : "Check for an update", async () =>
            {
                if (Updater.Ready != null) { Updater.Again = true; Close(); return; }
                go.IsEnabled = false; go.Content = "Checking\u2026"; var bad = await Task.Run(() => Updater.Look()); if (Content == null || !go.IsLoaded) return;   // they went somewhere else
                if (bad != null) { go.IsEnabled = true; go.Content = "Check for an update"; upd.Text = bad; } else Admin(Updater.Ready == null ? "You have the newest version." : null);
            });
            s.Children.Add(Row(go)); s.Children.Add(At(T("Service Check " + Version + "\nBuilt by Steven Branham", 15, Dim), 0, 22, 0, 0)); s.Children.Add(Site()); Put(s);
        }
        static TextBlock Site()
        {
            var l = new System.Windows.Documents.Hyperlink(new System.Windows.Documents.Run("techboothapps.com")) { Foreground = Amber, Cursor = Cursors.Hand, ToolTip = "Open the website" };
            l.Click += (a, e) => { try { System.Diagnostics.Process.Start("https://techboothapps.com"); } catch (Exception) { } }; var t = T("", 15, Dim); t.Inlines.Add(l); t.Margin = new Thickness(0, 2, 0, 0); t.HorizontalAlignment = HorizontalAlignment.Left; return t;
        }
        // ---- the list in a file, for the next computer
        string said;
        void SaveFile()
        {
            var f = new Microsoft.Win32.SaveFileDialog { FileName = "Service-Check-setup.json", Filter = "Setup file|*.json", AddExtension = true, DefaultExt = ".json" }; if (f.ShowDialog(this) != true) return;
            try { File.WriteAllText(f.FileName, Settings.ToFile(set.Items)); said = "Saved. Copy that file to the other computer and load it there."; } catch (Exception e) { warn = "That didn't save: " + e.Message; } Admin(); warn = null;
        }
        void LoadFile()
        {
            var f = new Microsoft.Win32.OpenFileDialog { Filter = "Setup file|*.json|Everything|*.*" }; if (f.ShowDialog(this) != true) return; List<Item> l = null; try { if (new FileInfo(f.FileName).Length < 1000000) l = Settings.FromFile(File.ReadAllText(f.FileName)); } catch (Exception) { }
            if (l == null) { warn = "That isn't a Service Check setup file."; Admin(); warn = null; return; }
            if (set.Items.Count == 0) { Take(l); return; }
            Put(Stack(T("Load this setup?", 32, Ink, true), At(T("It has " + l.Count + (l.Count == 1 ? " thing" : " things") + " in it, and takes the place of the list you have now.", 17, Dim), 0, 4, 0, 18), Row(Btn("Load it", () => Take(l), true), Btn("Keep mine", Admin))));
        }
        void Take(List<Item> l) { set.Items = l; Fresh(); if (Save()) said = "Your setup is loaded."; Admin(); }

        // ---- drag a row by its handle to put it somewhere else, in its own list or another one
        void Draggable(Border row, TextBlock grip, Item it)
        {
            grip.MouseLeftButtonDown += (a, e) => { e.Handled = true; row.Opacity = .5; try { DragDrop.DoDragDrop(row, new DataObject("service-check", it), DragDropEffects.Move); } finally { row.Opacity = 1; } };
            row.AllowDrop = true; Func<DragEventArgs, bool> low = e => e.GetPosition(row).Y > row.ActualHeight / 2;
            row.DragOver += (a, e) =>
            {
                e.Handled = true; var x = e.Data.GetData("service-check") as Item; e.Effects = x == null ? DragDropEffects.None : DragDropEffects.Move; if (x == null) return;
                bool under = low(e); row.BorderBrush = new LinearGradientBrush(under ? Panel1 : Amber1, under ? Amber1 : Panel1, 90); if (x == it) row.BorderBrush = Panel;
                var v = Content as ScrollViewer; if (v != null) { double y = e.GetPosition(v).Y; if (y < 70) v.ScrollToVerticalOffset(v.VerticalOffset - 16); else if (y > v.ViewportHeight - 70) v.ScrollToVerticalOffset(v.VerticalOffset + 16); }
            };
            row.DragLeave += (a, e) => row.BorderBrush = Panel;
            row.Drop += (a, e) => { e.Handled = true; row.BorderBrush = Panel; var x = e.Data.GetData("service-check") as Item; bool under = low(e); if (x != null && x != it) Dispatcher.BeginInvoke(new Action(() => MoveTo(x, it, under))); };
        }
        static readonly Color Amber1 = ((SolidColorBrush)Amber).Color, Panel1 = ((SolidColorBrush)Panel).Color;
        void MoveTo(Item x, Item to, bool under) { if (!set.Items.Remove(x)) return; x.Group = to.Group; set.Items.Insert(set.Items.IndexOf(to) + (under ? 1 : 0), x); Fresh(); Save(); Stay(); }
        void Stay() { var v = Content as ScrollViewer; double y = v == null ? 0 : v.VerticalOffset; Admin(); v = (ScrollViewer)Content; v.UpdateLayout(); v.ScrollToVerticalOffset(y); }
        void Swap(Item a, Item b) { int x = set.Items.IndexOf(a), y = set.Items.IndexOf(b); set.Items[x] = b; set.Items[y] = a; Fresh(); Save(); Stay(); }
        void Fresh() { run++; busy = false; results = new List<Result>(); }   // the list changed, so the old answers are no good
        void Remove(Item i)
        {
            Put(Stack(T("Remove " + i.Name + "?", 32, Ink, true), At(T("It won't be checked anymore. You can add it back later.", 17, Dim), 0, 4, 0, 18), Row(Btn("Keep it", Admin), Btn("Yes, remove it", () => { set.Items.Remove(i); Fresh(); Save(); Admin(); }, false, true))));
        }
        void Edit(Item i)
        {
            bool add = i == null; var c = add ? new Item() : i.Copy(); if (!add && Kinds.Get(c.Kind).Id != c.Kind) c.Kind = "ping";   // a new one starts with nothing picked
            var name = Box(c.Name, 40); var group = Box(c.Group, 40); var addr = Box(c.Address, 100); var port = Box(c.Port > 0 ? c.Port.ToString() : "", 5); port.Width = 120; var msg = T("", 16, RedInk);
            var kinds = new WrapPanel(); var groups = new WrapPanel(); var where = Stack(Label("Its network address"), addr, At(T("Like 192.168.1.50. It's in the board's own network settings.", 15, Dim), 0, 4, 0, 0)); var hint = At(T("", 15, Dim), 0, 4, 0, 0); var ports = Stack(Label("Port"), port, hint);
            where.Margin = new Thickness(0, 0, 24, 0); var net2 = Row(where, ports);
            Action show = () => { var k = Kinds.Get(c.Kind); where.Visibility = ports.Visibility = c.Kind == "" || k.Id == "internet" ? Visibility.Collapsed : Visibility.Visible; hint.Text = k.Port > 0 ? "Leave this alone unless you changed it on the device." : "Leave this empty to just see if it's on the network."; };
            foreach (var k in Kinds.All) { var kk = k; var p = Pick(k.Label, k.Id == c.Kind); p.Checked += (a, e) => { c.Kind = kk.Id; port.Text = kk.Port > 0 ? kk.Port.ToString() : ""; if (kk.Id == "internet" && name.Text.Trim() == "") name.Text = "Internet"; show(); }; kinds.Children.Add(p); }
            foreach (var g in set.Items.Count > 0 ? set.Items.Select(x => x.Group).Distinct() : new[] { "Sound", "Video", "Lights", "Computers and internet" }) { var gg = g; var b = Btn(g, () => group.Text = gg); b.Margin = new Thickness(0, 8, 8, 0); groups.Children.Add(b); }
            Action save = () =>
            {
                c.Name = name.Text.Trim(); c.Group = group.Text.Trim(); c.Address = addr.Text.Trim(); int n = 0; bool net = c.Kind != "internet"; if (!net) c.Address = "";
                if (c.Kind == "") { msg.Text = "Pick what it is first."; return; }
                if (c.Name == "") { msg.Text = "Give it a name."; name.Focus(); return; } if (c.Group == "") { msg.Text = "Say which list it goes in, like Sound."; group.Focus(); return; }
                if (net && !Settings.OkAddress(c.Address)) { msg.Text = "That address doesn't look right. It should look like 192.168.1.50."; addr.Focus(); return; }
                if (net && port.Text.Trim() != "" && (!int.TryParse(port.Text.Trim(), out n) || n < 1 || n > 65535)) { msg.Text = "The port should be a number."; port.Focus(); return; }
                c.Port = net ? n : 0; if (net && n == 0) c.Port = Kinds.Get(c.Kind).Port; if (add) set.Items.Add(c); else set.Items[set.Items.IndexOf(i)] = c; Fresh(); Save(); Admin();
            };
            show(); Put(Stack(T(add ? "Add something" : "Change " + i.Name, 32, Ink, true), Label("What is it?"), kinds, Label("Name"), name, Label("Which list?"), group, groups, net2, At(Row(Btn("Save", save, true), Btn("Cancel", Admin)), 0, 22, 0, 0), msg));
        }
        static TextBlock Label(string s) { return At(T(s, 16, Ink, true), 0, 16, 0, 6); }
        void NewPin()
        {
            var a = PinBox(); var b = PinBox(); var msg = T("", 16, RedInk);
            Put(Stack(T("Change the PIN", 32, Ink, true), At(T("New PIN, 4 to 8 numbers", 17, Dim), 0, 10, 0, 0), a, T("Type it again", 17, Dim), b, Row(Btn("Save PIN", () => { if (!Settings.OkPin(a.Password)) msg.Text = "Use 4 to 8 numbers."; else if (a.Password != b.Password) msg.Text = "Those two don't match."; else { set.SetPin(a.Password); Save(); Admin(); } }, true), Btn("Cancel", Admin)), msg));
        }

        // ---- pictures and tests, never used by the person
        internal void Demo(IEnumerable<Result> r) { results = r.ToList(); at = DateTime.Today.AddHours(8).AddMinutes(42); }
        internal void Screen(string n) { if (n == "home") Home(); else if (n == "pin") AskPin(); else if (n == "admin") Admin(); else if (n == "add") Edit(null); else if (n == "change") Edit(set.Items[0]); else if (n == "remove") Remove(set.Items[0]); }
        internal void Shot(string file)
        {
            UpdateLayout(); Dispatcher.Invoke(System.Windows.Threading.DispatcherPriority.ContextIdle, new Action(() => { })); var v = (FrameworkElement)Content; double w = v.ActualWidth, h = v.ActualHeight; var dv = new DrawingVisual();
            using (var d = dv.RenderOpen()) { d.DrawRectangle(Bg, null, new Rect(0, 0, w, h)); d.DrawRectangle(new VisualBrush(v) { Stretch = Stretch.Fill, ViewboxUnits = BrushMappingMode.Absolute, Viewbox = new Rect(0, 0, w, h) }, null, new Rect(0, 0, w, h)); }
            var b = new RenderTargetBitmap((int)(w * 2), (int)(h * 2), 192, 192, PixelFormats.Pbgra32); b.Render(dv); var p = new PngBitmapEncoder(); p.Frames.Add(BitmapFrame.Create(b)); using (var f = File.Create(file)) p.Save(f);
        }
    }

    public static class Program
    {
        [STAThread]
        public static int Main(string[] args)
        {
            System.Net.ServicePointManager.DefaultConnectionLimit = 50;
            if (args.Length == 2 && args[0] == "--json")   // check everything once and write down the answers, no window
            {
                var s = Settings.Load(); var r = s.Items.AsParallel().AsOrdered().WithDegreeOfParallelism(Math.Max(1, Math.Min(60, s.Items.Count))).Select(i => Checker.Check(i)).ToList();
                File.WriteAllText(args[1], new JavaScriptSerializer().Serialize(new { head = Words.Head(r), sub = Words.Sub(r, DateTime.Now), off = Words.OffNetwork(s.Items, r), items = s.Items.Select((i, n) => new { i.Name, State = r[n].State.ToString(), r[n].Text, r[n].Fix }) })); return 0;
            }
            var app = new Application { ShutdownMode = ShutdownMode.OnMainWindowClose };
            if (args.Length == 2 && args[0] == "--shots") return Shots(app, args[1]);
            bool mine; using (var one = new Mutex(true, "ServiceCheck.One", out mine)) using (var wake = new EventWaitHandle(false, EventResetMode.AutoReset, "ServiceCheck.Wake"))
            {
                if (!mine) { wake.Set(); return 0; }   // already open: bring it up and check again
                app.DispatcherUnhandledException += (a, e) => { MessageBox.Show("Something went wrong: " + e.Exception.Message, "Service Check"); e.Handled = true; };
                var w = new MainWindow(Settings.Load(), Checker.Check); var reg = ThreadPool.RegisterWaitForSingleObject(wake, (a, b) => w.Dispatcher.BeginInvoke(new Action(() => { if (w.WindowState == WindowState.Minimized) w.WindowState = WindowState.Normal; w.Activate(); w.Again(); })), null, -1, false);
                w.Loaded += (a, e) => { w.Go(); Task.Run(() => Updater.Look()); }; w.SizeChanged += (a, e) => w.Resized(); app.Run(w); reg.Unregister(null); GC.KeepAlive(one); Updater.Install(); return 0;
            }
        }
        static int Shots(Application app, string dir)
        {
            var s = new Settings { Items = new List<Item> {   // made up, for the pictures
                new Item("Front of house WING", "Sound", "wing", "192.168.1.20"), new Item("Live stream WING", "Sound", "wing", "192.168.1.21"), new Item("In-ears X32", "Sound", "x32", "192.168.1.22"),
                new Item("Live switcher", "Video", "gostream", "192.168.1.23"), new Item("ProPresenter", "Video", "propresenter", "192.168.1.24"), new Item("Camera 1", "Video", "ping", "192.168.1.25"),
                new Item("Light board", "Lights and computers", "ping", "192.168.1.26"), new Item("Stream computer", "Lights and computers", "pc", "192.168.1.27"), new Item("Internet", "Lights and computers", "internet", "") } };
            var w = new MainWindow(s, i => null) { Left = 0, Top = 0, WindowStartupLocation = WindowStartupLocation.Manual, ShowActivated = false }; w.Show(); Func<int[], IEnumerable<Result>> made = bad => s.Items.Select((i, n) => bad.Contains(n) ? new Result { State = State.Bad, Text = i.Kind == "internet" ? "Not working" : "Not answering", Fix = Kinds.Get(i.Kind).Fix } : new Result { State = State.Good, Text = i.Kind == "pc" ? "On" : i.Kind == "ping" ? "On the network" : i.Kind == "v8hd" ? "App is answering" : i.Kind == "internet" ? "Working" : "Answering" }).ToList();
            Action<string, string> pic = (scr, f) => { w.Screen(scr); w.Shot(System.IO.Path.Combine(dir, "shot-" + f + ".png")); };
            w.Demo(made(new int[0])); pic("home", "good"); w.Demo(made(new[] { 3 })); pic("home", "one"); w.Demo(made(new[] { 0, 1, 2, 3, 4, 5 })); pic("home", "off"); w.Demo(made(new[] { 3, 4, 6 })); pic("home", "three");
            w.Width = 640; w.Height = 700; w.Demo(made(new[] { 3 })); pic("home", "small"); w.Width = 1060; w.Height = 690; pic("pin", "pin"); pic("admin", "admin"); ((ScrollViewer)w.Content).ScrollToEnd(); w.Shot(System.IO.Path.Combine(dir, "shot-adminend.png")); pic("add", "add"); pic("change", "change"); pic("remove", "remove"); s.Items.Clear(); w.Demo(new Result[0]); pic("home", "blank"); pic("add", "first");  w.Close(); return 0;
        }
    }
}
