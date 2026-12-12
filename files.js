// Validation et lecture en flux limité : seuls des petits blocs de fichier sont copiés en mémoire.
const CHUNK = 1024 * 1024;
const constants = new Uint32Array([
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
]);
const rotr = (v, n) => (v >>> n) | (v << (32 - n));
class SHA256 {
  constructor() {
    this.h = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
    this.tail = new Uint8Array(64); this.words = new Uint32Array(64); this.used = 0; this.total = 0;
  }
  block(bytes, off) {
    const w = this.words;
    for (let i=0;i<16;i++,off+=4) w[i] = (bytes[off]<<24) | (bytes[off+1]<<16) | (bytes[off+2]<<8) | bytes[off+3];
    for (let i=16;i<64;i++) {
      const x=w[i-15], y=w[i-2];
      w[i]=(w[i-16]+(rotr(x,7)^rotr(x,18)^(x>>>3))+w[i-7]+(rotr(y,17)^rotr(y,19)^(y>>>10)))>>>0;
    }
    const h=this.h;
    let a=h[0],b=h[1],c=h[2],d=h[3],e=h[4],f=h[5],g=h[6],s=h[7];
    for(let i=0;i<64;i++){
      const t=(s+(rotr(e,6)^rotr(e,11)^rotr(e,25))+((e&f)^(~e&g))+constants[i]+w[i])>>>0;
      const t2=((rotr(a,2)^rotr(a,13)^rotr(a,22))+((a&b)^(a&c)^(b&c)))>>>0;
      s=g;g=f;f=e;e=(d+t)>>>0;d=c;c=b;b=a;a=(t+t2)>>>0;
    }
    h[0]+=a; h[1]+=b; h[2]+=c; h[3]+=d; h[4]+=e; h[5]+=f; h[6]+=g; h[7]+=s;
  }
  update(bytes) {
    this.total+=bytes.length;
    let p=0;
    if(this.used){
      const size=Math.min(64-this.used,bytes.length);
      this.tail.set(bytes.subarray(0,size),this.used); this.used+=size; p+=size;
      if(this.used===64){this.block(this.tail,0);this.used=0;}
    }
    while(p+64<=bytes.length){this.block(bytes,p);p+=64;}
    if(p<bytes.length){this.tail.set(bytes.subarray(p),0);this.used=bytes.length-p;}
  }
  digest() {
    const bitLength=this.total*8; const end=new Uint8Array(this.used<56?64-this.used:128-this.used);
    end[0]=0x80; const endView=new DataView(end.buffer);
    endView.setUint32(end.length-8, Math.floor(bitLength/4294967296)); endView.setUint32(end.length-4,bitLength>>>0);
    this.update(end);
    return Array.from(this.h,x=>x.toString(16).padStart(8,'0')).join('');
  }
}
export async function sha256(blob, signal) {
  const sh=new SHA256();
  for(let n=0;n<blob.size;n+=CHUNK){
    if(signal?.aborted) throw new DOMException('Import interrompu','AbortError');
    sh.update(new Uint8Array(await blob.slice(n,n+CHUNK).arrayBuffer()));
  }
  return sh.digest();
}
const ratesM1 = [0,32,40,48,56,64,80,96,112,128,160,192,224,256,320];
const ratesM2 = [0,8,16,24,32,40,48,56,64,80,96,112,128,144,160];
function frame(bytes, i) {
  if (i+4>bytes.length || bytes[i]!==255 || (bytes[i+1]&0xe0)!==0xe0) return null;
  const version=(bytes[i+1]>>3)&3, layer=(bytes[i+1]>>1)&3, bit=bytes[i+2]>>4, sample=(bytes[i+2]>>2)&3;
  if(version===1 || layer!==1 || bit===0 || bit===15 || sample===3) return null;
  const hz=[44100,48000,32000][sample]/(version===3?1:version===2?2:4);
  const kb=(version===3?ratesM1:ratesM2)[bit];
  return {version,hz,size:Math.floor((version===3?144000:72000)*kb/hz)+((bytes[i+2]>>1)&1)};
}
export async function isMP3(blob) {
  if (blob.size < 180) return false;
  const head=new Uint8Array(await blob.slice(0,10).arrayBuffer());
  let start=0;
  if(head[0]===73 && head[1]===68 && head[2]===51){
    if(head.length!==10 || head.slice(6).some(x=>x>=128)) return false;
    start=10+((head[6]<<21)+(head[7]<<14)+(head[8]<<7)+head[9])+(head[3]===4 && (head[5]&16)?10:0);
  }
  if(start>=blob.size) return false;
  const scan=new Uint8Array(await blob.slice(start,start+12*1024).arrayBuffer());
  for(let i=0;i<Math.min(8192,scan.length-4);i++){
    const a=frame(scan,i); if(!a)continue;
    const b=frame(scan,i+a.size);
    if(b && a.version===b.version && a.hz===b.hz) return true;
  }
  return false;
}

