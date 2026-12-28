// A stand-in program for the test: a loading screen first, then the real window, which then moves itself.
using System; using System.Drawing; using System.Windows.Forms;
class A { [STAThread] static void Main() {
  var name = System.IO.Path.GetFileNameWithoutExtension(Application.ExecutablePath);
  using (var s = new Form { Text = name, FormBorderStyle = FormBorderStyle.None, Size = new Size(200, 100) }) { var t = new Timer { Interval = 1200 }; t.Tick += delegate { t.Stop(); s.Close(); }; t.Start(); s.ShowDialog(); }
  var f = new Form { Text = "Loading - " + name }; var u = new Timer { Interval = 1500 }; u.Tick += delegate { u.Stop(); f.Text = "Events - " + name; f.Bounds = new Rectangle(60, 60, 500, 400); }; u.Start(); Application.Run(f); } }
