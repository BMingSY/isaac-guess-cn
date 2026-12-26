# 数据来源

本项目使用[以撒的结合中文维基](https://isaac.huijiwiki.com/wiki/首页)社区维护的两张数据表，由 [scy114/isaac-seed-seeker 保存的 MediaWiki 修订快照](https://github.com/scy114/isaac-seed-seeker/tree/95db69fb1e6403e859ba285559ec7bcc819fa913/data/catalog/sources)生成。快照内两表均标记为 CC0-1.0。

- [Data:Item.tabx](https://isaac.huijiwiki.com/wiki/Data%3AItem.tabx) 修订 169621，2026-08-01。编号、中英文名称、旧译、拾取提示、简短效果说明与属性。
- [Data:ItemKeywords.tabx](https://isaac.huijiwiki.com/wiki/Data%3AItemKeywords.tabx) 修订 169298，2026-07-23。别称、拼音索引。部分俗称由本项目补充，全拼与首字母另用 pinyin-pro 生成。
- Wiki 的 c 表示道具，t 表示饰品。版本与实时页面可能存在差异。别称可在 tools/build.cjs 的 add 表中补充。

双人对战的效果和触发条件由本项目按主要机制手工归类，供猜谜比较使用，可能省略次要效果或特殊情况。[tools/effect-tags.json](tools/effect-tags.json) 用物品编号索引，第一组是效果，饰品的第二组是触发条件。例如 T1 的效果为「掉落、硬币」，条件为「受伤」。搜索同时匹配这些标签和 Wiki 的效果说明。

运行时不访问 Wiki。需重建时使用 Node.js 22+、curl 和 npm，在项目根目录运行 `npm install --no-save pinyin-pro@3`，再运行 `node tools/build.cjs` 和 `node --test`。请保留来源并检查数据版本变化。

这是非官方爱好者项目，游戏名称和相关权利归原权利人所有。

普通模式道具池来源为 [Repentance+ itempools.xml](https://github.com/gamersover/isaac-handbook/blob/63a3b1c2392d0f5608c22426df1127072b9b84de/data/sources/repentance-plus/itempools.xml) 的编号归类，排除贪婪池和零权重。游戏中跟班分类取 Wiki 的 monstermanual 或 uniquefamiliar 标签，标签组仅展示指定的十二类。

## 美术与字体

- 道具、饰品图集由项目使用者提供。游戏按原图显示，素材保留原权利归属，与词库数据的许可分开。
- 每格 32 × 32 像素，每行 20 格。以左上角为第 0 格，Collectibles_sprite.png 留空第 0 格，后续按编号排列，跳过 C43、61、235、587、613、620、630、648、662、666、718，保留 C59 和 C656。Trinket_sprite.png 第 0 格为 T1，保留 T47 对应的格子。图鉴和游戏均只显示可猜物品。
- [Fusion Pixel Font](https://github.com/TakWolf/fusion-pixel-font) 由 TakWolf 制作。随项目附带 [Fontsource 的简体中文 12px 等宽版本](https://www.npmjs.com/package/@fontsource/fusion-pixel-12px-monospaced-sc/v/6.0.0) 的 extra 与 latin 字体文件，许可见 [FONT-LICENSE.txt](FONT-LICENSE.txt)。
