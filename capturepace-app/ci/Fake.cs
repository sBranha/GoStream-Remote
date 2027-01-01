using System; using System.IO; using System.Threading;
class P { static void Main(string[] a) {
  var id = "\"\\\\\\\\?\\\\swd#wpdbusenum#tech\"";
  if (a[0] == "watch") { while (true) { var on = Directory.Exists("X:\\DCIM"); Console.WriteLine("{\"type\":\"devices\",\"devices\":[" + (on ? "{\"id\":" + id + ",\"name\":\"NIKON Z 8\"}" : "") + "]}"); Console.Out.Flush(); Thread.Sleep(100); } }
  if (a[0] == "info") { Console.WriteLine("{\"type\":\"info\",\"name\":\"NIKON Z 8\",\"model\":\"Tech\",\"serial\":\"123895\",\"storages\":[\"" + (File.Exists("X:\\realcam.txt") ? "Removable storage 10001" : "X:") + "\"]}"); return; }
  if (a[0] == "files" && File.Exists("X:\\realcam.txt")) {
    var mode = File.ReadAllText("X:\\realcam.txt").Trim(); int n = File.Exists("C:\\n.txt") ? int.Parse(File.ReadAllText("C:\\n.txt")) + 1 : 1; File.WriteAllText("C:\\n.txt", "" + n); int k = 0;
    foreach (var f in Directory.GetFiles("X:\\DCIM", "*.JPG", SearchOption.AllDirectories)) {
      var name = Path.GetFileName(f); if (mode == "miss" && n == 1 && name == "DSC_0005.JPG") continue; if (mode == "gone" && name == "DSC_0100.JPG") continue;
      if (mode == "quiet" && n == 1 && k++ == 120) { Console.Out.Flush(); Thread.Sleep(600000); }
      Console.WriteLine("{\"type\":\"file\",\"path\":\"" + f.Replace("\\", "\\\\") + "\",\"name\":\"" + name + "\",\"size\":" + new FileInfo(f).Length + ",\"storage\":\"Card 1\",\"date\":\"2026-12-30T10:00:00\"}"); }
    Console.WriteLine("{\"type\":\"done\",\"count\":1}"); return; }
  if (a[0] == "files") { for (int i = 0; i < 100; i++) Console.WriteLine("{\"type\":\"file\",\"path\":\"p" + i + "\",\"name\":\"DSC_" + i + ".JPG\",\"size\":5,\"storage\":\"X:\",\"date\":\"2026-12-30T10:00:00\"}"); Console.Out.Flush(); Thread.Sleep(600000); }
} }
