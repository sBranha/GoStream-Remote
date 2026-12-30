// What Service Check knows and how it asks. It only ever asks. It never changes anything on a board.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace ServiceCheck
{
    public class Item
    {
        public string Name { get; set; } public string Group { get; set; } public string Kind { get; set; } public string Address { get; set; } public int Port { get; set; }
        public Item() { Name = Group = Kind = Address = ""; }
        public Item(string name, string group, string kind, string address) { Name = name; Group = group; Kind = kind; Address = address; Port = Kinds.Get(kind).Port; }
        public Item Copy() { return new Item { Name = Name, Group = Group, Kind = Kind, Address = Address, Port = Port }; }
    }
    public enum State { Checking, Good, Bad, NotSet }
    public class Result { public State State; public string Text = "", Fix = ""; }

    public class Kind
    {
        public string Id, Label, Fix; public int Port; public bool Local = true;
        public Kind(string id, string label, int port, string fix) { Id = id; Label = label; Port = port; Fix = fix; }
    }
    public static class Kinds
    {
        const string Usual = "See if it's turned on, then check its network cable.";
        public static readonly Kind[] All = {
            new Kind("wing", "WING", 2223, Usual),
            new Kind("x32", "X32 or M32", 10023, Usual),
            new Kind("gostream", "GoStream", 19010, Usual),
            new Kind("v8hd", "V-8HD app", 8723, "See if the computer the V-8HD is plugged into is on, and the V-8HD Controller app is open on it."),
            new Kind("propresenter", "ProPresenter", 49170, "See if that computer is on and ProPresenter is open. Then look in ProPresenter's settings and make sure Network is on."),
            new Kind("pickup", "Pickup Caller", 8744, "See if the check-in computer is on and Pickup Caller is open on it."),
            new Kind("pc", "Computer", 0, "See if it's turned on and awake, then check its network cable or Wi-Fi."),
            new Kind("ping", "Light board, camera or anything else", 0, Usual),
            new Kind("internet", "Internet", 0, "The boards can still work without it, but the stream can't. Check the internet box.") { Local = false }
        };
        public static Kind Get(string id) { return All.FirstOrDefault(k => k.Id == id) ?? All.First(k => k.Id == "ping"); }
    }

    public class Settings
    {
        public List<Item> Items { get; set; } public string Salt { get; set; } public string Pin { get; set; } public bool StayIn { get; set; }   // logged in to Admin until somebody presses Log out
        public static string Folder = Environment.GetEnvironmentVariable("SERVICE_CHECK_DIR") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Service Check");
        static string FileName { get { return Path.Combine(Folder, "settings.json"); } }
        public static Settings Load()
        {
            foreach (var f in new[] { FileName, FileName + ".bak" })
                try { var s = new JavaScriptSerializer().Deserialize<Settings>(File.ReadAllText(f)); if (s != null && s.Items != null) { s.Items.RemoveAll(i => i == null); return s; } } catch (Exception) { }
            return new Settings { Items = new List<Item>() };   // brand new: blank
        }
        public void Save()
        {
            Directory.CreateDirectory(Folder); var tmp = FileName + ".new"; File.WriteAllText(tmp, new JavaScriptSerializer().Serialize(this));
            if (File.Exists(FileName)) File.Replace(tmp, FileName, FileName + ".bak"); else File.Move(tmp, FileName);
        }
        // The list in a file, for the next computer. Never a PIN.
        public static string ToFile(List<Item> l) { return new JavaScriptSerializer().Serialize(new { app = "service-check", items = l }).Replace("},{", "},\r\n{"); }
        class Setup { public string app { get; set; } public List<Item> items { get; set; } }
        /// Null when it isn't one of ours
        public static List<Item> FromFile(string text)
        {
            try
            {
                var s = new JavaScriptSerializer().Deserialize<Setup>((text ?? "").TrimStart('\uFEFF')); if (s == null || s.app != "service-check" || s.items == null || s.items.Count == 0 || s.items.Count > 200) return null;
                foreach (var i in s.items)
                {
                    if (i == null) return null; i.Name = (i.Name ?? "").Trim(); i.Group = (i.Group ?? "").Trim(); i.Address = (i.Address ?? "").Trim(); i.Kind = Kinds.Get(i.Kind).Id;
                    if (i.Name == "" || i.Name.Length > 120 || i.Group == "" || i.Group.Length > 120 || i.Address != "" && !OkAddress(i.Address) || i.Port < 0 || i.Port > 65535) return null;
                }
                return s.items;
            }
            catch (Exception) { return null; }
        }
        static string Hash(string pin, string salt) { using (var k = new Rfc2898DeriveBytes(pin, Convert.FromBase64String(salt), 60000)) return Convert.ToBase64String(k.GetBytes(32)); }
        public bool HasPin { get { return !string.IsNullOrEmpty(Pin) && !string.IsNullOrEmpty(Salt); } }
        public void SetPin(string pin) { var b = new byte[16]; using (var r = new RNGCryptoServiceProvider()) r.GetBytes(b); Salt = Convert.ToBase64String(b); Pin = Hash(pin, Salt); }
        public bool IsPin(string pin) { return HasPin && Hash(pin, Salt) == Pin; }
        public static bool OkPin(string p) { return Regex.IsMatch(p ?? "", "^[0-9]{4,8}$"); }
        public static bool OkAddress(string a) { return Regex.IsMatch(a ?? "", @"^[A-Za-z0-9]([A-Za-z0-9.\-]{0,250}[A-Za-z0-9])?$"); }
    }

    public static class Checker
    {
        public static int Wait = 1500;   // how long to wait each try, in ms. Three tries.
        public static string InternetUrl = "http://www.msftconnecttest.com/connecttest.txt", InternetHost = "1.1.1.1";

        public static Result Check(Item i)
        {
            var k = Kinds.Get(i.Kind);
            if (k.Id != "internet" && !Settings.OkAddress(i.Address)) return new Result { State = State.NotSet, Text = "Not set up yet" };
            string good = "Answering", other = null; bool ok = false;
            try
            {
                switch (k.Id)
                {
                    case "wing": ok = Udp(i, Osc("/?"), Osc("/ch/1/name")); break;
                    case "x32": ok = Udp(i, Osc("/info")); break;
                    case "gostream": ok = Tcp(i.Address, PortOf(i, k)); break;
                    case "v8hd": good = "App is answering"; ok = Web(i, k, "/api/info", "v8hd-controller", ref other); break;
                    case "pickup": good = "App is answering"; ok = Web(i, k, "/", "Pickup Caller", ref other); break;
                    case "propresenter": ok = Web(i, k, "/version", "api_version", ref other); break;
                    case "pc": good = "On"; ok = i.Port > 0 ? Tcp(i.Address, i.Port) : Computer(i.Address); break;
                    case "internet": good = "Working"; ok = Internet(); break;
                    default: if (i.Port > 0) ok = Tcp(i.Address, i.Port); else { good = "On the network"; ok = Ping(i.Address); } break;
                }
            }
            catch (Exception) { ok = false; }
            if (ok) return new Result { State = State.Good, Text = good };
            if (other != null) return new Result { State = State.Bad, Text = other, Fix = k.Id == "propresenter" ? k.Fix : "Something else has its address now. Check the address in Admin." };
            return new Result { State = State.Bad, Text = k.Id == "internet" ? "Not working" : "Not answering", Fix = k.Fix };
        }
        static int PortOf(Item i, Kind k) { return i.Port > 0 && i.Port < 65536 ? i.Port : k.Port; }

        // A question with nothing to set in it, so it can't change anything on the board
        public static byte[] Osc(string address) { var b = new List<byte>(Encoding.ASCII.GetBytes(address)); do b.Add(0); while (b.Count % 4 != 0); b.AddRange(new byte[] { 44, 0, 0, 0 }); return b.ToArray(); }

        static bool Udp(Item i, params byte[][] asks)
        {
            for (int n = 0; n < 3; n++)
                try
                {
                    using (var u = new UdpClient(AddressFamily.InterNetwork))
                    {
                        u.Client.ReceiveTimeout = Wait; u.Connect(i.Address, PortOf(i, Kinds.Get(i.Kind)));
                        foreach (var a in asks) u.Send(a, a.Length);
                        IPEndPoint from = null; var r = u.Receive(ref from); if (r.Length > 3 && r[0] == (byte)'/') return true;
                    }
                }
                catch (SocketException e) { if (e.SocketErrorCode != SocketError.TimedOut) Thread.Sleep(300); }
            return false;
        }
        static bool Tcp(string host, int port)
        {
            for (int n = 0; n < 3; n++)
                using (var c = new TcpClient(AddressFamily.InterNetwork))
                    try { var a = c.BeginConnect(host, port, null, null); if (a.AsyncWaitHandle.WaitOne(Wait)) { c.EndConnect(a); return true; } } catch (SocketException) { Thread.Sleep(300); }
            return false;
        }
        static bool Ping(string host)
        {
            for (int n = 0; n < 3; n++)
                using (var p = new Ping()) try { if (p.Send(host, Wait).Status == IPStatus.Success) return true; } catch (PingException) { Thread.Sleep(300); }
            return false;
        }
        // Windows computers don't answer a ping unless somebody turned that on. So knock on the doors most computers have (even "go away"
        // means it's on), and ask the network itself who has that address. Nothing on it can hide from that one.
        static readonly int[] Doors = { 445, 135, 5357, 7680, 3389, 22, 5900 };
        static bool Computer(string host)
        {
            IPAddress ip; if (!IPAddress.TryParse(host, out ip)) try { ip = Dns.GetHostAddresses(host).FirstOrDefault(a => a.AddressFamily == AddressFamily.InterNetwork); } catch (SocketException) { return false; }
            if (ip == null) return false;
            for (int n = 0; n < 2; n++)
            {
                using (var p = new Ping()) try { if (p.Send(ip, 800).Status == IPStatus.Success) return true; } catch (PingException) { }
                if (Neighbor.Has(ip)) return true;
                var knocks = Doors.Select(d => Task.Factory.StartNew(() => Knock(ip, d), CancellationToken.None, TaskCreationOptions.LongRunning, TaskScheduler.Default)).ToArray(); Task.WaitAll(knocks); if (knocks.Any(k => k.Result)) return true;
            }
            return false;
        }
        static bool Knock(IPAddress ip, int port)
        {
            using (var c = new TcpClient(AddressFamily.InterNetwork))
                try { var a = c.BeginConnect(ip, port, null, null); if (!a.AsyncWaitHandle.WaitOne(1200)) return false; c.EndConnect(a); return true; } catch (SocketException e) { return e.SocketErrorCode == SocketError.ConnectionRefused; }
        }
        static string Get(string url)
        {
            var q = (HttpWebRequest)WebRequest.Create(url); q.Proxy = null; q.Timeout = q.ReadWriteTimeout = Wait * 2; q.KeepAlive = false; q.AllowAutoRedirect = false; q.Accept = "*/*";
            try { using (var r = q.GetResponse()) return Read(r); } catch (WebException e) { if (e.Response == null) return null; using (e.Response) return Read(e.Response); }
        }
        static string Read(WebResponse r) { using (var s = new StreamReader(r.GetResponseStream(), Encoding.UTF8)) { var b = new char[4096]; int n = s.ReadBlock(b, 0, b.Length); return new string(b, 0, n); } }
        static bool Web(Item i, Kind k, string path, string has, ref string other)
        {
            for (int n = 0; n < 2; n++)
            {
                var t = Get("http://" + i.Address + ":" + PortOf(i, k) + path);
                if (t != null) { if (t.Contains(has)) return true; other = "Something else answered"; return false; }
                Thread.Sleep(300);
            }
            return false;
        }
        static bool Internet()   // the first one also catches a sign-in page pretending to be the internet
        {
            for (int n = 0; n < 2; n++) { var t = Get(InternetUrl); if (t != null) return t.StartsWith("Microsoft Connect Test"); Thread.Sleep(300); }
            return Tcp(InternetHost, 443);
        }
    }

    // "Who has this address?", asked fresh every time. Only works for things on this computer's own part of the network.
    public static class Neighbor
    {
        [StructLayout(LayoutKind.Sequential)] struct Row { public short Family; public short Port; public uint Address; public ulong A; public ulong B; public uint Scope; public uint Index; public ulong Luid; [MarshalAs(UnmanagedType.ByValArray, SizeConst = 32)] public byte[] Mac; public uint MacLength; public int State; public uint Flags; public uint Reach; }
        [DllImport("iphlpapi.dll")] static extern int ResolveIpNetEntry2(ref Row row, IntPtr source);
        [DllImport("iphlpapi.dll")] static extern int GetBestInterface(uint to, out uint index);
        static uint Num(IPAddress a) { return BitConverter.ToUInt32(a.GetAddressBytes(), 0); }
        public static bool Near(IPAddress ip)
        {
            foreach (var n in NetworkInterface.GetAllNetworkInterfaces()) if (n.OperationalStatus == OperationalStatus.Up && n.NetworkInterfaceType != NetworkInterfaceType.Loopback)
                    foreach (var u in n.GetIPProperties().UnicastAddresses) if (u.Address.AddressFamily == AddressFamily.InterNetwork && u.IPv4Mask != null) { uint m = Num(u.IPv4Mask); if (m != 0 && m != uint.MaxValue && (Num(u.Address) & m) == (Num(ip) & m)) return true; }
            return false;
        }
        public static bool Has(IPAddress ip)
        {
            try
            {
                uint index; if (!Near(ip) || GetBestInterface(Num(ip), out index) != 0) return false;
                var r = new Row { Family = 2, Address = Num(ip), Index = index, Mac = new byte[32] }; return ResolveIpNetEntry2(ref r, IntPtr.Zero) == 0 && r.MacLength > 0 && r.Mac.Any(b => b != 0);
            }
            catch (Exception) { return false; }
        }
    }

    public static class Words
    {
        public static bool Counts(Result r) { return r != null && r.State != State.NotSet; }
        public static string Head(IList<Result> all)
        {
            var c = all.Where(Counts).ToList(); int bad = c.Count(r => r.State == State.Bad);
            if (c.Count == 0) return "Nothing to check yet"; return bad == 0 ? "Everything is answering" : bad == 1 ? "1 thing needs a look" : bad + " things need a look";
        }
        public static string Sub(IList<Result> all, DateTime at)
        {
            var c = all.Where(Counts).ToList(); if (c.Count == 0) return "Press Set it up, then add your boards or load a setup file.";
            return c.Count(r => r.State == State.Good) + " of " + c.Count + " are answering. Checked at " + at.ToString("h:mm tt") + ".";
        }
        // Nothing local answers at all: it's this computer, not six dead boards
        public static bool OffNetwork(IList<Item> items, IList<Result> all) { var l = Enumerable.Range(0, items.Count).Where(n => Kinds.Get(items[n].Kind).Local && Counts(all[n])).ToList(); return l.Count > 1 && l.All(n => all[n].State == State.Bad); }
    }
}
