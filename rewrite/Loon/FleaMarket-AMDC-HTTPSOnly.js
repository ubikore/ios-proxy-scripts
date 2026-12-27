// FleaMarket AMDC HTTPS preference — narrowly scoped response edit.
(() => {
  const targets = new Set(["acs.m.goofish.com", "g-acs.m.goofish.com"]);
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function unpack(s) {
    const t=s.replace(/\s/g,"");
    if (!t.length || t.length%4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(t)) throw Error("not base64");
    let out="";
    for(let i=0;i<t.length;i+=4) {
      const a=alphabet.indexOf(t[i]),b=alphabet.indexOf(t[i+1]);
      const c=t[i+2]==="="?0:alphabet.indexOf(t[i+2]);
      const d=t[i+3]==="="?0:alphabet.indexOf(t[i+3]);
      const n=(a<<18)|(b<<12)|(c<<6)|d;
      out+="%"+((n>>16)&255).toString(16).padStart(2,"0");
      if(t[i+2]!=="=") out+="%"+((n>>8)&255).toString(16).padStart(2,"0");
      if(t[i+3]!=="=") out+="%"+(n&255).toString(16).padStart(2,"0");
    }
    return decodeURIComponent(out);
  }
  function pack(s) {
    const t=encodeURIComponent(s); const bytes=[];
    for(let i=0;i<t.length;i++) {
      if(t[i]==="%"){bytes.push(parseInt(t.slice(i+1,i+3),16));i+=2;}
      else bytes.push(t.charCodeAt(i));
    }
    let out="";
    for(let i=0;i<bytes.length;i+=3) {
      const n=(bytes[i]<<16)|((bytes[i+1]||0)<<8)|(bytes[i+2]||0);
      out+=alphabet[(n>>18)&63]+alphabet[(n>>12)&63]+(i+1<bytes.length?alphabet[(n>>6)&63]:"=")+(i+2<bytes.length?alphabet[n&63]:"=");
    }
    return out;
  }
  try {
    const url=$request.url||"";
    if(!/^http:\/\/(?:\d{1,3}\.){3}\d{1,3}(?::80)?\/amdc\/mobileDispatch\?/.test(url) ||
       !/[?&]appkey=12431167(?:&|$)/.test(url) ||
       !/[?&]appVersion=7\.29\.70(?:&|$)/.test(url) ||
       typeof $response.body!=="string") { $done({});return; }
    let raw=$response.body.trim(),obj,depth=0;
    for(;depth<=2;depth++) {
      try {obj=JSON.parse(raw);break;} catch(e) {if(depth===2) throw e;raw=unpack(raw);}
    }
    if(!obj || obj.code!==1000 || !Array.isArray(obj.dns)) {$done({});return;}
    let removed=0,hosts=0;
    for(const entry of obj.dns) {
      if(!entry || !targets.has(entry.host) || !Array.isArray(entry.servers)) continue;
      let changed=false;
      for(const server of entry.servers) {
        if(!server || !Array.isArray(server.channels)) continue;
        for(const ch of server.channels) {
          if(!ch || !Array.isArray(ch.attributes) || !ch.attributes.some(a=>a&&a.protocol==="https"&&a.port===443)) continue;
          const keep=ch.attributes.filter(a=>!a||!["http2","http3"].includes(a.protocol));
          const n=ch.attributes.length-keep.length;
          if(n){ch.attributes=keep;removed+=n;changed=true;}
        }
      }
      if(changed)hosts++;
    }
    if(!removed){$done({});return;}
    let body=JSON.stringify(obj);
    for(let i=0;i<depth;i++)body=pack(body);
    console.log("[XY AMDC] hosts="+hosts+" removed="+removed+" base64Layers="+depth);
    $done({body});
  } catch(e) { console.log("[XY AMDC] unchanged: unsupported response");$done({}); }
})();
