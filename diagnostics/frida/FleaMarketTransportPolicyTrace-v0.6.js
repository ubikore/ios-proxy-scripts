'use strict';
// FleaMarket 7.29.70 - passive transport / retry trace v0.6.0.
// No return replacement, request edits, security changes, or synthetic failures.
// Logs only exact search host / API, transport endpoint, protocol and retry metadata.
(function () {
  if (typeof ObjC === 'undefined' || !ObjC.available) {
    console.log('[XY6] {"event":"objc-unavailable"}'); return;
  }
  const C = ObjC.classes, HOST = 'g-acs.m.goofish.com';
  const PATH = /^https?:\/\/(?:g-)?acs\.m\.goofish\.com\/gw\/mtop\.taobao\.idlemtopsearch\.search(?:\/|\?|$)/i;
  let hooks = 0, events = 0;
  let last = new Map();
  function out(event, obj) {
    if (events++ >= 350) return;
    console.log('[XY6] ' + JSON.stringify(Object.assign({event, time: Date.now()}, obj || {})));
  }
  function obj(v) {
    try { return v && !(v.isNull && v.isNull()) ? (v.$className ? v : new ObjC.Object(v)) : null; }
    catch (_) { return null; }
  }
  function get(o, k) {
    try { if (!o || !o.respondsToSelector_(ObjC.selector(k))) return null;
      const m = o[k]; if (typeof m !== 'function' || !/^[@#]/.test(m.types || '')) return null;
      return obj(o[k]());
    } catch (_) { return null; }
  }
  function scalar(o,k) {
    try { if (!o || !o.respondsToSelector_(ObjC.selector(k))) return null;
      const m=o[k]; if(typeof m!=='function'||!/^[cCsSiIlLqQB]/.test(m.types||'')) return null;
      const n=Number(o[k]()); return Number.isSafeInteger(n) ? n : null;
    }catch(_){return null;}
  }
  function str(v) {
    try { return v && C.NSString && v.isKindOfClass_(C.NSString) ? v.toString() : null; }
    catch (_) {return null;}
  }
  function ip(v) {
    const s=str(v); if(!s||s.length>64)return null;
    if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(s) && s.split('.').every(x=>Number(x)<=255)) return s;
    return s.includes(':') && /^[0-9a-f:.]+$/i.test(s) ? s : null;
  }
  function proto(v) {
    const s=str(v); return s && /^(?:https?|http\/?[123](?:\.\d)?|h[23]|quic(?:[-_/a-z0-9.]*)|spdy(?:[-_/a-z0-9.]*)|tnet(?:[-_/a-z0-9.]*)|tcp|udp|ssl|tls(?:[-_/a-z0-9.]*))$/i.test(s) ? s : null;
  }
  function isTargetURL(v) {
    if(!v)return false;
    const s=str(v)||str(get(v,'absoluteString')); return !!(s&&PATH.test(s));
  }
  function rc(v) {
    const o=obj(v); if(!o)return null;
    if(o.$className==='NWRequestContext')return o;
    return get(o,'rc')||get(o,'context')||null;
  }
  function target(v) {
    const o=obj(v); if(!o)return false;
    const c=rc(o)||o;
    return ['originURLString','currentURLString','originURL','currentURL','URL'].some(k=>isTargetURL(get(c,k))) ||
      ['request','originRequest','currentRequest'].some(k=>isTargetURL(get(get(c,k),'URL')));
  }
  function fields(o) {
    let c=rc(o)||o, opt=get(c,'option');
    return {connectionType:scalar(opt,'connectionType'), autoRetry:scalar(opt,'isAutoRetry'),
      forceLocalDNS:scalar(opt,'isForceLocalDNS'), retryForbidden:scalar(c,'retryForbidden'),
      retryTimes:scalar(c,'retryTimes'), returned:scalar(c,'returned')};
  }
  function policy(p, depth=0) {
    if(!p||depth>2)return null;
    try {
      if(C.NSArray&&p.isKindOfClass_(C.NSArray)){
        const n=Math.min(Number(p.count()),8), a=[];
        for(let i=0;i<n;i++)a.push(policy(obj(p.objectAtIndex_(i)),depth+1));
        return a;
      }
      const h=str(get(p,'host'));
      const row={cls:p.$className, ip:ip(get(p,'ip')),port:scalar(p,'port'),protocol:proto(get(p,'protocol')),type:scalar(p,'type')};
      if(h===HOST||h==='acs.m.goofish.com')row.host=h;
      const a=get(p,'aisles'); if(a&&depth<2)row.aisles=policy(a,depth+1);
      return row;
    }catch(_){return null;}
  }
  function trace(o,s) {
    return {requestIP:ip(get(o,'ip')),requestPort:scalar(o,'port'),
      sessionIP:ip(get(s,'currentIP')),protocol:proto(get(s,'getProtocol')),
      policy:policy(get(o,'policy')),sessionPolicy:policy(get(s,'policyResult'))};
  }
  function dedup(tag,data,key) {
    let f=JSON.stringify(data), k=tag+'|'+key;
    if(last.get(k)===f)return;
    if(last.size>128)last.clear();last.set(k,f);out(tag,data);
  }
  function hook(cls,sel,enter,leave) {
    try {
      const m=C[cls]&&C[cls]['- '+sel];if(!m)throw Error('missing');
      Interceptor.attach(m.implementation,{
        onEnter(a){try{if(enter)enter.call(this,a);}catch(_){}},
        onLeave(r){try{if(leave)leave.call(this,r);}catch(_){}}
      });hooks++;
    }catch(_){out('hook-unavailable',{cls,sel});}
  }
  hook('NWURLConnection','dispatch:',function(a){
    const c=obj(a[2]); if(!target(c))return;
    this.matched=true;this.info=fields(c);
  },function(r){
    if(this.matched)out('dispatch',Object.assign({},this.info,{selectedClass:obj(r)?.$className||null}));
  });
  hook('NWSPDYSession','sendRequest:',function(a){
    const q=obj(a[2]);if(!target(q))return;
    this.q=q;this.s=obj(a[0]);this.key=q.handle.toString();
    dedup('tnet-send',trace(q,this.s),this.key);
  },function(){
    if(this.q)dedup('tnet-send',trace(this.q,this.s),this.key);
  });
  hook('NWSPDYRequest','setIp:',function(a){
    const q=obj(a[0]);if(!target(q))return;const v=ip(obj(a[2]));
    if(v)out('request-ip',{ip:v,port:scalar(q,'port')});
  });
  hook('NWSPDYRequest','setPort:',function(a){
    const q=obj(a[0]);if(target(q))out('request-port',{ip:ip(get(q,'ip')),port:a[2].toInt32()&65535});
  });
  hook('NWRequestContext','setFirstTransaction:policy:cid:isTunnel:tunnelType:',function(a){
    const c=obj(a[0]);if(target(c))out('first-policy',{policy:policy(obj(a[3])),isTunnel:!!a[5].toInt32(),tunnelType:a[6].toInt32()});
  });
  hook('NWRequestContext','setRetryTransaction:policy:',function(a){
    const c=obj(a[0]);if(target(c))out('retry-policy',{policy:policy(obj(a[3])),state:fields(c)});
  });
  hook('NWTnetConnection','didFailWithError:',function(a){
    const n=obj(a[0]);if(!target(n))return;
    this.c=rc(n);const error=obj(a[2]);
    out('tnet-failure',{code:scalar(error,'code'),state:fields(this.c)});
  },function(){if(this.c)out('after-failure',fields(this.c));});
  hook('NWPolicyGroup','searchPoliciesWithScheme:withType:withResult:',function(a){
    const g=obj(a[0]);const h=str(get(g,'host'));
    if(h===HOST||h==='acs.m.goofish.com')this.h=h;
  },function(r){if(this.h)dedup('host-policy',{host:this.h,policy:policy(obj(r))},this.h);});
  out('ready',{version:'0.6.0-passive',hooks});
})();
