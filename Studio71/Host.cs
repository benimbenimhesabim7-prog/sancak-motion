// SPDX-License-Identifier: GPL-3.0-or-later
using System;
using System.Drawing;
using System.Diagnostics;
using System.Windows.Forms;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using System.Text.RegularExpressions;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
sealed partial class StudioWindow : Form {
 static string Root=AppDomain.CurrentDomain.BaseDirectory;
 static string Local(string tail){return Path.Combine(Root,tail);}
 static string Q(string s){return "\""+s+"\"";}
 const string Origin="https://atelier.invalid/Studio71/index.html";
 readonly WebView2 view=new WebView2();
 readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=200000000};
 readonly string test,output,log;
 readonly HashSet<string> opened=new HashSet<string>();
 bool running,changed;
 public StudioWindow(string suite){
  test=suite;
  Directory.CreateDirectory(Local("Logs"));
  Icon=System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
  output=Local(test==""?"Outputs/V71":"Tests/"+test);
  Directory.CreateDirectory(output);
  log=Local("Logs/"+(test==""?"studio71":test)+".log");
  Text="Sancak Motion 7.1   |   Animasyon Stüdyosu";
  StartPosition=FormStartPosition.CenterScreen;
  BackColor=Color.FromArgb(21,23,27);
  MinimumSize=new Size(1024,700);
  ClientSize=new Size(1500,900);
  if(test=="")WindowState=FormWindowState.Maximized;
  else {StartPosition=FormStartPosition.Manual;Location=new Point(-2700,40);}
  view.Dock=DockStyle.Fill;
  view.DefaultBackgroundColor=BackColor;
  Controls.Add(view);
  Shown+=async (a,b)=>{try{await Init();}catch(Exception e){Fail(e.ToString());}};
  FormClosing+=(a,b)=>{
   if(installer!=null){b.Cancel=true;MessageBox.Show("Araç kurulumu sürüyor. Önce kurulumu durdur.",Text);return;}
   if(test=="" && (running||changed))
    b.Cancel=MessageBox.Show(running?"Dönüştürme sürüyor. Stüdyoyu kapatmak istiyor musun?":"Kaydedilmemiş değişiklikler var. Yine de kapatılsın mı?",Text,MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes;
  };
  FormClosed+=(a,b)=>{CancelMotion();if(!finishing)CleanSequence();};
  if(test!=""){
   var timer=new Timer{Interval=600000};timer.Tick+=(a,b)=>{timer.Stop();Fail("Timeout");};timer.Start();
  }
 }
 void Log(string message){File.AppendAllText(log,DateTime.Now.ToString("HH:mm:ss ")+message+Environment.NewLine,Encoding.UTF8);}
 void Fail(string s){Log("FAIL "+s);Environment.ExitCode=1;if(test=="")MessageBox.Show(s,Text);Close();}
 async Task Init(){
  Log("Başlıyor");
  var profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"SancakMotion","View71"+(test==""?"":"Test"));
  var env=await CoreWebView2Environment.CreateAsync(null,profile);
  await view.EnsureCoreWebView2Async(env);
  var web=view.CoreWebView2;
  // Ask the embedded view to release caches when minimized. Do not suspend active exports.
  Resize+=(o,e)=>{
   try{
    web.MemoryUsageTargetLevel=WindowState==FormWindowState.Minimized?CoreWebView2MemoryUsageTargetLevel.Low:CoreWebView2MemoryUsageTargetLevel.Normal;
   }catch(Exception ex){Log("Bellek profili "+ex.Message);}
  };
  web.SetVirtualHostNameToFolderMapping("atelier.invalid",Root,CoreWebView2HostResourceAccessKind.DenyCors);
  web.Settings.AreDevToolsEnabled=false;
  web.Settings.AreDefaultContextMenusEnabled=false;
  web.Settings.AreBrowserAcceleratorKeysEnabled=false;
  web.Settings.IsZoomControlEnabled=false;
  web.Settings.IsStatusBarEnabled=false;
  web.NavigationStarting+=(o,e)=>{if(!e.Uri.StartsWith(Origin,StringComparison.Ordinal))e.Cancel=true;};
  web.NewWindowRequested+=(o,e)=>{e.Handled=true;};
  web.DownloadStarting+=(o,e)=>{e.Cancel=true;};
  web.PermissionRequested+=(o,e)=>{e.State=CoreWebView2PermissionState.Deny;};
  web.WebMessageReceived+=Message;
  web.Navigate(Origin+(test==""?"":"?test="+test));
 }
 void Reply(string id,object result,string error){
  if(!view.IsDisposed)view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {id,result,error}));
 }
 string Fresh(string stem,string ext){
  string f=Path.Combine(output,stem+ext);int i=1;
  while(File.Exists(f))f=Path.Combine(output,stem+"_"+(++i)+ext);
  return f;
 }
 async void Message(object sender,CoreWebView2WebMessageReceivedEventArgs e){
  if(!e.Source.StartsWith(Origin,StringComparison.Ordinal))return;
  string id="";
  try{
   var body=json.Deserialize<Dictionary<string,string>>(e.WebMessageAsJson);
   id=body["id"];string op=body["op"],s=body["data"];
   string name=Regex.Replace(body["name"],@"[^\p{L}\p{N}_ -]","_").Trim();
   if(name.Length>42)name=name.Substring(0,42);
   if(name.Length==0)name="Klip";
   object result=true;
   if(op=="log"){Log(s);return;}
   if(op=="changed"){changed=s=="true";return;}
   if(op=="done" && test!=""){Log(s);Environment.ExitCode=s.StartsWith("PASS")?0:1;Close();return;}
   if(op=="capture" && test!=""){
    using(var fs=File.Create(Path.Combine(output,name+".png")))await view.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,fs);
   }else if(op.StartsWith("video",StringComparison.Ordinal)){
    result=await Video(op,s,name);
   }else if(op=="setupTool"){
    if(running)throw new IOException("Başka bir işlem sürüyor.");
    running=true;
    try{result=await InstallTool(s);}finally{running=false;}
   }else if(op=="setupCancel"){
    if(installer!=null&&!installer.HasExited)installer.Kill();
   }else if(op=="setupFolder"){
    var dir=Path.Combine(motion5,"downloads");
    Directory.CreateDirectory(dir);
    if(test=="")Process.Start("explorer.exe",Q(dir));
   }else if(op=="engineReady"){
    result=EngineReady();
   }else if(op=="kimodo"||op=="system5"){
    if(running)throw new IOException("Üretim zaten sürüyor.");
    running=true;
    try{result=await RunMotion5(s,op=="system5");}finally{running=false;}
   }else if(op=="cancel5"){
    CancelMotion();
   }else if(op=="rigger5"){
    if(running)throw new IOException("İşlem sürüyor.");
    running=true;
    try{result=await RigMotion5(s,name);}finally{running=false;}
   }else if(op=="tool5"){
    result=LaunchMotionTool(s);
   }else if(op=="scan4"){
    if(s.Length>12000000||running)throw new IOException("Tarama sınırı aşıldı veya başka bir işlem sürüyor.");
    running=true;
    try{
     result=await Task.Run(async ()=>{
      var start=new ProcessStartInfo(Local("Runtime/check4.exe")){UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardInput=true};
      using(var proc=Process.Start(start)){
       var reply=proc.StandardOutput.ReadToEndAsync();
       await proc.StandardInput.WriteAsync(s);proc.StandardInput.Close();
       proc.WaitForExit();
       if(proc.ExitCode!=0)throw new IOException("Temas taraması tamamlanamadı ("+proc.ExitCode+").");
       return await reply;
      }
     });
    }finally{running=false;}
   }else if(op=="folder"){
    if(test=="")Process.Start("explorer.exe",Q(output));
   }else if(op=="open"){
    if(!opened.Contains(s)||!s.EndsWith(".blend"))throw new IOException("Geçerli çalışma dosyası seçilmedi.");
    if(test=="")Process.Start(Start("--factory-startup --disable-autoexec --python "+Q(Local("Studio71/workspace.py"))+" -- "+Q(s),false));
   }else if(op=="glb"||op=="bvh"||op=="project"){
    var path=Fresh(name,op=="project"?".sancak":"."+op);
    byte[] bytes=op=="glb"?Convert.FromBase64String(s):Encoding.UTF8.GetBytes(s);
    using(var fs=new FileStream(path,FileMode.CreateNew,FileAccess.Write))fs.Write(bytes,0,bytes.Length);
    result=new {path,name=Path.GetFileName(path)};
   }else if(new List<string>{"fbx","blend","balance","ragdoll","rig"}.Contains(op)){
    if(running)throw new IOException("Mevcut işlemin bitmesini bekle.");
    running=true;
    try{result=await Job(op,s,name);}finally{running=false;}
   }else throw new IOException("Geçersiz işlem");
   Reply(id,result,null);
  }catch(Exception ex){Log("ERROR "+ex);Reply(id,null,ex.Message);}
 }
 [STAThread] static int Main(string[] args){
  Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
  string test=(args.Length==2 && args[0]=="--test" && Regex.IsMatch(args[1],"^qa[0-9]+$"))?args[1]:"";
  Application.Run(new StudioWindow(test));return Environment.ExitCode;
 }
}


