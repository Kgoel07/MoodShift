import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, writeFile, rm, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const root=resolve('landing');
const source=resolve('chrome-store-release/assets/source');
const output=resolve(source,'..');
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.m4a':'audio/mp4','.txt':'text/plain'};
const server=createServer(async (req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const base=pathname.startsWith('/release-source/')?source:root;
    let file=resolve(base,'.'+(base===source?pathname.slice('/release-source'.length):pathname));
    if(file!==base&&!file.startsWith(base+sep))throw Error('Invalid path');
    if((await stat(file)).isDirectory())file=resolve(file,'index.html');
    const data=await readFile(file);
    const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const start=range?Number(range[1]):0,end=range&&range[2]?Math.min(Number(range[2]),data.length-1):data.length-1;
    res.writeHead(range?206:200,{'Content-Type':types[extname(file)]||'application/octet-stream','Accept-Ranges':'bytes','Content-Length':end-start+1,...(range?{'Content-Range':`bytes ${start}-${end}/${data.length}`}:{})});
    res.end(data.subarray(start,end+1));
  }catch{res.writeHead(404);res.end('Not found');}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const origin=process.argv.includes('--live')?'https://musicmonkey.net':`http://127.0.0.1:${server.address().port}`;
let proxy;
if(process.argv.includes('--proxy-health')){
  const {config}=await import('dotenv');config({path:'server/.env',quiet:true});
  const {appFromEnv}=await import('../../../server/src/environment.ts');
  proxy=appFromEnv(process.env,'local').listen(8787,'127.0.0.1');
  await new Promise((done,reject)=>proxy.once('listening',done).once('error',reject));
}
const testRoot=resolve('.moodshift-test');await mkdir(testRoot,{recursive:true});
const profile=await mkdtemp(resolve(testRoot,'store-artwork-'));
const chrome=spawn(process.env.MOODSHIFT_CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--autoplay-policy=no-user-gesture-required','--user-data-dir='+profile,'--remote-debugging-pipe','about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
const exited=new Promise(done=>chrome.once('exit',done));
const pending=new Map();let next=0,buffer='';
chrome.stdio[4].on('data',chunk=>{buffer+=chunk.toString();let end;while((end=buffer.indexOf('\0'))!==-1){const reply=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);pending.get(reply.id)?.(reply);}});
function send(method,params={},sessionId){return new Promise((done,reject)=>{const id=++next;const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},15000);pending.set(id,reply=>{clearTimeout(timer);pending.delete(id);reply.error?reject(Error(reply.error.message)):done(reply.result);});chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');});}
const dimensions=(width,height,session)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},session);
const evaluate=async(session,expression)=>{const reply=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},session);if(reply.exceptionDetails)throw Error(reply.exceptionDetails.exception?.description||reply.exceptionDetails.text);return reply.result.value;};
async function until(fn,predicate){for(let i=0;i<45;i++){const value=await fn();if(predicate(value))return value;await wait(200);}throw Error('Page condition timed out');}
async function page(path,width,height){const {targetId}=await send('Target.createTarget',{url:'about:blank'});const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});await dimensions(width,height,sessionId);await send('Page.navigate',{url:origin+path},sessionId);await until(()=>evaluate(sessionId,'location.href+"|"+document.readyState'),value=>value.startsWith(origin+path)&&value.endsWith('|complete'));await evaluate(sessionId,'document.fonts.ready.then(()=>true)');return{targetId,sessionId};}

