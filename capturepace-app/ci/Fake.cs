using System; using System.IO; using System.Threading;
class P { static void Main(string[] a) {
  var id = "\"\\\\\\\\?\\\\swd#wpdbusenum#tech\"";
  if (a[0] == "watch") { while (true) { var on = Directory.Exists("X:\\DCIM"); Console.WriteLine("{\"type\":\"devices\",\"devices\":[" + (on ? "{\"id\":" + id + ",\"name\":\"NIKON Z 8\"}" : "") + "]}"); Console.Out.Flush(); Thread.Sleep(100); } }
  if (a[0] == "info") { Console.WriteLine("{\"type\":\"info\",\"name\":\"NIKON Z 8\",\"model\":\"Tech\",\"serial\":\"123895\",\"storages\":[\"" + (File.Exists("X:\\realcam.txt") ? "Removable storage 10001" : "X:") + "\"]}"); return; }
  if (a[0] == "files") { for (int i = 0; i < 100; i++) Console.WriteLine("{\"type\":\"file\",\"path\":\"p" + i + "\",\"name\":\"DSC_" + i + ".JPG\",\"size\":5,\"storage\":\"X:\",\"date\":\"2026-12-30T10:00:00\"}"); Console.Out.Flush(); Thread.Sleep(600000); }
} }
