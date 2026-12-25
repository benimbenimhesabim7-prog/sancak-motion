// SPDX-License-Identifier: GPL-3.0-or-later
using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Collections.Generic;
sealed partial class StudioWindow {
 static readonly string motion5=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"SancakMotion","V5");
 static string python5 {get{return File.Exists(Local("Runtime/python/python.exe"))?Local("Runtime/python/python.exe"):Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","Python","Python312","python.exe");}}
 Process generator,installer;
 async Task<object> InstallTool(string key){
  if(key.Length!=1||"12345678".IndexOf(key)<0)throw new IOException("Bilinmeyen araç.");
  if(!File.Exists(python5))throw new IOException("Windows paketini kullan veya Python 3.12 x64 kur.");
  var si=new ProcessStartInfo(python5,"-I -B -u "+Q(Local("MotionTools.py"))+" --setup "+key){
   UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=Root,RedirectStandardOutput=true,
   RedirectStandardError=true,StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8};
  using(var proc=Process.Start(si)){
   installer=proc;
   try{
    var errors=proc.StandardError.ReadToEndAsync();
    string line,last="";
    while((line=await proc.StandardOutput.ReadLineAsync())!=null){
     last=line;
     if(!view.IsDisposed)view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {op="setupProgress",text=line}));
    }
    await Task.Run(()=>proc.WaitForExit());
    string error=await errors;
    if(proc.ExitCode!=0)throw new IOException(last.StartsWith("ERROR:")?last:"İşlem durduruldu. Kurulum dosyalarını kontrol et.");
    return last;
   }finally{installer=null;}
  }
 }
 bool EngineReady(){
  foreach(var part in new[]{"kmd-encode.exe","kmd-sample-embedding.exe","ggml.dll","ggml-base.dll","ggml-cpu.dll"})
   if(!File.Exists(Path.Combine(motion5,"bin","cpu",part)))return false;
  return true;
 }
 void CancelMotion(){
  if(generator==null)return;
  try{generator.StandardInput.WriteLine("STOP");generator.StandardInput.Flush();}catch(Exception){}
 }
 void MotionState(string msg){
  if(!view.IsDisposed)view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {op="progress5",text=msg}));
 }
 object LaunchMotionTool(string key){
  string path;
  switch(key){
   case "blender":path=Blender;break;
   case "stunt":path=Path.Combine(motion5,"stunt","Stunt Double","bin64","dance.exe");break;
   case "freemocap":path=Path.Combine(motion5,"freemocap","FreeMoCap.exe");break;
   case "localrig":path=Path.Combine(motion5,"src","justrigit-main","dist","justrigit.html");break;
   case "guide":path=Local("MOTION-TOOLS.md");break;
   default:throw new IOException("Araç adı geçersiz.");
  }
  if(!File.Exists(path))throw new IOException("Bu araç kurulu değil.");
  if(key=="guide"){
   if(test=="")Process.Start(Path.Combine(Environment.SystemDirectory,"notepad.exe"),Q(path));
   return true;
  }
  string dir=Path.GetDirectoryName(path);
  if(key=="stunt")dir=Path.GetDirectoryName(dir);
  if(test=="")Process.Start(new ProcessStartInfo(path){UseShellExecute=true,WorkingDirectory=dir});
  return true;
 }
 async Task<object> RigMotion5(string path,string stem){
  if(!opened.Contains(path)||!path.EndsWith(".fbx",StringComparison.OrdinalIgnoreCase)||!File.Exists(path))
   throw new IOException("Önce bu oturumda bir FBX oluştur.");
  var dest=Fresh(stem+"-Rigger",".blend");
  var args="-b --disable-autoexec -t "+Threads+" --python-exit-code 34 --python "+Q(Local("Studio71/to_rigger.py"))+" -- "+Q(path)+" "+Q(dest);
  var si=new ProcessStartInfo(Blender,args){WorkingDirectory=Root,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true};
  si.EnvironmentVariables["PYTHONUTF8"]="1";
  si.EnvironmentVariables["OPENBLAS_NUM_THREADS"]="1";
  using(var p=Process.Start(si)){
   var read=p.StandardOutput.ReadToEndAsync();var err=p.StandardError.ReadToEndAsync();
   await Task.Run(()=>p.WaitForExit());
   string msg=(await read)+"\n"+(await err);
   Log(msg.Substring(Math.Max(0,msg.Length-2000)));
   if(p.ExitCode!=0||!msg.Contains("RIGGER5 PASS")||!File.Exists(dest))
    throw new IOException("Rigger denetimi geçmedi. FBX korundu. İki kollu, iki bacaklı bir karakter ve etkin Rigger eklentisi gerekiyor. Ayrıntılar Logs klasöründe.");
  }
  if(test=="")Process.Start(new ProcessStartInfo(Blender,"--disable-autoexec "+Q(dest)){UseShellExecute=false,WorkingDirectory=Root});
  return new {path=dest,name=Path.GetFileName(dest)};
 }
 async Task<object> RunMotion5(string request,bool status){
  if(request.Length>2500)throw new IOException("Komut çok uzun.");
  string script=Local("Tools/V5/generate.py");
  if(!File.Exists(python5)||!File.Exists(script))throw new IOException("Kimodo Python çalıştırıcısı bulunamadı.");
  Directory.CreateDirectory(motion5);
  var si=new ProcessStartInfo(python5,"-I -B "+Q(script)+" --command "+(status?"status":"host")){
   UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=motion5,RedirectStandardOutput=true,RedirectStandardError=true,
   RedirectStandardInput=true,StandardErrorEncoding=Encoding.UTF8,StandardOutputEncoding=Encoding.UTF8};
  using(var p=Process.Start(si)){
   if(!status)generator=p;
   try{
    if(!status){
     var bytes=Encoding.UTF8.GetBytes(request+"\n");
     p.StandardInput.BaseStream.Write(bytes,0,bytes.Length);
     p.StandardInput.BaseStream.Flush();
    }
    var outputTask=p.StandardOutput.ReadToEndAsync();
    string line,last="";
    while((line=await p.StandardError.ReadLineAsync())!=null){
     last=line;if(!status)MotionState(line);
    }
    string data=await outputTask;
    await Task.Run(()=>p.WaitForExit());
    if(p.ExitCode!=0)throw new IOException(last.Length>0?last:"Kimodo tamamlanamadı.");
    if(data.Length>550000)throw new IOException("Üretici yanıtı çok uzun.");
    return json.DeserializeObject(data);
   }finally{if(!status)generator=null;}
  }
 }
}



