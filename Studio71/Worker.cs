// SPDX-License-Identifier: GPL-3.0-or-later
using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Collections.Generic;
sealed partial class StudioWindow {
 const string Blender=@"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe";
 static int Threads {
  get {
   var mem = new Microsoft.VisualBasic.Devices.ComputerInfo().AvailablePhysicalMemory/1048576;
   return Math.Max(1,Math.Min(Environment.ProcessorCount/2,mem<2500?2:mem<5000?4:6));
  }
 }
 ProcessStartInfo Start(string args,bool back){
  if(!File.Exists(Blender))throw new IOException("Blender 5.3 bulunamadı.");
  var info=new ProcessStartInfo(Blender,args){WorkingDirectory=Root,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=back,RedirectStandardError=back};
  info.EnvironmentVariables["BLENDER_USER_RESOURCES"]=Local("Runtime/profile");
  info.EnvironmentVariables["PYTHONUTF8"]="1";
  if(back){
   info.EnvironmentVariables["OPENBLAS_NUM_THREADS"]="1";
   info.EnvironmentVariables["OMP_NUM_THREADS"]="2";
  }
  return info;
 }
 async Task<object> Job(string op,string payload,string stem){
  if(payload.Length>180000000)throw new IOException("Aktarım 128 MB sınırını geçti.");
  string work=Local("Runtime/jobs/"+Guid.NewGuid().ToString("N"));
  Directory.CreateDirectory(work);
  var file=Path.Combine(work,"input.glb");var proof=Path.Combine(work,"result.json");
  var ext=op=="fbx"?".fbx":".blend";
  var dest=Path.Combine(work,"result"+ext);
  var export=Fresh(stem+"_"+op,ext);
  byte[] bytes=Convert.FromBase64String(payload);
  if(bytes.Length<16 || BitConverter.ToUInt32(bytes,0)!=0x46546c67)throw new IOException("GLB başlığı geçersiz.");
  File.WriteAllBytes(file,bytes);
  string args="--background --factory-startup --disable-autoexec -t "+Threads+" --python-exit-code 1 --python "+Q(Local("Studio71/engine.py"))+" -- "+op+" "+Q(file)+" "+Q(dest)+" "+Q(proof);
  string info=await Task.Run(async ()=>{
    using(var p=Process.Start(Start(args,true))){
     Task<string> stdout=p.StandardOutput.ReadToEndAsync(),stderr=p.StandardError.ReadToEndAsync();
     p.WaitForExit();
     string msg=(await stdout)+"\n"+(await stderr);Log(msg.Substring(Math.Max(0,msg.Length-1450)));
     if(!File.Exists(proof))throw new IOException("Dönüştürme durdu. Ayrıntılar Logs klasöründe.");
     return File.ReadAllText(proof,Encoding.UTF8);
    }
  });
  var result=json.Deserialize<Dictionary<string,object>>(info);
  if(result.ContainsKey("error"))throw new IOException((string)result["error"]);
  if(op!="balance"){
   if(op=="fbx"){
    var checker=new ProcessStartInfo(Local("Runtime/fbx4.exe"),result["bones"]+" "+result["actions"]+" "+result["meshes"]){WorkingDirectory=work,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true};
    result["ufbx"]=await Task.Run(()=>{
     using(var child=Process.Start(checker)){
      string report=child.StandardOutput.ReadToEnd().Trim();child.WaitForExit();Log("UFBX4 "+report);
      if(child.ExitCode!=0)throw new IOException("İkinci FBX denetimi başarısız. Geçici çıktı korundu.");
      return report;
     }
    });
   }
   File.Move(dest,export);opened.Add(export);
   result["path"]=export;result["name"]=Path.GetFileName(export);
  }
  File.Delete(file);File.Delete(proof);
  if(Directory.GetFileSystemEntries(work).Length==0)Directory.Delete(work);
  return result;
 }
}