class ImportError extends Error { constructor(message) { super(message); this.name='ImportError'; } }
const badZIP = () => new ImportError('Ce ZIP n’est pas le pack Accord 432. Décompresse-le dans Fichiers et sélectionne ses MP3 ensemble.');
const utf8=new TextDecoder('utf-8',{fatal:true});
const suffix = (name, pattern) => typeof name==='string' && pattern.test(name);
const preciseText = x => typeof x==='string' ? x.trim().slice(0,350) : '';
export function safeHTTPS(url) {
  try { const u=new URL(url); return u.protocol==='https:' && !u.username && !u.password ? u.href : null; }
  catch { return null; }
}
export async function readPack(file) {
  if (file.size < 22) throw badZIP();
  const tailAt=Math.max(0,file.size-65557);
  const tail=new DataView(await file.slice(tailAt).arrayBuffer());
  let end=-1;
  for(let i=tail.byteLength-22;i>=0;i--)
    if(tail.getUint32(i,true)===0x06054b50 && i+22+tail.getUint16(i+20,true)===tail.byteLength){end=i;break;}
  if(end<0 || tail.getUint16(end+4,true)!==0 || tail.getUint16(end+6,true)!==0) throw badZIP();
  const n=tail.getUint16(end+10,true), size=tail.getUint32(end+12,true), start=tail.getUint32(end+16,true);
  if(n!==tail.getUint16(end+8,true) || size>16*1024*1024 || start+size>tailAt+end) throw badZIP();
  const bytes=new Uint8Array(await file.slice(start,start+size).arrayBuffer());
  const view=new DataView(bytes.buffer);
  const table=new Map();
  let ix=0;
  for(let j=0;j<n;j++){
    if(ix+46>size || view.getUint32(ix,true)!==0x02014b50) throw badZIP();
    const flags=view.getUint16(ix+8,true), method=view.getUint16(ix+10,true);
    const cmp=view.getUint32(ix+20,true), length=view.getUint32(ix+24,true);
    const nameLen=view.getUint16(ix+28,true), extra=view.getUint16(ix+30,true), comment=view.getUint16(ix+32,true);
    const offset=view.getUint32(ix+42,true), lim=ix+46+nameLen+extra+comment;
    if(lim>size) throw badZIP();
    let name;
    try{ name=utf8.decode(bytes.subarray(ix+46,ix+46+nameLen)); }catch{throw badZIP();}
    ix=lim;
    if(name!=='collection.json' && !suffix(name,/^musique\/[a-z0-9-]+\.mp3$/u)) continue;
    if(table.has(name) || flags&1 || method!==0 || cmp!==length || offset+30>start || offset+30+length>start) throw badZIP();
    table.set(name,{length,offset});
  }
  async function part(name, type) {
    const e=table.get(name);
    if(!e) throw badZIP();
    const h=new DataView(await file.slice(e.offset,e.offset+30).arrayBuffer());
    if(h.byteLength!==30 || h.getUint32(0,true)!==0x04034b50 || h.getUint16(8,true)!==0 || h.getUint16(6,true)&1) throw badZIP();
    const begin=e.offset+30+h.getUint16(26,true)+h.getUint16(28,true);
    if(begin+e.length>start) throw badZIP();
    return file.slice(begin,begin+e.length,type);
  }
  if(!table.has('collection.json') || table.get('collection.json').length>512*1024) throw badZIP();
  let manifest;
  try { manifest=JSON.parse(await (await part('collection.json','application/json')).text()); }
  catch { throw badZIP(); }
  if(manifest.format!=='accord-432-collection' || manifest.version!==1 || !Array.isArray(manifest.titres)) throw badZIP();
  const seen=new Set(), shaSeen=new Set();
  const tracks=manifest.titres.map((x)=>{
    if(!x || !suffix(x.fichier,/^musique\/[a-z0-9-]+\.mp3$/u) || typeof x.sha256!=='string' || !/^[a-f0-9]{64}$/.test(x.sha256) || seen.has(x.fichier) || shaSeen.has(x.sha256) || !table.has(x.fichier) || x.octets!==table.get(x.fichier).length) throw badZIP();
    seen.add(x.fichier); shaSeen.add(x.sha256);
    return {
      path:x.fichier, sha:x.sha256, size:x.octets,
      title:preciseText(x.titre)||'Sans titre', artist:preciseText(x.artiste)||'Artiste inconnu',
      album:preciseText(x.album)||'Collection 432', duration:Number.isFinite(x.duree_secondes)&&x.duree_secondes>0?x.duree_secondes:0,
      source:safeHTTPS(x.url_piste)||safeHTTPS(x.url_source), license:preciseText(x.licence),
      licenseURL:safeHTTPS(x.url_licence), proof:preciseText(x.preuve_accordage)
    };
  });
  if(!tracks.length || seen.size!==table.size-1) throw badZIP();
  return { tracks, blobFor: (track) => part(track.path,'audio/mpeg') };
}
export function localTitle(filename) {
  const base=preciseText(filename.replace(/\.mp3$/i,''))||'Sans titre';
  const sep=base.indexOf(' - ');
  return sep>0 ? {artist:base.slice(0,sep),title:base.slice(sep+3)} : {artist:'Artiste inconnu',title:base};
}
