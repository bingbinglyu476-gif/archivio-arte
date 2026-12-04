
const fs=require('node:fs'),path=require('node:path'),p=__dirname+path.sep;
const images = {};
for (const name of fs.readdirSync(p+'images')) {
  const key = 'images/'+name;
  const type = name.endsWith('.avif') ? 'image/avif' : 'image/jpeg';
  images[key] = 'data:'+type+';base64,'+fs.readFileSync(p+key).toString('base64');
}
fs.writeFileSync(p+'media.js','window.ARCHIVIO_MEDIA = '+JSON.stringify(images)+';');
const read=f=>fs.readFileSync(p+f,'utf8');
let html=read('index.html').replace('<link rel="stylesheet" href="style.css">','<style>'+read('style.css')+'</style>');
const inlineFile=(name,type)=>`URL.createObjectURL(new Blob([${JSON.stringify(read(name))}],{type:${JSON.stringify(type)}}))`;
html=html.replace(/<script src="([^"]+)"><\/script>/g,(_,name)=>{
 let code=read(name);if(name==='app.js'){code=`const guideURL=${inlineFile('guide.html','text/html;charset=utf-8')};\nconst templateURL=${inlineFile('artist-template.json','application/json')};\n`+code.replace('download href="artist-template.json"','download="artist-template.json" href="${templateURL}"').replace('href="guide.html"','href="${guideURL}"')}
 return '<script>'+code.replace(/<\/script/gi,'<\\/script')+'</script>';
});
fs.writeFileSync(path.resolve(p,'..','Archivio-dArte.html'),html);

