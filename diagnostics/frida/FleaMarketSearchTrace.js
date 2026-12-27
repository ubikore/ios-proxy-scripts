'use strict';
// FleaMarket search trace v0.2.0. Read-only; no raw response values, credentials or request parameters logged.
if (typeof ObjC === 'undefined' || !ObjC.available) {
  console.log('[XY] Objective-C bridge unavailable.');
} else {
  const C=ObjC.classes, nil=ptr(0), MAX=4*1024*1024;
  const apiRE=/^mtop\.(?:taobao\.idlemtopsearch\.|taobao\.idleitem\.tbsearch|taobao\.idle\.search\.|idle\.ad\.)[a-zA-Z0-9_.-]*$/i;
  const searchRE=/^mtop\.taobao\.(?:idlemtopsearch\.(?:search|main\.item\.search|idleitem\.tbsearch)|idleitem\.tbsearch)$/i;
  const requestNames=['apiName','getApiName','mtopApiName','api','request','originRequest','mtopRequest','extRequest'];
  const bodyNames=['responseJSON','responseData','responseBody','jsonObject','data','result','rawData','body','response','toArrayOrNSDictionary'];
  let searchUntil=0, lastApi=null, busy=false, installed=0, parsedCount=0;
  const counters={}, recent=new Map();
  const own=(o,k)=>o!==null&&typeof o==='object'&&Object.prototype.hasOwnProperty.call(o,k);
  function log(x){console.log('[XY2] '+JSON.stringify(x));}
  function obj(v){try{if(!v||(v.isNull&&v.isNull()))return null;return v.$className?v:new ObjC.Object(v);}catch(_){return null;}}
  function is(o,c){try{return !!(o&&C[c]&&o.isKindOfClass_(C[c]));}catch(_){return false;}}
  function get(o,k){try{
    if(!o||!o.respondsToSelector_(ObjC.selector(k)))return null;
    const fn=o[k];if(typeof fn!=='function')return null;
    // Do not invoke getters declared to return scalar types.
    if(typeof fn.types==='string'&&!/^[@#]/.test(fn.types))return null;
    if(typeof fn.returnType==='string'&&/^(?:void|bool|u?int|float|double|long|ulong|char|uchar|short|ushort)/.test(fn.returnType))return null;
    return obj(o[k]());
  }catch(_){return null;}}
  function apiOf(v,d=0){
    const o=obj(v);if(!o||d>2)return null;
    if(is(o,'NSString')){const s=o.toString();return apiRE.test(s)?s:null;}
    for(const k of requestNames){const x=get(o,k);if(x){const a=apiOf(x,d+1);if(a)return a;}}
    return null;
  }
  function fromData(o){
    if(!is(o,'NSData'))return null;
    const n=Number(o.length());if(n<2||n>MAX)return null;
    try{return JSON.parse(o.bytes().readUtf8String(n));}catch(_){return null;}
  }
  function dictGet(o,k){try{return obj(o.objectForKey_(k));}catch(_){return null;}}
  const listNames=['resultList','items','cards','itemList','feedsList','feedList','list'];
  const containers=['data','result','response','body','resultData','searchResult'];
  function isCandidate(o,d=0){
    if(!o||d>3||!is(o,'NSDictionary'))return false;
    for(const k of listNames)if(is(dictGet(o,k),'NSArray'))return true;
    for(const k of containers)if(isCandidate(dictGet(o,k),d+1))return true;
    return false;
  }
  function toJSON(v,strict){
    const o=obj(v);if(!o)return null;
    try{
      if(is(o,'NSData'))return strict?null:fromData(o);
      if(is(o,'NSString')){if(strict||Number(o.length())>MAX)return null;return JSON.parse(o.toString());}
      if(!is(o,'NSDictionary')&&!is(o,'NSArray'))return null;
      if(strict&&!isCandidate(o))return null;
      if(!C.NSJSONSerialization.isValidJSONObject_(o))return null;
      return fromData(obj(C.NSJSONSerialization.dataWithJSONObject_options_error_(o,0,nil)));
    }catch(_){return null;}
  }
  const positive=v=>v===true||v===1||typeof v==='string'&&/^(?:true|1)$/i.test(v);
  function listStats(arr,path){
    const counts={item:0,taoke:0,mamaad:0,alimamaad:0,ad:0,missing:0,other:0};
    const paths={}, flags={}, keys={};
    let explicitAd=0, knownShape=0;
    function walk(x,p,d){
      if(!x||typeof x!=='object'||d>7||Array.isArray(x))return;
      for(const k of Object.keys(x)){
        if(!/^[A-Za-z_][A-Za-z0-9_]{0,64}$/.test(k))continue;
        const key=p?p+'.'+k:k;const val=x[k];
        if(/^(?:isAliMaMaAD|isMamaAd|isAd|alimamaADVO|mamaAd|adTrack|adType|adCid|biz_type)$/i.test(k)){
          paths[key]=(paths[key]||0)+1;
          if(/^(?:isAliMaMaAD|isMamaAd|isAd)$/i.test(k)&&positive(val))flags[key]=(flags[key]||0)+1;
        }
        if(!Array.isArray(val))walk(val,key,d+1);
      }
    }
    for(const row of arr.slice(0,200)){
      const main=row?.data?.item?.main??row?.item?.main??row?.main;
      if(main)knownShape++;
      if(positive(main?.exContent?.isAliMaMaAD))explicitAd++;
      const t=main?.clickParam?.args?.biz_type??row?.biz_type;
      const k=t==null?'missing':String(t).toLowerCase();
      counts[own(counts,k)?k:'other']++;
      if(row&&typeof row==='object')for(const a of Object.keys(row))if(/^[A-Za-z_][A-Za-z0-9_]{0,64}$/.test(a))keys[a]=(keys[a]||0)+1;
      walk(row,'',0);
    }
    return {path,count:arr.length,examined:Math.min(arr.length,200),knownShape,explicitAd,bizTypes:counts,cardKeys:keys,fieldPaths:paths,positiveFlags:flags};
  }
  function shapes(j){
    const out=[];
    function scan(x,p,d){
      if(!x||typeof x!=='object'||d>4||Array.isArray(x))return;
      for(const k of listNames)if(Array.isArray(x[k]))out.push(listStats(x[k],p?p+'.'+k:k));
      for(const k of containers)if(x[k]&&typeof x[k]==='object')scan(x[k],p?p+'.'+k:k,d+1);
    }
    scan(j,'',0);
    if(Array.isArray(j))out.push(listStats(j,'$'));
    return out;
  }
  function emit(source,api,v,strict=false){
    if(busy||Date.now()>searchUntil)return false;
    busy=true;
    try{
      const j=toJSON(v,strict);if(!j||typeof j!=='object')return false;
      const lists=shapes(j);if(!lists.length)return false;
      // On the generic JSON hook, suppress unrelated lists lacking search/card evidence.
      const relevant=lists.some(x=>x.path.endsWith('resultList')||x.knownShape>0||Object.keys(x.fieldPaths).length>0);
      if(!relevant&&!searchRE.test(api||''))return false;
      const fp=JSON.stringify(lists);
      const now=Date.now(), then=recent.get(fp)||0;
      if(now-then<300)return true;
      recent.set(fp,now);if(recent.size>80)recent.clear();
      parsedCount++;log({event:'response-shape',source,api:api||null,nearSearch:lastApi,lists});
      return true;
    }catch(_){return false;}finally{busy=false;}
  }
  function inspect(source,v,api,depth=0){
    if(depth>2||Date.now()>searchUntil||busy)return false;
    const o=obj(v);if(!o)return false;
    if(emit(source,api,o,false))return true;
    if(is(o,'NSDictionary')||is(o,'NSArray')||is(o,'NSData')||is(o,'NSString'))return false;
    for(const k of bodyNames){const x=get(o,k);if(x&&inspect(source+'.'+k,x,api,depth+1))return true;}
    return false;
  }
  function hook(cls,sign,sel,handlers){
    try{const m=C[cls]&&C[cls][sign+' '+sel];if(!m)throw Error('not present');
      Interceptor.attach(m.implementation,{
        onEnter(args){try{if(handlers.enter)handlers.enter.call(this,args);}catch(_){}},
        onLeave(v){try{if(handlers.leave)handlers.leave.call(this,v);}catch(_){}}
      });installed++;log({event:'hook',cls,sel});
    }catch(_){log({event:'unavailable',cls,sel});}
  }
  function tick(source){counters[source]=(counters[source]||0)+1;}
  function callback(source,args,reqIndex,bodyIndex){
    if(Date.now()>searchUntil||busy)return;
    tick(source);
    const api=apiOf(args[reqIndex])||apiOf(args[0])||null;
    if(api&&!searchRE.test(api))return;
    if(!inspect(source,args[bodyIndex],api)&&api)log({event:'callback',source,api,bodyClass:obj(args[bodyIndex])?.$className||null});
  }
  hook('MtopService','-','async_call:delegate:startFilter:',{enter(a){
    const api=apiOf(a[2]);if(!api)return;
    log({event:'request',api});
    if(searchRE.test(api)){searchUntil=Date.now()+60000;lastApi=api;}
  }});
  hook('MtopExtRequestHelper','+','printRequestFinishInfo:response:',{enter(a){callback('finishInfo',a,2,3);}});
  hook('MtopApiRequestDelegateImpl','-','requestSuccess:',{enter(a){callback('requestSuccess',a,2,2);}});
  hook('MtopService','-','requestFinished:',{enter(a){callback('requestFinished',a,2,2);}});
  hook('MtopExtResponse','-','initWithHTTPStatuCode:HTTPHeaders:HTTPBody:request:',{enter(a){callback('HTTPBody',a,5,4);}});
  hook('MtopExtResponse','-','parseBodyJson:request:HTTPStatuCode:',{enter(a){callback('parseBodyJson',a,3,2);}});
  hook('MtopStreamResponse','-','initWithRequest:data:streamId:',{enter(a){callback('streamResponse',a,2,3);}});
  hook('MtopService','-','respStream:data:respId:',{enter(a){callback('respStream',a,2,3);}});
  hook('MtopExtResponse','-','toArrayOrNSDictionary',{enter(a){
    this.xyApi=apiOf(a[0]);this.xyActive=Date.now()<searchUntil&&!busy;
  },leave(v){if(this.xyActive){tick('toArrayOrNSDictionary');if(!this.xyApi||searchRE.test(this.xyApi))emit('toArrayOrNSDictionary',this.xyApi,v,true);}}});
  hook('NSJSONSerialization','+','JSONObjectWithData:options:error:',{leave(v){
    if(Date.now()<searchUntil&&!busy){tick('NSJSONSerialization');emit('NSJSONSerialization',null,v,true);}
  }});
  hook('NSJSONSerialization','+','JSONObjectWithStream:options:error:',{leave(v){
    if(Date.now()<searchUntil&&!busy){tick('NSJSONStream');emit('NSJSONStream',null,v,true);}
  }});
  setInterval(()=>{if(Date.now()<searchUntil)log({event:'summary',parsedCount,counters});},10000);
  log({event:'ready',version:'0.2.0',hooks:installed});
}
