// SPDX-License-Identifier: GPL-3.0-or-later
using System;
using System.IO;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Collections.Generic;
sealed partial class StudioWindow {
 string sequenceDir,sequenceName;
 int goalFrames,written;
 bool finishing;
 string FrameFile(int i){return Path.Combine(sequenceDir,"frame"+i.ToString("D5")+".jpg");}
 void CleanSequence(){
  if(sequenceDir==null)return;
  try{
   for(int n=1;n<=written;n++)File.Delete(FrameFile(n));
   File.Delete(Path.Combine(sequenceDir,"preview.mp4"));
   if(Directory.GetFileSystemEntries(sequenceDir).Length==0)Directory.Delete(sequenceDir);
  }catch(IOException e){Log("Video geçici dosyası "+e.Message);}
  sequenceDir=null;written=0;running=false;finishing=false;
 }
 async Task<object> Video(string op,string data,string name){
  if(op=="videoBegin"){
   if(running||sequenceDir!=null)throw new IOException("Bekleyen işlem var.");
   int n;
   if(!int.TryParse(data,out n)||n<1||n>18001)throw new IOException("Geçersiz kare sayısı.");
   if(!File.Exists(Blender))throw new IOException("Blender 5.3 bulunamadı.");
   sequenceName=name;goalFrames=n;written=0;
   var d=Local("Runtime/jobs/"+Guid.NewGuid().ToString("N"));
   Directory.CreateDirectory(d);sequenceDir=d;running=true;
   return true;
  }
  if(finishing||sequenceDir==null)throw new IOException("Video oturumu yok.");
  if(op=="videoCancel"){CleanSequence();return true;}
  if(op=="videoFrame"){
   if(written>=goalFrames||data.Length>13000000)throw new IOException("Geçersiz video karesi.");
   var bytes=Convert.FromBase64String(data);
   if(bytes.Length<128||bytes[0]!=255||bytes[1]!=216)throw new IOException("JPEG karesi okunamadı.");
   var drive=new DriveInfo(Path.GetPathRoot(sequenceDir));
   if(drive.AvailableFreeSpace<268435456L+bytes.Length)throw new IOException("Disk alanı az. Kısa bir aralık seç.");
   var file=FrameFile(++written);
   using(var f=new FileStream(file,FileMode.CreateNew,FileAccess.Write))f.Write(bytes,0,bytes.Length);
   return written;
  }
  if(op!="videoEnd"||written!=goalFrames)throw new IOException("Eksik kare var.");
  finishing=true;
  try{
   string args="--background --factory-startup --disable-autoexec -t "+Threads+" --python-exit-code 1 --python "+Q(Local("Studio71/movie.py"))+" -- "+Q(sequenceDir)+" "+written;
   await Task.Run(async ()=>{
    using(var p=Process.Start(Start(args,true))){
     Task<string> stdout=p.StandardOutput.ReadToEndAsync(),stderr=p.StandardError.ReadToEndAsync();
     p.WaitForExit();
     string message=(await stdout)+"\n"+(await stderr);
     Log(message.Substring(Math.Max(0,message.Length-720)));
     if(p.ExitCode!=0)throw new IOException("MP4 doğrulanamadı. Logs klasörüne bak.");
    }
   });
   string dest=Fresh(sequenceName,".mp4");
   File.Move(Path.Combine(sequenceDir,"preview.mp4"),dest);
   return new {name=Path.GetFileName(dest),frames=written};
  }finally{CleanSequence();}
 }
}


