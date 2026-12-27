# 长空王牌 · Sky Aces

本项目基于 UI8 Forge 上的 [fighter](https://forge.ui8.ai/share/frag_1eb8944c-57b1-42ca-a909-5c2d7e517c24)（`fighterv2`，修订版 44）继续开发。[原始项目清单](project.json)保留了分享地址、Remix 标记和 32 个素材的校验值。[首次提交](https://github.com/ninehills/sky-aces/tree/008b0d2)保存了可编辑的本地版本。

**[在线游玩](https://ninehills.tech/sky-aces/)** · [难度测试场](https://ninehills.tech/sky-aces/lab.html) · [下载离线版](https://github.com/ninehills/sky-aces/releases/latest) · **[观看 30 秒实机演示](https://ninehills.tech/sky-aces/demo.mp4)** · [下载 1080p60 原片](https://raw.githubusercontent.com/ninehills/sky-aces/main/media/sky-aces.mp4) · [中文字幕](media/sky-aces.zh-CN.srt)

[![长空王牌主菜单，战斗机从海岛上空起飞](media/hangar.png)](https://ninehills.tech/sky-aces/)

《长空王牌》是一款可以离线运行的像素空战游戏。驾驶战斗机、高速截击机或重型轰炸机，在不断变化的天气中追击敌机。你可以从飞行学员一路晋升到上将，也可以直接挑战空中母舰或陆行要塞·烛龙。

## 第一次起飞

1. 在主菜单点「开始飞行」，选择机型、地形、时间、天气、难度和最终 BOSS，点「确认起飞」。第一次玩可以先选「飞行训练」，跟随提示练习飞行、射击和闪避。
2. 雷达会先显示远处的敌机。驾驶普通战斗机或高速截击机时，把机头对准目标，等锁定框变红再按右键发射导弹。
3. 近距离交战时，把十字准星移到青色提前量圆环上。圆环变绿后按住左键开火。
4. 敌方导弹迫近时，等两道圆环重合再按空格翻滚。手动闪避成功后，携带导弹的机型可以立即按右键免费三连射。

| 战斗机编队与首杀奖励 | 截击机在落日下追击 |
| --- | --- |
| ![战斗机与僚机协同击落目标，获得三向射击](media/dogfight.png) | ![截击机锁定山地上空的敌机](media/interceptor.png) |
| **重型轰炸机的前向火力** | **雷暴中的翻滚反击** |
| ![轰炸机前炮齐射](media/bomber.png) | ![在雷暴中躲避导弹并反击](media/thunderstorm.png) |

### 机型

| 机型 | 生命 | 巡航速度 | 机炮备弹 | 导弹 | 锁定时间 | 满体力连续翻滚 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 普通战斗机 | 9 | 92 米/秒 | 300 发 | 6 枚 | 0.8 秒 | 3 次 |
| 高速截击机 | 7 | 146 米/秒 | 240 发 | 8 枚 | 0.5 秒 | 4 次 |
| 重型轰炸机 | 18 | 56 米/秒 | 1,200 发 | 无 | 无 | 2 次 |

战斗机的双翼机炮交替开火，截击机用机头炮追击。轰炸机由玩家同步控制机头和两翼的三门前炮，机尾和机腹炮塔自动防御。上表采用[默认配置](src/lib/aircraft.js)，晋升技能和参数设置会改变部分数值。

### 操作

| 动作 | 键鼠 | Xbox / PlayStation 手柄 |
| --- | --- | --- |
| 转向、爬升、俯冲 | 移动鼠标，上移爬升、下移俯冲。也可用 A / D 转向、S / W 爬升和俯冲 | 左摇杆 |
| 加力 | Shift | RT / R2 |
| 机炮、导弹或投弹 | 左键或 J 开炮，右键或 M 发射导弹或投弹 | X / □ 开炮，B / ○ 发射导弹或投弹 |
| 翻滚 | 空格或 R | A / × |
| 切换追尾、座舱、俯视视角 | Enter | Y / △ |
| 切换母舰节点优先或选择烛龙部件 | Q | LT / L2 |
| 暂停 | Esc 或 P | Menu / Options |

按 `I` 查看完整说明，按逗号键打开参数面板，按 `F3` 查看帧率。使用手柄后，界面会切换为相应的按键提示。触屏设备可以拖动转向，用屏幕按钮操作武器和加力。

## 战局与最终战

- **正常模式**从三架敌机开始。每次击落会随机获得奖励，包括临时装甲、超高射速和友机增援。每条命累计击落数每满 100 架，会同时触发全部奖励。
- **晋升**时从三张卡里选一张，使用数字键 `1`、`2`、`3` 或手柄方向键选择。卡片按机型、装备和已选等级随机生成。轰炸机的导弹强化会换成炮塔连射与跟踪。生命上限和翻滚体力均有三级，分别比基础值高 30%、60%、90%。
- **备用战机**在第 3、6、9 次晋升时各占一个卡位。每次选中增加 1 条命，每局初始 5 条命，最多额外获得 3 条。
- **军衔**从飞行学员升至上将共需 925 点经验。第一次晋升需要 43 点，此后每级比上一级多 11 点。每次晋升补满生命和弹药，获得 5 秒无敌，前九次各增加一架敌机。弹射换机保留本局军衔、经验、被动和积分。
- **排行榜**按简单、中等、困难分别保存正常模式的本地前十名。

### 最终 BOSS

正常模式晋升上将后进入最终战。起飞时可指定对手或选择随机。BOSS 战模式直接以上将和预设技能出战，成绩不计榜。弹射换机后保留 BOSS 已受的伤害。

- **空中母舰**由无人机、炮塔和防空导弹保护。五个护盾节点依次暴露，每个节点被摧毁时，对应区域的防空武器停火。全部节点被摧毁后，舰体可受伤害。
- **陆行要塞·烛龙**配有导弹兽、肩炮和口部激光主炮。主炮直径 120 米，黄虚线追踪 3 秒，红实线锁定方向。激光持续 1.2 秒，随后核心短暂暴露。核心耐久耗尽即获胜。重型轰炸机可向地面目标齐投五枚炸弹，地面光圈显示预计落点。

| 晋升时三选一 | 空中母舰的分区护盾 |
| --- | --- |
| ![晋升上尉时从生命上限、备用战机和翻滚体力中选一项](media/promotion.png) | ![空中母舰入场并启动护盾](media/carrier.png) |
| **空中母舰的护盾节点** | **座舱视角下的烛龙主炮锁向** |
| ![截击无人机并攻击空中母舰的护盾节点](media/shield.png) | ![烛龙主炮锁定方向，红线标示光束边界](media/zhulong-lock.png) |

![重型轰炸机在日落时飞过烛龙，左侧为发射中的主炮](media/zhulong.png)

## 本地运行

建议使用 Node.js 24 和 npm。在终端依次运行以下命令。

```sh
git clone https://github.com/ninehills/sky-aces.git
cd sky-aces
npm ci
npm run build
```

双击 `dist/index.html` 即可游玩。这个文件包含脚本、字体和音效，可以单独复制到其他设备。支持 WebGPU 时，游戏使用 GPU 渲染，否则自动使用软件渲染。设置和排行榜保存在当前浏览器中。

开发时，在同一目录运行 `npm run dev`，打开终端显示的本地地址。要部署到静态网站，将新生成的 `dist/index.html` 复制到目标目录即可。

### 验证与难度测试场

```sh
npm run check
```

该命令依次运行 ESLint、集成测试和全部离线构建。构建完成后，浏览器验证需要分别打开以下页面。

| 页面 | 用途 |
| --- | --- |
| `dist/tests/controller.html` | 自动模拟键鼠与手柄操作，结束时显示检查结果 |
| `dist/tests/graphics.html` | 在支持 WebGPU 的浏览器中对照软件渲染，测量 4K 输出下的逐帧处理时间 |
| `dist/lab/lab.html` | 设置机型、难度、翻滚体力、主炮直径、锁向时间和天气，运行试飞，查看逐局回放或导出 CSV / JSON |

要复现一批试飞，可以先生成数据，再重新构建测试场。

```sh
npm run lab -- 12 60 7531 dist/arena.json
npm run build:lab
```

这组参数表示每种机型和难度组合各试飞 12 局，每局上限 60 秒，种子为 7531。重新打开 `dist/lab/lab.html` 可以查看这 108 局的结果。试飞使用程序控制的飞行员，统计反映该控制策略在指定参数下的表现。

### 代码结构

| 目录 | 内容 |
| --- | --- |
| [src/components](src/components) · [src/styles](src/styles) | 主菜单、飞行仪表、晋升和参数面板 |
| [src/lib/eject](src/lib/eject) | 飞行、武器、碰撞、地形和弹射 |
| [src/lib/weather](src/lib/weather) · [src/lib/gpu](src/lib/gpu) | 天气模拟、云层和 WebGPU 渲染 |
| [src/lib/carrier](src/lib/carrier) · [src/lib/zhulong](src/lib/zhulong) | 空中母舰、陆行要塞、对地投弹 |
| [src/lib/audio](src/lib/audio) | 音效和混音 |
| [src/lab](src/lab) · [tests](tests) · [scripts](scripts) | 难度测试场、集成验证和构建脚本 |

## 许可与素材

本仓库新增和修改的代码采用 [GNU Affero General Public License v3.0](LICENSE)（`AGPL-3.0-only`）。[上游项目](https://forge.ui8.ai/share/frag_1eb8944c-57b1-42ca-a909-5c2d7e517c24)及其素材保留原有权利和许可条件。Remix 来源及素材明细见 [project.json](project.json)。

React、React DOM 和 Scheduler 采用 [MIT 许可](https://github.com/facebook/react/blob/main/LICENSE)。[缝合像素字体](https://github.com/TakWolf/fusion-pixel-font)采用 SIL Open Font License 1.1。离线构建中内嵌了这些许可文本。

本页截图与视频均来自游戏实机。视频使用难度测试场的模拟飞行员操作战机，保留了游戏原声和界面提示。
