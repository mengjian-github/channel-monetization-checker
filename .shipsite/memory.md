# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-30 · 站点为英文站 Channel Monetization Checker，使用域名 channelmonetizationchecker.org，首页主词为 YouTube Monetization Checker 并兼顾 Is this channel monetized。 — owner's words: "channelmonetizationchecker.org 已接好。英文站 Channel Monetization Checker，首页主词 YouTube Monetization Checker，兼顾 Is this channel monetized。" — why: 这是运营者对该站定位、域名与首页关键词的既定安排。 (from owner)
- 2026-12-30 · 首屏可输入频道 URL 或 @handle，免费直接给出可核实的频道数据、变现信号、依据和收入估算区间，并展示可调 RPM 与计算口径。 — owner's words: "首屏可贴频道 URL 或 @handle，免费直接出可核实的频道数据、变现信号、依据和收入估算区间，展示可调 RPM 与计算口径。" — why: 这是该站首屏核心功能与免费输出的既定范围。 (from owner)
- 2026-12-30 · 站点另有本人资格自查并区分长视频和 Shorts，Pro 支持批量对比和 CSV 导出。 — owner's words: "另有本人资格自查，区分长视频和 Shorts。免费与 Pro 同版上线，共用低成本能力，Pro 支持批量对比和 CSV 导出。" — examples, not rules: 本人资格自查; 批量对比和 CSV 导出 — why: 这是该站附加功能与付费权益的既定范围。 (from owner)

## Never do
_(none yet)_

## Product decisions
- 2026-12-31 · 首页首屏的判定表是三条叠放的门（Fan funding, now / Ad revenue, now / Ad revenue, from 1 February 2027），每条一行横条：4,000 小时与 8,000 小时共用同一横轴比例，今天那根在 2027 那根上留刻度线；判定词用 Big Shoulders Display 34px。 — why: 这是「双倍阈值条」方向的核心装置，工程师照 design_system.variant_defaults 的 tool/result 与 visual_recipe 的 .ypp-bar-* 实现，不要再改成三张卡片或环形图。 (from run_a3dd14c2-edf)
- 2026-12-30 · Channel Monetization Checker 首版产品要求：英文站，首页主词 YouTube Monetization Checker，兼顾 Is this channel monetized；首屏可贴频道 URL 或 @handle，免费直接出可核实的频道数据、变现信号、依据和收入估算区间，展示可调 RPM 与计算口径；公开信息不足显示 Unknown，广告不能证明加入 YPP，不编造频道或收入；另有本人资格自查（区分长视 (from dijiang:turn_3dfcf65255bc42bea256)

## Open issues
_(none yet)_

## Lessons
- 2026-12-31 · Production event delivery: channel-monetization-checker Worker (account operator) has D1 DB binding fefd2db6… for shipsite_events; preview uses 3d8eb4b4…; client page_view rows are evt_ ids, server-only events (checkout_ — why: Verified with check_site_setup(databaseMap) and Cloudflare API Worker settings; ensures later runs do not infer a missing binding or schema defect. (from run_0d5c6540-e6c)
