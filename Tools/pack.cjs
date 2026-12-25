const ts=require('typescript');
const fs=require('fs'),path=require('path');
process.chdir(path.dirname(__dirname));
const src='Kaynak/mesh2motion-app/src/', dest='Studio71/m2m/';
const sub='retarget/human-retargeting/';
let targets=['retarget/RetargetUtils.ts','lib/ModalDialog.ts',...fs.readdirSync(src+sub).filter(f=>f.endsWith('.ts')&&!f.endsWith('.test.ts')).map(f=>sub+f)];
for(const file of targets){
 let out=dest+file.replace(/\.ts$/,'.js');fs.mkdirSync(path.dirname(out),{recursive:true});
 let code=ts.transpileModule(fs.readFileSync(src+file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
 code=code.replace(/(from\s*['"])(\..*?)(['"])/g,(_,a,p,b)=>a+p.replace(/\.(ts|js)$/,'')+'.js'+b);
 fs.writeFileSync(out,'// Mesh2Motion MIT. See Kaynak/mesh2motion-app/LICENSE-MIT.MD\n'+code);
}
let models={};
const base='Kaynak/mesh2motion-app/static/assets/';
for(const cat of fs.readdirSync(base)){
 let d=base+cat;
 if(!fs.existsSync(d+'/model.glb')||!fs.existsSync(d+'/animations'))continue;
 models[cat]=fs.readdirSync(d+'/animations').filter(f=>f.endsWith('.glb')).map(f=>f.slice(0,-4));
 console.log(cat,models[cat].length)
}
fs.writeFileSync('Studio71/library.js','export const library='+JSON.stringify(models,null,1));

