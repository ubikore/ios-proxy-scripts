// TiebaAds V1.0.0 test — ubikore
// Independent implementation; behavior references: app2smile/rules and Kelee.
// Target: TBClient 22.15.5/23.0.1; never log response contents.
(function () {
  "use strict";
  const obj = x => x && typeof x === "object" && !Array.isArray(x);
  const own = (x,k) => obj(x) && Object.prototype.hasOwnProperty.call(x,k);
  function del(x, keys) { if (obj(x)) for (const k of keys) if (own(x,k)) delete x[k]; }
  function zero(x, keys) { if (obj(x)) for (const k of keys) if (own(x,k) && (typeof x[k]==="number" || typeof x[k]==="string")) x[k]=typeof x[k]==="string"?"0":0; }
  function clear(x,k) { if (own(x,k) && Array.isArray(x[k])) x[k]=[]; }
  function nullify(x,keys) { if(obj(x)) for(const k of keys) if(own(x,k)) x[k]=null; }
  function isAd(x) {return obj(x) && (x.is_ad===1 || x.is_ad==="1" || x.is_ad===true || x.is_ad_thread_post===1 || x.is_ad_thread_post==="1");}
  function cleanThreads(x,k) {if(obj(x)&&Array.isArray(x[k])) x[k]=x[k].filter(t=>!isAd(t));}
  function cleanBanner(x) {
    if(!obj(x)) return;
    del(x,["pb_banner_ad","video_recommend_ad","comment_game_ad"]);
    if(Array.isArray(x.app)) x.app=x.app.filter(a=>!(obj(a)&&typeof a.ad_id==="string"&&a.ad_id.length)).map(a=>{del(a,["goods_info","vip_ad","game_ad","live_ad"]);return a;});
  }
  function sync(b) {
    if(Array.isArray(b.ubs_abtest_config)) for(const item of b.ubs_abtest_config) if(obj(item)&&item.sid==="22_15_weaknet_switch_a") item.sid="22_15_weaknet_switch_origin";
    if(obj(b.lcs_strategy)&&b.lcs_strategy.conn_conf==="0") b.lcs_strategy.conn_conf="1";
    nullify(b,["floating_icon","advertisement_config","home_screen_ad","h5_pop_ups","h5_pop_ups_config","ad_config","ad_adsense","bottom_bubble_config"]);
    zero(b,["ad_stlog_switch","ad_num_competition_frs","ad_num_competition_personalize"]);
    const sw=new Set(["platform_csj_init","platform_ks_init","platform_gdt_init","platform_baidu_bqt_init","platform_jy_init","platform_ubix_init","platform_hw_init","ad_baichuan_open"]);
    if(obj(b.config)&&Array.isArray(b.config.switch)) for(const item of b.config.switch) if(obj(item)&&sw.has(item.name)&&own(item,"type")) item.type=typeof item.type==="number"?0:"0";
    if(obj(b.cloud_control_data_info)&&obj(b.cloud_control_data_info.common_config)) nullify(b.cloud_control_data_info.common_config,["external_abtest_switch"]);
    zero(b.screen_fill_data_result,["screen_fill_advertisement_bear_switch","screen_fill_advertisement_plj_cpc_switch","screen_fill_advertisement_plj_switch"]);
    zero(b.wl_config,["home_ad_num","frs_ad_num","pb_banner_ad_num","pb_comment_ad_num","floating_ad_by_afd_switch","index_bear_density","frs_bear_density","video_ad_play_flag"]);
  }
  function profile(b) {
    del(b,["duxiaoman_entry","duxiaoman","vip_banner","namoaixud","namoaixud_entry","finance_tab","recom_naws_list","ala_live_info"]);
    if(obj(b.user)&&obj(b.user.shake_ad_switch)) zero(b.user.shake_ad_switch,["is_show"]);
    const promos=new Set(["游戏大厅","预约管理","领话费","短故事"]);
    if(Array.isArray(b.custom_grid)) b.custom_grid=b.custom_grid.filter(v=>!obj(v)||!promos.has(v.title));
    if(Array.isArray(b.zone_info)) b.zone_info=b.zone_info.filter(v=>!obj(v)||!["commerce","banner","game"].includes(v.type));
  }
  try {
    if (Number($response.status)!==200 || typeof $response.body!=="string") return $done({});
    const p=String($request.url).split("?")[0].replace(/^https?:\/\/[^/]+/i,"");
    const b=JSON.parse($response.body);
    if(!obj(b)) return $done({});
    if(own(b,"error_code") && Number(b.error_code)!==0) return $done({});
    const before=JSON.stringify(b);
    if(p==="/c/s/sync") sync(b);
    else if(p==="/c/f/ad/getSplashAd"){ if(own(b,"error_code")&&Number(b.error_code)===0){b.error_code=2230209;b.data=null;} }
    else if(p==="/tiebaads/commonbatch") clear(b.res,"ad");
    else if(p==="/c/u/user/profile") profile(b);
    else if(p==="/c/f/sidebar/home") del(b,["game_center","vip_banner","task_list","tools"]);
    else if(p==="/c/f/search/discover") clear(b.data,"discover_list");
    else if(p==="/mo/q/search/startPage") { if(obj(b.data)) clear(b.data,"discover_list"); }
    else if(p==="/c/f/forum/forumGuide") clear(b,"hot_search");
    else if(p==="/c/f/frs/frsBottom") {del(b,["card_activity"]);if(isAd(b.activityhead)) del(b,["activityhead"]);}
    else if(p==="/c/f/pb/picpage") cleanBanner(b.banner_list);
    else if(["/c/f/pb/page","/c/f/pb/firstPage","/c/f/frs/page","/c/f/frs/threadlist","/c/f/frs/generalTabList","/c/f/excellent/personalized","/c/b/ad/adBid","/c/f/ad/getFeedAd"].includes(p)){
      const d=obj(b.data)?b.data:b;
      if(p==="/c/f/ad/getFeedAd") for(const k of ["recom","frs","pb_banner","pb_comment"]) clear(d,k);
      else {
        cleanThreads(d,"thread_list");cleanThreads(d,"general_list");cleanThreads(d,"feed_thread_list");
        if(Array.isArray(d.post_list)) d.post_list=d.post_list.filter(x=>!isAd(x)).map(x=>{del(x,["advertisement"]);return x;});
        del(d,["floating_icon","ad_info","ad_mix_list"]);zero(d,["show_adsense"]);
        cleanBanner(d.banner_list);if(obj(d.forum))cleanBanner(d.forum.banner_list);
        if(isAd(d.activityhead))del(d,["activityhead"]);
      }
    } else return $done({});
    const after=JSON.stringify(b);
    return $done(after===before?{}:{body:after});
  } catch (_) {console.log("TiebaAds JSON: unsupported response; unchanged");return $done({});}
})();
