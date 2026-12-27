'use strict';
// FleaMarket scoped transport selection experiment v0.5.0. Only exact search dispatch; no payload, signing, TLS or global changes.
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
  // Transport diagnostic: only log host, recognized API name, classes and protocol enum.
  // Full URL/query, headers and address identifiers are never emitted.
  const transportGetters=['connection','connectionType','connType','protocol','protocolType','transport','transportType','networkProtocol','usedProtocol'];
  const urlGetters=['URL','url','currentURL','originURL','currentURLString','originURLString','requestURL','requestUrl','getURL','getUrl','URLRequest','urlRequest','httpRequest','request','originRequest','originalRequest','mtopRequest','nwRequest','response'];
  const candidates=/^(?:[a-z0-9-]+\.)*(?:goofish\.com|taobao\.com)$/i;
  function urlInfo(value){
    const o=obj(value);if(!o)return null;
    let s=null;
    if(is(o,'NSString'))s=o.toString();
    else if(is(o,'NSURL')){const t=get(o,'absoluteString');if(t&&is(t,'NSString'))s=t.toString();}
    if(!s)return null;
    const m=/^([a-z][a-z0-9+.-]*):\/\/([^/?#]+)([^?#]*)/i.exec(s);
    if(!m)return null;
    const h=m[2].replace(/:\d+$/,'').toLowerCase();
    const a=/\b(mtop(?:\.[a-z0-9_-]+){2,})\b/i.exec(m[3]);
    const api=a&&apiRE.test(a[1])?a[1]:null;
    if(!candidates.test(h)&&!api)return null;
    // A numeric address is useful only when the path positively identifies the API.
    if(!/^[a-z0-9.-]{1,253}$/i.test(h))return null;
    return {scheme:m[1].toLowerCase(),host:h,api};
  }
  function findURL(root){
    const visited=new Set();let budget=40;
    function walk(v,d){
      const o=obj(v);if(!o||d>3||budget--<=0)return null;
      const h=o.handle?.toString();if(h){if(visited.has(h))return null;visited.add(h);}
      const u=urlInfo(o);if(u)return u;
      for(const k of urlGetters){const a=get(o,k);if(a){const r=walk(a,d+1);if(r)return r;}}
      return null;
    }
    return walk(root,0);
  }
  function metadata(o){
    const r={}; if(!o)return r;
    for(const k of transportGetters){
      try{
        if(!o.respondsToSelector_(ObjC.selector(k)))continue;
        const fn=o[k];if(typeof fn!=='function')continue;
        const sig=typeof fn.types==='string'?fn.types:'';
        if(/^[cCsSiIlLqQB]/.test(sig)){
          const v=Number(o[k]());if(Number.isFinite(v)&&v>=-1&&v<65536)r[k]=v;
          continue;
        }
        if(!/^[@#]/.test(sig))continue;
        const v=get(o,k);if(!v)continue;
        if(is(v,'NSString')){
          const z=v.toString();
          if(/^(?:http(?:[123]|\/?[123](?:\.\d)?)?|https|h2|h3|quic|spdy(?:\/\d(?:\.\d)?)?|tnet|tcp|udp|ssl|tls|long|short|unknown)$/i.test(z))r[k]=z;
        }else if(is(v,'NSNumber')){const n=Number(v.intValue());if(Number.isFinite(n)&&n>=-1&&n<65536)r[k]=n;}
        else r[k]={class:v.$className};
      }catch(_){}
    }
    return r;
  }
  let transportBusy=false;
  function transport(source,root,related){
    if(Date.now()>searchUntil||busy||transportBusy)return;
    transportBusy=true;
    try{
    const a=obj(root),b=obj(related);if(!a&&!b)return;
    tick(source);
    const url=findURL(a)||findURL(b), api=apiOf(a)||apiOf(b)||url?.api||null;
    if(api&&!searchRE.test(api))return;
    if(!api&&!url)return;
    const row={event:'transport',source,api:api||null,association:api?'identified':'host-only',url:url||null,requestClass:a?.$className||null,relatedClass:b?.$className||null,transport:metadata(a),relatedTransport:metadata(b)};
    const fp=JSON.stringify(row);const now=Date.now();
    if(now-(recent.get(fp)||0)<250)return;
    recent.set(fp,now);if(recent.size>80)recent.clear();
    log(row);
    }finally{transportBusy=false;}
  }
  function tick(source){counters[source]=(counters[source]||0)+1;}
  function callback(source,args,reqIndex,bodyIndex){
    if(Date.now()>searchUntil||busy)return;
    tick(source);
    const api=apiOf(args[reqIndex])||apiOf(args[0])||null;
    if(api&&!searchRE.test(api))return;
    if(!inspect(source,args[bodyIndex],api)&&api)log({event:'callback',source,api,bodyClass:obj(args[bodyIndex])?.$className||null});
  }
  // Native dispatch disassembly: option.connectionType == 0 reaches NWHttpConnection.
  // Overwrite the getter only inside dispatch for the exact search context and option object.
  // The underlying option object itself and all other callers remain unchanged.
  const testApi='mtop.taobao.idlemtopsearch.search', scopes=new Map();
  let getterHooked=false;
  function currentScope(t){const a=scopes.get(t);return a&&a[a.length-1]||null;}
  function pushScope(t,s){const a=scopes.get(t)||[];a.push(s);scopes.set(t,a);}
  function popScope(t,s){const a=scopes.get(t);if(!a)return;const i=a.lastIndexOf(s);if(i>=0)a.splice(i,1);if(!a.length)scopes.delete(t);}
  try{
    const m=C.NWConnectionOption['- connectionType'];
    if(!m||typeof m.types!=='string'||!/^i/.test(m.types))throw Error('unexpected getter signature');
    Interceptor.attach(m.implementation,{
      onEnter(a){try{
        const s=currentScope(this.threadId);
        const o=obj(a[0]);
        if(s&&s.option&&o&&o.handle.equals(s.option))this.xyScope=s;
      }catch(_){}},
      onLeave(v){try{
        const s=this.xyScope;if(!s)return;
        const from=v.toInt32();
        v.replace(ptr(0));s.overrides++;
        if(s.overrides<=4)log({event:'dispatch-override',api:testApi,before:from,after:0});
      }catch(_){}}
    });getterHooked=true;installed++;log({event:'hook',cls:'NWConnectionOption',sel:'connectionType',role:'scoped-test'});
  }catch(_){log({event:'unavailable',cls:'NWConnectionOption',sel:'connectionType',role:'scoped-test'});}
  try{
    const m=C.NWURLConnection['- dispatch:'];
    if(!getterHooked||!m||typeof m.types!=='string'||!/^@/.test(m.types))throw Error('unexpected dispatch signature');
    Interceptor.attach(m.implementation,{
      onEnter(a){try{
        const ctx=obj(a[2]);
        // Prevent nested unrelated dispatches from seeing an outer search scope.
        const scope={option:null,overrides:0};
        this.xyScope=scope;pushScope(this.threadId,scope);
        if(!is(ctx,'NWRequestContext'))return;
        const url=findURL(ctx), api=url?.api||apiOf(ctx)||null;
        if(api!==testApi)return;
        const opt=get(ctx,'option');
        if(!is(opt,'NWConnectionOption')){
          log({event:'dispatch-scope',status:'unexpected option class',api,cls:opt?.$className||null});return;
        }
        scope.option=opt.handle;
        log({event:'dispatch-scope',status:'armed',api,optionClass:opt.$className,url});
      }catch(_){}},
      onLeave(v){try{
        const s=this.xyScope;if(!s)return;
        if(s.option)log({event:'dispatch-result',api:testApi,overrides:s.overrides,selectedClass:obj(v)?.$className||null});
      }catch(_){}finally{if(this.xyScope)popScope(this.threadId,this.xyScope);}}
    });installed++;log({event:'hook',cls:'NWURLConnection',sel:'dispatch:',role:'scoped-test'});
  }catch(_){log({event:'unavailable',cls:'NWURLConnection',sel:'dispatch:',role:'scoped-test'});}
  hook('MtopService','-','async_call:delegate:startFilter:',{enter(a){
    const api=apiOf(a[2]);if(!api)return;
    log({event:'request',api});
    if(searchRE.test(api)){searchUntil=Date.now()+60000;lastApi=api;}
  }});
  hook('MtopExtRequestHelper','+','printRequestFinishInfo:response:',{enter(a){callback('finishInfo',a,2,3);}});
  hook('MtopApiRequestDelegateImpl','-','requestSuccess:',{enter(a){callback('requestSuccess',a,2,2);}});
  hook('MtopService','-','requestFinished:',{enter(a){transport('Mtop.requestFinished',a[2],null);callback('requestFinished',a,2,2);}});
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
  hook('NWRequestContext','-','initWithRequest:withConnection:withOption:withDelegate:withDelegateQueue:',{enter(a){transport('NWRequestContext',a[2],a[3]);}});
  hook('NWSPDYRequest','-','initWithURLRequest:requestId:URLConnection:hostSessionMgr:delegate:',{enter(a){transport('NWSPDYRequest.init',a[2],null);}});
  hook('NWSPDYSession','-','sendRequest:',{enter(a){transport('NWSPDYSession.sendRequest',a[2],a[0]);}});
  hook('NWTnetConnection','-','initWithRequest:',{enter(a){transport('NWTnetConnection.init',a[2],null);}});
  hook('NWTnetConnection','-','didReceiveResponse',{enter(a){transport('NWTnetConnection.response',a[0],null);}});
  hook('NWHttpConnection','-','updateRequest:withPolicy:',{enter(a){transport('NWHttpConnection.update',a[2],a[0]);}});
  setInterval(()=>{if(Date.now()<searchUntil)log({event:'summary',parsedCount,counters});},10000);
  log({event:'ready',version:'0.5.0-dispatch',hooks:installed});
}
