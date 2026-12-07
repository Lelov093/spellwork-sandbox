# 魔法沙盒 · Spellwork Sandbox

A first-person magic sandbox where you build spells from scratch and reshape the world.

《魔法沙盒》是一款 PC 单人第一人称 3D 魔法沙盒。你从空白手记里选择操作、显象和触发时机，把它们组合成术式，到庭院试放，再封装进法术栏。冻出的冰会承重，切出来的碎料能搬运和接合，压板可以触发后续规则。部分研习会保留手记和已经改变的场景，方便下次继续实验。

![魔法沙盒主菜单](research/showcase/media/main-menu.png)

## 快速开始

### 已有 Windows 试玩包

解压整个压缩包，双击「启动魔法沙盒.cmd」，使用启用了 WebGL 2 的 Chrome 或 Edge。游戏运行时保持服务窗口开启。「玩家指南.html」可以直接双击离线阅读，也能从游戏主菜单打开。

### 从源码运行

安装 [Node.js 24.11.1（含 npm）](https://nodejs.org/en/blog/release/v24.11.1)，在 PowerShell 或终端执行以下命令。已下载源码时，可从项目根目录直接进入 `research`。

```powershell
git clone https://github.com/Lelov093/spellwork-sandbox.git
cd spellwork-sandbox/research
npm ci --ignore-scripts
npm start
```

打开 [本机游戏主菜单](http://127.0.0.1:4176/fire-training/menu.html)。首次安装会按锁文件获取依赖，此后游戏资源由本机 HTTP 服务提供。退出时在终端按 `Ctrl+C` 停止服务。

- **端口与地址**。源码版使用 `127.0.0.1:4176`，Windows 试玩包使用 `127.0.0.1:42176`。端口已占用时，可先关闭同端口上次启动的服务，再启动本次服务。
- **浏览器**。使用启用硬件加速并支持 WebGL 2 的 Chrome 或 Edge。进入庭院后点击画面接管视角。
- **离线指南**。源码中可直接打开 [玩家指南](research/showcase/guide.html)，配图与样式随源文件提供。

## 第一次玩

1. 主菜单选「开始试玩」。在冻水过渠练习中先学会圈定和降温。
2. 按 `J` 打开空白手记，把「圈定施法区」放到「松手」，把「降温」放到「界线闭合」。试放出冰，再将冻结术封装到 `4` 号槽。
3. 冻出一条接到两岸的冰路，走到对岸按 `E` 取样。之后可以继续水渠实验，或前往「拆件与搭架」。

| 按键 | 用途 |
| --- | --- |
| `WASD`、鼠标 | 移动和转向 |
| `Shift`、`空格` | 快走和跳跃 |
| 左键 | 按当前术式提示施法 |
| `J`、`E` | 打开手记、指认实物或取样 |
| `0`、`3`–`6` | 研习中收手和选择术式，`5`、`6` 为自创槽 |
| `Esc`、`R` | 返回上一级，根据当前课题提示回到安全处或复位 |

火魔法专项有自己的 `1`–`6` 法术栏。完整按键、法术、存档及各课题练法见 [玩家指南](research/showcase/guide.html)。

## 可以玩的内容

| 课题 | 可以做什么 |
| --- | --- |
| 冻水过渠 | 构筑冻结术，铺出可走的冰路并到对岸取样。 |
| 火球术构筑 | 学习蓄热、划界和牵球，试验火球在松手时或抵达后放热。 |
| 自由构筑与水渠实物 | 用光球铺冰或融出水槽，用牵引和场推力搬运实物，分别选择越界触发物和作用对象。 |
| 水渠翻板 | 比较压板压下与抬起，用结和断缘传力或解除连接，观察两条机关规则接力。 |
| 拆件与搭架 | 自选切面，预览截线，重新指认并搬运碎块，用结与缚比较可摆动和固定的连接。 |
| 火魔法专项训练 | 从基础火焰开始，在持续训练中学习不同火法和能力。运料、点火、升降台与冰封拱门对应不同的火法用法。 |

自由构筑手记允许拖放卡片、调整参数、记录试放结果和载入已封装的术式。终题给出目标，玩家可以用所学组合找自己的通路。

## 存档和重试

自由构筑、水渠翻板、拆件与搭架和完整火专项保存到当前浏览器。继续游玩时使用同一个浏览器和地址。源码版与便携包使用不同端口，各有自己的存档。冻水过渠、火球术构筑和火专项临时试练保留在当前页面，刷新会重新开始相应练习。

手记里的「换清水」「换整冰」适合做同条件对照。机关和工坊有各自的复位入口。进入终题前可以看按钮旁的说明，确认哪些场景状态会复原。

## 技术与目录

玩家在手记里提交术式。运行时根据输入、选定对象和触发条件把热量或力施加给场景，材料状态、刚体和碰撞随之更新。比如水冻实后会增加承重碰撞，木件切开后会生成独立刚体。渲染使用 **Three.js 0.186.1**，物理使用 **Rapier 0.19.3**。浏览器执行 JavaScript ES 模块与 WebAssembly，Node.js 提供本机静态文件服务。存档使用浏览器的 localStorage 和 IndexedDB。

| 路径 | 内容 |
| --- | --- |
| [`research/fire-training/`](research/fire-training/) | 主菜单、第一人称庭院、研究手记、术式规则和各课题 |
| [`research/frostcourt/`](research/frostcourt/) | 共用场景、冰体与火焰效果、浏览器存储 |
| [`research/mesh-cut.mjs`](research/mesh-cut.mjs) | 网格切割、截面生成和体积测量 |
| [`research/lab.mjs`](research/lab.mjs) 与 [`heat-transfer.mjs`](research/heat-transfer.mjs) | 共用的材料、物理与传热规则 |
| [`research/showcase/`](research/showcase/) | 游戏介绍、图文指南与便携版启动入口 |
| [`research/serve.mjs`](research/serve.mjs) 与 [`build-showcase.mjs`](research/build-showcase.mjs) | 本地 HTTP 服务与 Windows 打包 |

## 构建 Windows 试玩包

需要 Windows x64、**Node.js 24.11.1** 和 Windows 的 `tar.exe`。在 `research` 目录安装锁定依赖，然后选择一个新的输出位置执行打包。

```powershell
npm ci --ignore-scripts
npm run build:windows -- ../release/windows-local
```

输出目录会生成 `MagicSandbox-0.1` 和 `MagicSandbox-Windows-x64-0.1.zip`。包内含本地运行时、游戏资源和离线玩家指南，解压后使用包内启动脚本即可试玩。

## 许可与署名

本仓库采用 [Apache License 2.0](LICENSE)。第三方代码和素材各自适用原许可，见 [NOTICE](NOTICE) 和 [游戏署名](research/showcase/credits.txt)。
