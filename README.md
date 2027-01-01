# iOS Proxy Scripts

iOS 代理工具的重写配置与脚本。目前提供 Quantumult X 的 Reddit 与虎扑去广告订阅，以及 Loon 原生 Reddit、虎扑开屏及豆瓣去广告插件。

## 订阅

| App | 功能 | 客户端 | 重写订阅 |
| --- | --- | --- | --- |
| Reddit | 过滤信息流广告，并拦截独立 Ads 请求；支持 JSON 和 GraphQL multipart 响应 | Quantumult X | [RedditAds.conf](https://raw.githubusercontent.com/ubikore/ios-proxy-scripts/main/rewrite/QuantumultX/RedditAds.conf) |
| Reddit | 原生 Script V2；过滤 JSON / multipart 广告，不修改 NSFW 或内容偏好 | Loon | [RedditAds.plugin](https://raw.githubusercontent.com/ubikore/ios-proxy-scripts/main/rewrite/Loon/RedditAds.plugin) |
| 虎扑 | 为 goblin 开屏广告接口返回空广告数据，避免拒绝请求造成等待 | Quantumult X | [HupuSplashAds.conf](https://raw.githubusercontent.com/ubikore/ios-proxy-scripts/main/rewrite/QuantumultX/HupuSplashAds.conf) |
| 虎扑 | 原生 Rewrite V2 Mock 空广告响应，减少开屏白屏等待 | Loon | [HupuSplashAds.plugin](https://raw.githubusercontent.com/ubikore/ios-proxy-scripts/main/rewrite/Loon/HupuSplashAds.plugin) |
| 豆瓣 | 原生 Rewrite V2 / JQ，过滤开屏、信息流、广告 SDK 配置及广告素材 | Loon | [DoubanAds.plugin](https://raw.githubusercontent.com/ubikore/ios-proxy-scripts/main/rewrite/Loon/DoubanAds.plugin) |
| 闲鱼 | AMDC HTTPS 回退，过滤搜索显式广告及带曝光追踪的 `xy_tt` 卡片、首页和同城广告、同城悬浮营销球 | Loon | [FleaMarketAds.lpx](https://raw.githubusercontent.com/ubikore/ios-proxy-scripts/main/rewrite/Loon/FleaMarketAds.lpx) |

Quantumult X 用户复制对应 .conf 订阅链接，在 Quantumult X「重写 → 引用」中添加。例如 Reddit：

```text
https://raw.githubusercontent.com/ubikore/ios-proxy-scripts/main/rewrite/QuantumultX/RedditAds.conf
```

1. 开启 Quantumult X 的重写与 MitM，并安装、信任 MitM 证书。
2. 添加所需的 `.conf` 重写订阅。配置已声明对应 MitM 主机名并引用远程 JS，无需另外填写主机名或下载脚本。
3. 停用匹配同一接口的旧重写或拒绝规则，避免重复匹配。
4. 完全退出对应 App 后重新打开。后续更新时，在 QX 中更新重写资源及脚本缓存。

`.conf` 是订阅入口，`.js` 是它调用的处理脚本。不要把 JS 地址作为重写订阅导入。

### Loon 安装

要求 Loon 3.5.1 (983) 或更新版本。将以下远程插件地址添加到 Loon 的插件列表；开启 MitM 并信任证书，停用其他 Reddit 重写或插件。

```ini
[Plugin]
https://raw.githubusercontent.com/ubikore/ios-proxy-scripts/main/rewrite/Loon/RedditAds.plugin, tag=Reddit 自用去广告, enabled=true
```

插件直接调用 GitHub 上的 Loon JS，无需 Script-Hub 或本地文件。v2.0.0 支持三个 GraphQL 域名、JSON 和 multipart 响应过滤、独立广告查询处理与异常保留原文；不修改 NSFW、账户偏好，也不单独清空 commentsPageAds。此版待 Loon 实机验证。

## 目录

```text
ios-proxy-scripts/
├── README.md
├── rewrite/
│   ├── QuantumultX/
│   │   ├── HupuSplashAds.conf
│   │   └── RedditAds.conf
│   └── Loon/
│       ├── DoubanAds.plugin
│       ├── HupuSplashAds.plugin
│       └── RedditAds.plugin
├── scripts/
│   ├── hupu-splash-adblock.js
│   ├── QuantumultX/
│   │   └── reddit-adblock.js
│   └── Loon/
│       └── reddit-adblock-loon.js
└── tests/
    └── reddit-adblock.test.cjs
```

- `rewrite/<客户端>/`：按客户端存放重写配置，声明匹配规则、脚本地址和 MitM 主机名。
- `scripts/<客户端>/`：按客户端存放 Reddit 脚本源码；旧 QX 脚本地址已移除，请刷新重写订阅。其他旧脚本暂不迁移。配置通过 GitHub Raw 地址引用对应文件。
- 今后新增 App 时，添加对应配置和脚本，并在上方订阅表登记；新增客户端时，在 `rewrite/` 下建立对应目录。
- 修改文件路径时，同步修改配置中的脚本 URL 和 README 中的订阅链接。

## Reddit 脚本说明（Quantumult X）

当前版本：`v1.2.0`（2026-11-08）。过滤广告条目，并按原规则的行为，对请求头 `X-APOLLO-OPERATION-NAME` 中名称包含 `Ads`（不区分大小写）的操作返回空对象。此类独立广告请求可能不含 `edges`，旧版实现遗漏了这项处理。请求头名称同样按大小写不敏感读取。不修改会员状态或 NSFW 偏好。

已通过原抓包离线回放：33 个匹配响应中删除 2 条广告，保留 33 个正常条目及分页数据；另验证了 JSON、multipart 分段边界、异常输入与广告标记变体。尚未在 iPhone / Quantumult X 内实测，效果可能随 Reddit 接口变化而改变。

重写配置 `v1.2.1`（2026-11-14）加入 `cf.gql-fed.reddit.com` 的 MitM 和 URL 匹配。11 月 9 日的抓包回放确认，更新后会抑制这个主机上的 `PdpCommentsAds`，并从 `HomeFeedSdui` 移除 2 条广告。手机端仍需刷新订阅后验证。

运行本地回归测试：

```sh
node --test tests/reddit-adblock.test.cjs
```

## 虎扑脚本说明（Quantumult X）

当前版本：`v1.0.0`（2026-11-09），根据用户提供的「虎扑开屏不白屏」规则转换为 QX 格式，仅处理 `goblin.hupu.com/<数字>/<版本>/interfaceAd/getOther` 开头的开屏广告接口。

订阅使用 `script-echo-response`，直接返回 HTTP 200 和有效 JSON：

```json
{"ad_code":-41,"show_type":0,"ads":[]}
```

此方式无需等待上游广告响应，因此没有移植原规则中的 `DIRECT` 分流项。MitM 主机名已包含在订阅中。请停用针对该接口的旧拒绝规则；如果域名已在 DNS 或分流层被拦截，也需解除对应拦截。

已验证 URL 匹配范围、HTTP 状态及 JSON 输出。尚未通过真实虎扑抓包或手机端测试验证“不白屏”效果；不包含帖子、信息流等其他广告的处理。

## 虎扑插件说明（Loon）

当前版本：`v1.0.0`（2026-12-11）。封装用户提供的社区规则（原作者未确认），通过原生 Rewrite V2 `response.body.mock()` 为开屏广告接口构造 HTTP 200 空广告响应，无需 JavaScript 或 Script-Hub。用户已确认同一规则直接写入主配置时白屏时间很短；独立插件封装后仍需实机验证。

```ini
[Plugin]
https://raw.githubusercontent.com/ubikore/ios-proxy-scripts/main/rewrite/Loon/HupuSplashAds.plugin, enabled=true
```

开启 MitM 并信任证书，停用其他虎扑去广告插件以及包含相同接口规则的综合/开屏广告合集。若通用广告域名规则抢先拒绝 `goblin.hupu.com`，可在主配置 `[Rule]` 中保留 `DOMAIN-SUFFIX,goblin.hupu.com,DIRECT` 作为优先级保护。删除原本直接写在主配置中的重复 Mock 规则。仅覆盖开屏广告，不处理虎扑信息流广告。

## 豆瓣去广告（Loon）

当前版本：v1.1.0（2026-12-14）。保留 [墨鱼 @ddgksf2013 原始开屏及通用广告规则](https://ddgksf2013.top/rewrite/StartUpAds.conf)，新增基于实机抓包的原生 Rewrite V2 / JQ 规则。清空信息流的 ad_info 与 sdk_ads，保留 blocked_cids 等其他字段；关闭四项广告 SDK / 竞价 / 预加载开关，清空 splash_sdk_info；拦截首页广告 Banner 与指定广告素材路径。不使用外部 JS、Script-Hub 或 General 参数。

```ini
[Plugin]
https://raw.githubusercontent.com/ubikore/ios-proxy-scripts/main/rewrite/Loon/DoubanAds.plugin, enabled=true
```

2026-12-14 实机复测（388 条请求）：10/10 信息流广告响应已清空广告字段，功能开关已正确修改，两次开屏相关请求和一次首页 Banner 请求成功拦截。对比此前 535 条请求的抓包，新抓包未见广告竞价或指定广告视频下载请求。用户反馈基本无广告。通用广告接口、图片及视频兜底规则本轮未命中，长期兼容性仍需观察。停用其他豆瓣去广告插件避免重复命中。

## 闲鱼去广告（Loon）

当前版本为 v1.2.1（2027-01-02）。搜索主结果继续移除显式广告，并过滤同时满足 `idle_ad_type == "xy_tt"` 和 `idle_ad_track` 为非空追踪字符串的卡片。正常商品的内容、顺序和分页字段均保留。AMDC HTTPS 回退匹配闲鱼 appkey 12431167，适用于不同 App 版本；搜索、首页和同城过滤使用 Loon 原生 JQ。首页及同城的 `xy_tt` 推广仍由各自的可选开关控制，默认关闭。

插件详情提供九个默认关闭的 `[Argument]` 开关，可按需开启首页和同城原生推广过滤、清空搜索框推荐词、移除搜索营销热词、首页活动角标、首页红包与借钱入口、闲鱼币氛围、动态发布球和同城顶部服务推广。

```ini
[Plugin]
https://raw.githubusercontent.com/ubikore/ios-proxy-scripts/main/rewrite/Loon/FleaMarketAds.lpx, tag=闲鱼去广告 by ubikore, enabled=true
```

启用合并插件前停用旧的 AMDC、搜索、首页、同城测试插件及其他重叠的闲鱼重写。第三方插件的其他页面净化（如开屏、我的页面）未并入本插件；旧测试文件可用于回退。

闲鱼 7.29.80 的 94 号抓包包含 12 条原始搜索响应和 137 条结果。离线回放移除 6 张显式广告卡片和 22 张带曝光追踪的 `xy_tt` 卡片，其余 109 条结果的内容及顺序与原规则一致。此前的同城离线验证在 69 张卡片中移除 7 张广告和营销卡片，保留两张 `xy_tt` 卡片及住房出租卡；首页在 110 张卡片中移除 9 张。同城悬浮球规则只删除对应的营销策略。

## 参考

目录组织参考以下项目，按本仓库规模采用配置与脚本分开的结构：

- [app2smile/rules](https://github.com/app2smile/rules)：分别组织 JS、模块和插件。
- [blackmatrix7/ios_rule_script](https://github.com/blackmatrix7/ios_rule_script)：分别组织重写配置、脚本和分流规则。
- [ddgksf2013/Rewrite](https://github.com/ddgksf2013/Rewrite) 与 [ddgksf2013/Scripts](https://github.com/ddgksf2013/Scripts)：分别维护重写配置与脚本。

Reddit 原规则参考：[@ddgksf2013 的 RedditAds.conf](https://github.com/ddgksf2013/Rewrite/blob/master/AdBlock/RedditAds.conf)。本仓库使用独立可读实现，增加 JSON / GraphQL multipart 响应处理；源码中保留了原规则参考说明。
