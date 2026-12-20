// TiebaAds V1.2.0 — ubikore
// Schema field numbers verified against TBClient 23.0.1 descriptors.
// Wire-level edits: preserve unknown fields and every untouched byte. No protobuf runtime.
(function () {
  "use strict";
  const MAX=16*1024*1024, MAX_FIELDS=200000;
  const opts=typeof $argument==="object"&&$argument?$argument:{};
  const enabled=k=>opts[k]===true;
  const recommend=opts.hideRecForum!==false;
  const u8=x=>x instanceof Uint8Array?x:x instanceof ArrayBuffer?new Uint8Array(x):null;
  function readVar(b,p,small) {
    let value=0, factor=1, nonzero=false;
    for(let i=0;i<10;i++){
      if(p>=b.length)throw Error("truncated varint");
      const c=b[p++];nonzero=nonzero||!!(c&127);
      if(i<7)value+=(c&127)*factor;
      if(!(c&128)){
        if(i===9&&c>1)throw Error("varint overflow");
        if(small&&(!Number.isSafeInteger(value)||i>=5||value>0xffffffff))throw Error("large tag/length");
        return {p,value,nonzero};
      }
      factor*=128;
    }throw Error("bad varint");
  }
  function varint(n){const a=[];while(n>=128){a.push((n%128)|128);n=Math.floor(n/128);}a.push(n);return new Uint8Array(a);}
  function parse(b){
    const fields=[];let p=0;
    while(p<b.length){
      if(fields.length>=MAX_FIELDS)throw Error("too many fields");
      const s=p,t=readVar(b,p,true),n=Math.floor(t.value/8),w=t.value%8;
      p=t.p;if(!n||n>536870911)throw Error("bad tag");
      const tagEnd=p;let data=null, nz=false;
      if(w===0){const k=readVar(b,p,false);p=k.p;nz=k.nonzero;}
      else if(w===2){const k=readVar(b,p,true);p=k.p;if(k.value>b.length-p)throw Error("truncated field");data=b.subarray(p,p+k.value);p+=k.value;}
      else if(w===1)p+=8;
      else if(w===5)p+=4;
      else throw Error("unsupported wire type");
      if(p>b.length)throw Error("truncated fixed");
      fields.push({n,w,data,nz,raw:b.subarray(s,p),tag:b.subarray(s,tagEnd)});
    }return fields;
  }
  function concat(a){let n=0;for(const b of a)n+=b.length;const out=new Uint8Array(n);let p=0;for(const b of a){out.set(b,p);p+=b.length;}return out;}
  const hasFlag=(b,n)=>parse(b).some(f=>f.n===n&&f.w===0&&f.nz);
  const hasText=(b,n)=>parse(b).some(f=>f.n===n&&f.w===2&&f.data.length>0);
  // rules return null to remove or a byte array to replace a length-delimited field; undefined keeps raw bytes.
  function edit(b,rule){
    let changed=false; const out=[];
    for(const f of parse(b)){
      const v=rule(f);
      if(v===null){changed=true;continue;}
      if(v===undefined||v===f.data){out.push(f.raw);continue;}
      if(f.w!==2)throw Error("invalid length-delimited replacement");
      changed=true;out.push(f.tag,varint(v.length),v);
    }return changed?concat(out):b;
  }
  function keep(f,numbers,w){return numbers.includes(f.n)&&f.w===w?null:undefined;}
  function app(b){return edit(b,f=>keep(f,[30,34,35,38],2));}
  function banner(b){return edit(b,f=>{
    if(f.w!==2)return;
    if([5,6,7].includes(f.n))return null;
    if(f.n===1)return hasText(f.data,12)?null:app(f.data);
  });}
  function post(b){return edit(b,f=>keep(f,[54,55,67],2));}
  function thread(b){return edit(b,f=>{
    if(f.w===2&&[110,183,201,262,263,266].includes(f.n))return null;
    if(f.w===0&&f.n===216)return null;
  });}
  function threadList(f,video=false){return hasFlag(f.data,59)||hasText(f.data,193)&&parse(f.data).some(x=>x.n===201&&x.w===2)||(enabled("hideLive")&&hasText(f.data,113))||(video&&enabled("hideVideo")&&hasText(f.data,79))?null:thread(f.data);}
  // Exact ASCII comparison of known structural fields, not scanning arbitrary post text.
  function eqAscii(b,s){return b.length===s.length&&b.every((v,i)=>v===s.charCodeAt(i));}
  function sub(b,n){return parse(b).filter(f=>f.n===n&&f.w===2).map(f=>f.data);}
  function textField(b,n,s){return sub(b,n).some(x=>eqAscii(x,s));}
  function dropLayout(b){
    // Captured TBClient layout: LayoutFactory.15 -> field 4 -> field 1 = recommend_forum.
    // Optional hotspot marker uses the same bounded path; no global byte substring matching.
    if((recommend||enabled("hideHotTopic"))&&sub(b,15).some(x=>sub(x,4).some(y=>(recommend&&textField(y,1,"recommend_forum"))||(enabled("hideHotTopic")&&textField(y,1,"hot_topic_card")))))return true;
    if(enabled("hideHotDiscuss")||enabled("hideLive"))return sub(b,2).some(x=>sub(x,5).some(kv=>(enabled("hideHotDiscuss")&&textField(kv,1,"card_type")&&textField(kv,2,"comment_live_card"))||(enabled("hideLive")&&textField(kv,1,"is_live_card")&&textField(kv,2,"1"))));
    return false;
  }
  function pageData(b){return edit(b,f=>{if(f.n!==2||f.w!==2)return;try{return dropLayout(f.data)?null:undefined;}catch(_){return undefined;}});}
  function postList(f){return hasFlag(f.data,96)?null:post(f.data);}
  function pb(b){return edit(b,f=>{
    if(f.w===2){
      if([55,64,113].includes(f.n))return null; // floating_icon, ad_info
      if(f.n===6)return postList(f);
      if([38,97].includes(f.n))return post(f.data); // never delete first floor
      if(f.n===8)return thread(f.data); // never delete original thread
      if([30,59].includes(f.n))return threadList(f);
      if(f.n===12)return banner(f.data);
    }
    if(f.w===0&&f.n===61)return null;
  });}
  // cmd=309751 uses PbList, NOT PbPage; field numbers differ substantially.
  function pbList(b){return edit(b,f=>{
    if(f.w===2){
      if([33,42].includes(f.n))return null; // promotional live card, floating_icon
      if(f.n===1)return thread(f.data);
      if(f.n===6)return post(f.data); // first_floor: preserve the post itself
      if(f.n===7)return postList(f);
      if(f.n===24)return banner(f.data);
    }
    if(f.w===0&&f.n===25)return null;
  });}
  function frs(b){return edit(b,f=>{
    if(f.w===2){
      if(f.n===7)return threadList(f);
      if(f.n===2)return edit(f.data,x=>x.n===33&&x.w===2?banner(x.data):undefined);
      if(f.n===23&&hasFlag(f.data,13))return null;
      if([113,116].includes(f.n))return null;
      if(f.n===126)return pageData(f.data);
    }
    if(f.w===0&&f.n===108)return null;
  });}
  function personalized(b){return edit(b,f=>{
    if(f.w===2&&f.n===2)return threadList(f,true);
    if(f.w===2&&f.n===9)return banner(f.data);
    if(f.w===2&&f.n===17)return null;
    if(f.w===0&&f.n===25)return null;
  });}
  function threadlist(b){return edit(b,f=>{
    if(f.w===2&&f.n===1)return threadList(f);
    if(f.w===2&&f.n===3)return banner(f.data);
    if(f.w===2&&f.n===6)return null;
    
  });}
  function general(b){return edit(b,f=>{
    if(f.w===2&&f.n===1)return threadList(f);
    if(f.w===2&&f.n===10)return hasText(f.data,12)?null:app(f.data);
    if(f.w===2&&f.n===12)return null;
    
  });}
  const rules={
    "/c/f/ad/getFeedAd":b=>edit(b,f=>keep(f,[1,2,3,4],2)),
    "/c/b/ad/adBid":b=>edit(b,f=>keep(f,[1,2],2)),
    "/c/f/pb/page":pb,"/c/f/pb/firstPage":pb,
    "/c/f/frs/page":frs,"/c/f/excellent/personalized":personalized,
    "/c/f/frs/threadlist":threadlist,"/c/f/frs/generalTabList":general
  };
  try{
    if(Number($response.status)!==200)return $done({});
    const path=String($request.url).split("?")[0].replace(/^https?:\/\/[^/]+/i,"");
    let fn=rules[path];
    if(path==="/c/f/pb/page"||path==="/c/f/pb/firstPage"){
      const m=String($request.url).match(/[?&]cmd=(\d+)(?:&|$)/);
      if(!m||!["309751","302001"].includes(m[1]))return $done({});
      fn=m[1]==="309751"?pbList:pb;
    }
    const b=u8($response.body);
    if(!fn||!b||!b.length||b.length>MAX)return $done({});
    // Only the verified response envelope: error(1), data(2). Preserve error/unknown fields.
    const top=parse(b);
    if(top.filter(f=>f.n===2&&f.w===2).length!==1)return $done({});
    if(top.some(f=>f.n===1&&f.w===2&&hasFlag(f.data,1)))return $done({});
    const out=edit(b,f=>f.n===2&&f.w===2?fn(f.data):undefined);
    return $done(out===b?{}:{body:out});
  }catch(_){console.log("TiebaAds protobuf: unrecognized response; unchanged");return $done({});}
})();

