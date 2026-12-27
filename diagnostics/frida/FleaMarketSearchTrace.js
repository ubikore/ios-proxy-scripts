'use strict';
// Read-only, temporary diagnostic for the supplied 7.29.70 IPA.
// No request/response modifications; never prints raw bodies, account IDs, headers or tokens.
if (typeof ObjC === 'undefined' || !ObjC.available) {
  console.log('[XY] Objective-C bridge unavailable; run with Frida CLI on iOS.');
} else {
  const C = ObjC.classes;
  const nil = ptr(0);
  const MAX = 2 * 1024 * 1024;
  const apiRE = /^mtop\.(?:taobao\.idlemtopsearch\.|taobao\.idleitem\.tbsearch|taobao\.idle\.search\.|idle\.ad\.)[a-zA-Z0-9_.-]*$/i;
  const selectors = ['apiName','getApiName','mtopApiName','api','request','originRequest','mtopRequest','extRequest'];
  function obj(x) { try { if (!x || (x.isNull && x.isNull())) return null; return x.$className ? x : new ObjC.Object(x); } catch (_) { return null; } }
  function get(o,k) { try { if (o && o.respondsToSelector_(ObjC.selector(k))) return obj(o[k]()); } catch (_) {} return null; }
  function string(o) { try { return o && o.isKindOfClass_(C.NSString) ? o.toString() : null; } catch (_) {return null;} }
  function apiOf(v,depth=0) {
    const o=obj(v); if (!o || depth>2) return null;
    const direct=string(o); if(direct) return apiRE.test(direct)?direct:null;
    for(const k of selectors){ const x=get(o,k); if(x){ const r=apiOf(x,depth+1); if(r)return r; } }
    return null;
  }
  function parse(v){
    const o=obj(v); if(!o)return null;
    try{
      if(o.isKindOfClass_(C.NSString)){
        if(Number(o.length())>MAX)return null;
        return JSON.parse(o.toString());
      }
      let d=o;
      if(o.isKindOfClass_(C.NSDictionary)||o.isKindOfClass_(C.NSArray)){
        if(!C.NSJSONSerialization.isValidJSONObject_(o))return null;
        d=C.NSJSONSerialization.dataWithJSONObject_options_error_(o,0,nil);
      }
      if(!d || !d.isKindOfClass_(C.NSData))return null;
      const n=Number(d.length()); if(n<2||n>MAX)return null;
      return JSON.parse(d.bytes().readUtf8String(n));
    }catch(_){return null;}
  }
  const own=(x,k)=>x!==null&&typeof x==='object'&&Object.prototype.hasOwnProperty.call(x,k);
  function stats(x){
    const out={topKeys:Object.keys(x||{}).slice(0,24),lists:[]};
    const candidates=[['data.resultList',x?.data?.resultList],['resultList',x?.resultList],['data.items',x?.data?.items],['data.cards',x?.data?.cards]];
    for(const [path,arr] of candidates){
      if(!Array.isArray(arr))continue;
      const types={item:0,taoke:0,mamaad:0,alimamaad:0,ad:0,missing:0,other:0};
      let marked=0,flagPresent=0,adVO=0;
      for(const row of arr){
        const main=row?.data?.item?.main ?? row?.item?.main;
        const ex=main?.exContent;
        if(own(ex,'isAliMaMaAD')){
          flagPresent++;
          if(/^(true|1)$/i.test(String(ex.isAliMaMaAD)))marked++;
        }
        if(own(main,'alimamaADVO')||own(ex,'alimamaADVO'))adVO++;
        const t=main?.clickParam?.args?.biz_type;
        const key=t==null?'missing':String(t).toLowerCase();
        types[own(types,key)?key:'other']++;
      }
      out.lists.push({path,count:arr.length,flagPresent,marked,adVO,bizTypes:types});
    }
    return out;
  }
  function emit(label,api,data){
    if(!api)return;
    const j=parse(data);
    console.log('[XY] '+JSON.stringify({event:label,api,parsed:!!j, ...(j&&typeof j==='object'?stats(j):{})}));
  }
  let count=0;
  function hook(cls,sel,onEnter){
    try{
      const m=C[cls]&&C[cls]['- '+sel];
      if(!m){console.log('[XY] unavailable '+cls+' '+sel);return;}
      Interceptor.attach(m.implementation,{onEnter(args){try{onEnter(args);}catch(_){} }});
      count++; console.log('[XY] hooked '+cls+' '+sel);
    }catch(e){console.log('[XY] unavailable '+cls+' '+sel);}
  }
  hook('MtopService','async_call:delegate:startFilter:',a=>{const api=apiOf(a[2]);if(api)console.log('[XY] request '+api);});
  hook('MtopExtResponse','parseBodyJson:request:HTTPStatuCode:',a=>emit('parseBodyJson',apiOf(a[3]),a[2]));
  hook('MtopExtResponse','initWithHTTPStatuCode:HTTPHeaders:HTTPBody:request:',a=>emit('HTTPBody',apiOf(a[5]),a[4]));
  hook('MtopStreamResponse','initWithRequest:data:streamId:',a=>emit('streamResponse',apiOf(a[2]),a[3]));
  hook('MtopService','respStream:data:respId:',a=>emit('respStream',apiOf(a[2]),a[3]));
  console.log('[XY] ready; hooks='+count+'; search a new keyword and scroll.');
}
