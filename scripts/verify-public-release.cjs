'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=['index.html','owner.html','style.css','script.js','ci-member-sw.js','ci-member.webmanifest','_headers'];
const dirs=['assets','ci-assets','privacy','reset-password'];
function list(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?list(path.join(dir,e.name)):[path.join(dir,e.name)]);}
const expected=[...root,...dirs.flatMap(list)].sort();
const output='public-release';
if(process.argv.includes('--write')){fs.rmSync(output,{recursive:true,force:true});for(const file of expected){const dest=path.join(output,file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(file,dest);}}
assert.deepEqual(list(output).map(f=>path.relative(output,f)).sort(),expected,'Unexpected or missing published files');
for(const file of expected)assert.ok(fs.readFileSync(file).equals(fs.readFileSync(path.join(output,file))),'Stale public release: '+file);
const config=JSON.parse(fs.readFileSync('wrangler.jsonc','utf8'));assert.equal(config.name,'cirengindi');assert.equal(config.assets.directory,'./public-release');
const html=fs.readFileSync('public-release/index.html','utf8');assert.ok(html.includes('id="ci-member-bundle"'));assert.ok(html.includes('class="member-nav"'));assert.ok(!html.includes('href="member/"'));
console.log('PASS: '+expected.length+' public assets byte-identical; no SQL, internal docs, workflows or obsolete member directory in Worker release.');
