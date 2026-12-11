// Regenerate embedded styles/scripts and CSP hashes after editing sources.
// Usage: node scripts/build-root.cjs [--check]
const fs=require('node:fs'),crypto=require('node:crypto');
const read=p=>fs.readFileSync(p,'utf8').replace(/\r\n?/g,'\n');
const original=read('index.html');let result=original;
const bundles=[['style','site-css-bundle','style.css'],['style','member-css-bundle','member/member.css'],['script','site-js-bundle','script.js'],['script','member-js-bundle','member/member.js']];
const hashes=[];
for(const [tag,id,file] of bundles){
 const source=read(file);
 if(new RegExp('</'+tag,'i').test(source))throw Error('Unsafe closing tag in '+file);
 const re=new RegExp('<'+tag+' id="'+id+'">[\\s\\S]*?</'+tag+'>');
 if(!re.test(result))throw Error('Missing bundle '+id);
 result=result.replace(re,()=>'<'+tag+' id="'+id+'">'+source+'</'+tag+'>');
 if(tag==='script')hashes.push("'sha256-"+crypto.createHash('sha256').update(source,'utf8').digest('base64')+"'");
}
result=result.replace(/script-src 'self'[^;]*;/,"script-src 'self' "+hashes.join(' ')+';');
if(process.argv.includes('--check')){if(result!==original)throw Error('index.html bundle is out of sync. Run node scripts/build-root.cjs');console.log('Root bundle and CSP SHA-256 hashes verified');}
else fs.writeFileSync('index.html',result);
