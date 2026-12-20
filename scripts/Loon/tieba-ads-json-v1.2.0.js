// TiebaAds V1.2.1 — ubikore; in-place update of the existing V1.2.0 URL.
// Native My tab verified on device; preserve the non-commercial third native card.
// Independent implementation; behavior references: app2smile/rules and Kelee.
// Target: TBClient 22.15.5/23.0.1; never log response contents.
(function () {
  "use strict";
  const obj = x => x && typeof x === "object" && !Array.isArray(x);
  const own = (x,k) => obj(x) && Object.prototype.hasOwnProperty.call(x,k);
  let dirty = false;
  const options = typeof $argument === "object" && $argument ? $argument : {};
  const enabled = k => options[k] === true;
  function set(x,k,v) { if (!own(x,k) || x[k] !== v) { x[k]=v; dirty=true; } }
  function del(x, keys) { if (obj(x)) for (const k of keys) if (own(x,k)) { delete x[k]; dirty=true; } }
  function keep(x,k,predicate) {
    if (!own(x,k) || !Array.isArray(x[k])) return;
    const old=x[k];
    const i=old.findIndex(v=>!predicate(v));
    if (i<0) return;
    const next=old.slice(0,i);
    for (let j=i+1;j<old.length;j++) if (predicate(old[j])) next.push(old[j]);
    set(x,k,next);
  }
  function zero(x, keys) { if (obj(x)) for (const k of keys) if (own(x,k) && (typeof x[k]==="number" || typeof x[k]==="string")) set(x,k,typeof x[k]==="string"?"0":0); }
  function clear(x,k) { if (own(x,k) && Array.isArray(x[k]) && x[k].length) set(x,k,[]); }
  function nullify(x,keys) { if(obj(x)) for(const k of keys) if(own(x,k)) set(x,k,null); }
  function isAd(x) {return obj(x) && (x.is_ad===1 || x.is_ad==="1" || x.is_ad===true || x.is_ad_thread_post===1 || x.is_ad_thread_post==="1");}
  function cleanThreads(x,k) {keep(x,k,t=>!isAd(t));}
  function cleanBanner(x) {
    if(!obj(x)) return;
    del(x,["pb_banner_ad","video_recommend_ad","comment_game_ad"]);
    if(Array.isArray(x.app)){keep(x,"app",a=>!(obj(a)&&typeof a.ad_id==="string"&&a.ad_id.length));for(const a of x.app) del(a,["goods_info","vip_ad","game_ad","live_ad"]);}
  }
  function sync(b) {
    for(const key of ["index_tab_info","new_index_tab_info"]) keep(b,key,t=>!obj(t)||!(String(t.show_type)==="1" && Number(t.activity_scene_id)>0));
    if(Array.isArray(b.ubs_abtest_config)) for(const item of b.ubs_abtest_config) if(obj(item)&&item.sid==="22_15_weaknet_switch_a") set(item,"sid","22_15_weaknet_switch_origin");
    if(obj(b.lcs_strategy)&&b.lcs_strategy.conn_conf==="0") set(b.lcs_strategy,"conn_conf","1");
    nullify(b,["floating_icon","advertisement_config","home_screen_ad","h5_pop_ups","h5_pop_ups_config","ad_config","ad_adsense","bottom_bubble_config"]);
    zero(b,["ad_stlog_switch","ad_num_competition_frs","ad_num_competition_personalize"]);
    const sw=new Set(["platform_csj_init","platform_ks_init","platform_gdt_init","platform_baidu_bqt_init","platform_jy_init","platform_ubix_init","platform_hw_init","ad_baichuan_open"]);
    if(obj(b.config)&&Array.isArray(b.config.switch)) {
      for(const item of b.config.switch) if(obj(item)&&sw.has(item.name)&&own(item,"type")) set(item,"type",typeof item.type==="number"?0:"0");
      // Match the verified V0.6.1 test: explicit native My tab switch, even when absent.
      const nativeKey="22.6_mytab_to_h5_switch";
      const entries=b.config.switch.filter(x=>obj(x)&&x.name===nativeKey);
      if(entries.length) for(const item of entries) set(item,"type","0");
      else {b.config.switch.push({name:nativeKey,type:"0"});dirty=true;}
    }
    if(obj(b.cloud_control_data_info)&&obj(b.cloud_control_data_info.common_config)) nullify(b.cloud_control_data_info.common_config,["external_abtest_switch"]);
    zero(b.screen_fill_data_result,["screen_fill_advertisement_bear_switch","screen_fill_advertisement_plj_cpc_switch","screen_fill_advertisement_plj_switch"]);
    zero(b.wl_config,["home_ad_num","frs_ad_num","pb_banner_ad_num","pb_comment_ad_num","floating_ad_by_afd_switch","index_bear_density","frs_bear_density","video_ad_play_flag"]);
  }
  function profile(b) {
    del(b,["duxiaoman_entry","duxiaoman","vip_banner","namoaixud","namoaixud_entry","finance_tab","recom_naws_list","ala_live_info"]);
    if(obj(b.user)&&obj(b.user.shake_ad_switch)) zero(b.user.shake_ad_switch,["is_show"]);
    const promos=new Set(["游戏大厅","预约管理","领话费","短故事"]);
    keep(b,"custom_grid",v=>!obj(v)||!promos.has(v.title));
    keep(b,"zone_info",v=>!obj(v)||!["commerce","banner","game"].includes(v.type)&&!(enabled("hideAux")&&v.type==="auxiliary_func"));
    // Native bottomContainerBindData always allocates slots 0, 1, 2.
    // Retain the real stamp/achievement card rather than leaving an empty tile.
    if(Array.isArray(b.zone_info)) for(const zone of b.zone_info) if(obj(zone)&&obj(zone.common_func)) {
      keep(zone.common_func,"common_func_other",v=>!obj(v)||v.name!=="兑换商城"&&!(typeof v.name==="string"&&v.name.includes("贴贝")));
      keep(zone.common_func,"common_func_other_new",v=>!obj(v)||!["兑换商城","印记中心"].includes(v.name)&&!(typeof v.name==="string"&&v.name.includes("贴贝")));
    }
  }
  try {
    if (Number($response.status)!==200 || typeof $response.body!=="string") return $done({});
    const p=String($request.url).split("?")[0].replace(/^https?:\/\/[^/]+/i,"");
    const b=JSON.parse($response.body);
    if(!obj(b)) return $done({});
    if(own(b,"error_code") && Number(b.error_code)!==0) return $done({});
    if(p==="/c/s/sync") sync(b);
    else if(p==="/c/u/user/profile") profile(b);
    else if(p==="/c/f/pb/picpage") {cleanBanner(b.banner_list);if(enabled("hideLive")) clear(b,"recom_live_list");}
    else if(["/c/f/pb/page","/c/f/pb/firstPage","/c/f/frs/page","/c/f/frs/threadlist","/c/f/frs/generalTabList","/c/f/excellent/personalized","/c/b/ad/adBid","/c/f/ad/getFeedAd"].includes(p)){
      const d=obj(b.data)?b.data:b;
      if(p==="/c/f/ad/getFeedAd") for(const k of ["recom","frs","pb_banner","pb_comment"]) clear(d,k);
      else {
        cleanThreads(d,"thread_list");cleanThreads(d,"general_list");cleanThreads(d,"feed_thread_list");
        if(p==="/c/f/excellent/personalized" && enabled("hideVideo")) keep(d,"thread_list",t=>!obj(t)||!t.video_info);
        if(enabled("hideLive")) {
          keep(d,"thread_list",t=>!obj(t)||!t.ala_info);
          clear(d,"live_fuse_forum");
          nullify(d,["live_answer","recom_ala_info"]);
        }
        if(Array.isArray(d.post_list)){keep(d,"post_list",x=>!isAd(x));for(const x of d.post_list) del(x,["advertisement"]);}
        del(d,["floating_icon","ad_info","ad_mix_list"]);zero(d,["show_adsense"]);
        cleanBanner(d.banner_list);if(obj(d.forum))cleanBanner(d.forum.banner_list);
        if(p==="/c/f/frs/generalTabList"&&Array.isArray(d.app_list)) for(const a of d.app_list) del(a,["goods_info","vip_ad","game_ad","live_ad"]);
        if(isAd(d.activityhead))del(d,["activityhead"]);
      }
    } else return $done({});
    return $done(dirty?{body:JSON.stringify(b)}:{});
  } catch (_) {console.log("TiebaAds JSON: unsupported response; unchanged");return $done({});}
})();