try{
  console.log((await send('Browser.getVersion')).product);
  if(proxy){
    const {targetId}=await send('Target.createTarget',{url:'http://127.0.0.1:8787/health'});
    const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
    const result=await until(()=>evaluate(sessionId,"(()=>{try{return JSON.parse(document.body.innerText)}catch{return null}})()"),value=>value?.ok===true);
    console.log('Loopback proxy health: '+JSON.stringify(result));await send('Target.closeTarget',{targetId});
  }
  if(!process.argv.includes('--landing-only') && !process.argv.includes('--live')){
    const artwork = [
      ['listen','screenshots/01-overview.png',1280,800],
      ['small','promotional/small-tile.png',440,280],
      ['marquee','promotional/marquee-banner.png',1400,560],
      ['pitch','screenshots/03-pitch.png',1280,800],['reverb','screenshots/04-reverb.png',1280,800],['presets','screenshots/05-presets.png',1280,800]];
    for(const [feature,name,width,height] of artwork){
      if(process.argv.includes('--headline-only') && !['listen','small','marquee'].includes(feature)) continue;
      const {targetId,sessionId}=await page('/release-source/artwork.html?feature='+feature,width,height);
      assert.equal(await evaluate(sessionId,'Promise.all([...document.images].map(i=>i.decode())).then(()=>true)'),true);
      const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},sessionId);
      await mkdir(resolve(output,name,'..'),{recursive:true});await writeFile(resolve(output,name),Buffer.from(data,'base64'));await send('Target.closeTarget',{targetId});console.log('Rendered '+name);
    }
  }
  const {sessionId}=await page('/',1440,900);
  const check=expression=>evaluate(sessionId,expression);
  assert.equal(await check("document.querySelector('#hero-title').textContent.trim()"), 'Add a little spice to your music.');
  assert.ok(await check("document.querySelector('#story').textContent.includes('Kartikey and Aayushman')"));
  for(const [width,height] of [[1440,900],[1024,768],[900,700],[768,1024],[601,800],[390,844],[320,640]]){
    await dimensions(width,height,sessionId);await wait(250);
    assert.ok(await check(`(() => {
      const title = document.querySelector('#hero-title');
      const range = document.createRange();
      range.selectNodeContents(title);
      const bounds = range.getBoundingClientRect();
      const art = document.querySelector('.hero-art').getBoundingClientRect();
      return bounds.right <= innerWidth && bounds.bottom <= innerHeight && (art.top >= bounds.bottom || bounds.right <= art.left + 2);
    })()`), 'Headline clipping or overlap at ' + width);
    assert.ok(await check("document.querySelector('.site-header .brand').getBoundingClientRect().right < document.querySelector('.header-cta').getBoundingClientRect().left"), 'Header overlap at ' + width);
    if(process.argv.includes('--preview-hero')) {
      const {data}=await send('Page.captureScreenshot',{format:'png'},sessionId);
      await writeFile(resolve(testRoot,'hero-'+width+'.png'),Buffer.from(data,'base64'));
    }
    assert.ok(await check('document.documentElement.scrollWidth <= innerWidth+1'),`Overflow at ${width}`);
    assert.ok(await check("[...document.querySelectorAll('img')].every(i=>i.complete&&i.naturalWidth>0)"));
  }
  await dimensions(1440,900,sessionId);
  assert.ok(await check("Boolean(document.querySelector('meta[property=\"og:title\"]') && document.querySelector('link[rel=canonical]'))"));
  assert.ok(await check("document.body.innerText.includes('End session')"));
  const resourceTiming=await check("({loadMs:Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd),transferBytes:performance.getEntriesByType('resource').reduce((n,r)=>n+r.transferSize,0),audioRequests:performance.getEntriesByType('resource').filter(r=>r.name.endsWith('.m4a')).length})");
  assert.equal(resourceTiming.audioRequests,0,'Audio downloads are deferred until playback');console.log('Landing navigation metrics: '+JSON.stringify(resourceTiming));
  const links=await check("[...new Set([...document.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')).filter(h=>h.startsWith('/')&&!h.startsWith('//')).map(h=>h.split('#')[0]).filter(Boolean))]");
  for(const link of links)assert.ok(await check(`fetch(${JSON.stringify(link)}).then(r=>r.ok)`),link);
  for(const link of ['/privacy/','/support/','/install/','/licenses/']){const p=await page(link,390,844);assert.ok(await evaluate(p.sessionId,'Boolean(document.querySelector("main h1")) && document.documentElement.scrollWidth <= innerWidth+1'));const text=await evaluate(p.sessionId,'document.body.innerText');
    assert.doesNotMatch(text, /LRCLIB|lyrics|chords|Gemini/i);
    if(link==='/privacy/'){assert.match(text,/1[.]0[.]7/);assert.match(text,/how musicmonkey handles data/);}
    if(link==='/support/')assert.match(text,/End session/);
    assert.doesNotMatch(await evaluate(p.sessionId,'document.documentElement.outerHTML'), /PUBLISHER_EMAIL|Kgoel07/i);
    await send('Target.closeTarget',{targetId:p.targetId});}
  await check("document.querySelector('[data-play]').click()");await until(()=>check("document.querySelector('#stage-status').textContent"),text=>text==='Now playing');
  await until(()=>check("getComputedStyle(document.querySelector('.record')).animationPlayState"),state=>state==='running');
  await check("document.querySelector('[data-mode=live]').click(); document.querySelector('[data-preset=dreamy]').click()");assert.ok(await check("document.querySelector('[data-mode=live]').getAttribute('aria-pressed')==='true'"));
  assert.ok(await check("document.querySelector('[data-preset=dreamy]').getAttribute('aria-pressed')==='true'"));
  for(const [id,value] of [['pitch','-2'],['reverb','0.2'],['bass','3'],['treble','-2']]){
    await check(`(()=>{const slider=document.getElementById(${JSON.stringify(id)});slider.value=${JSON.stringify(value)};slider.dispatchEvent(new Event('input'));return true})()`);
    assert.equal(await check(`document.getElementById(${JSON.stringify(id)}).value`),value);
  }
  await check("document.querySelector('[data-product=shape]').click()");assert.ok(await check("document.querySelector('#product-image').getAttribute('src').includes('shape.png')"));
  await check("document.querySelector('[data-mute]').click()");assert.ok(await check("document.querySelector('[data-mute]').getAttribute('aria-pressed')==='true'"));
  await check("document.querySelector('[data-play]').click()");await until(()=>check("document.querySelector('#stage-status').textContent"),text=>text==='Paused');
  await until(()=>check("getComputedStyle(document.querySelector('.record')).animationPlayState"),state=>state==='paused');
  console.log('Landing: desktop/tablet/mobile widths, local images, metadata, privacy/support/install/license links, lazy audio, demo playback, spinning vinyl, preset, Live mix, effects, product preview, mute and pause passed.');
}finally{
  await send('Browser.close').catch(()=>undefined);chrome.kill();await exited;server.closeAllConnections();await new Promise(done=>server.close(done));if(proxy){proxy.closeAllConnections();await new Promise(done=>proxy.close(done));}await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:250});
}
