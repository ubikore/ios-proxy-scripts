// Request-only stage adapted from 杏九 / xingjiu29/Taobao, commit 2dde0f6134c8297ae993a98f5c02de2b4c678d47.
// Original: https://github.com/xingjiu29/Taobao/blob/2dde0f6134c8297ae993a98f5c02de2b4c678d47/Taobao.js
(function () {

  const isRequestPhase = typeof $response === "undefined" || !$response;
  const url = ($request && $request.url) ? $request.url : "";
  const lowerUrl = url.toLowerCase();

  if (isRequestPhase) {
    if (lowerUrl.includes("mtop.relationrecommend.newfacerecommend.recommend")) {
      const reqBody = ($request && typeof $request.body === "string") ? $request.body : "";
      let decoded = reqBody;
      try {
        if (decoded.includes("%")) decoded = decodeURIComponent(decoded);
      } catch (_) {}
      const nonHomeMatch = decoded.match(/recommend_(?:orderlist|orderdetail|pay_success|collection|cart|my_taobao|waitpay)[a-z0-9_]*/gi);
      if (nonHomeMatch && nonHomeMatch.length > 0) {
        const containers = {};
        const seen = new Set();
        for (let i = 0; i < nonHomeMatch.length; i++) {
          const cid = nonHomeMatch[i];
          if (seen.has(cid)) continue;
          seen.add(cid);
          containers[cid] = {
            base: {
              sections: [],
              pageParams: { isLastPage: "y" },
            },
          };
        }
        $done({
          response: {
            status: 200,
            headers: { "Content-Type": "application/json;charset=UTF-8" },
            body: JSON.stringify({
              api: "mtop.relationrecommend.newfacerecommend.recommend",
              data: { containers },
              ret: ["SUCCESS::调用成功"],
              v: "1.0",
            }),
          },
        });
        return;
      }
    }
    $done({});
    return;
  }

  $done({});
})();
