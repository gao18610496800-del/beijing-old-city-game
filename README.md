# 交车之前 · 北京老城

[![北京游戏自动检查](https://github.com/gao18610496800-del/beijing-old-city-game/actions/workflows/game.yml/badge.svg)](https://github.com/gao18610496800-del/beijing-old-city-game/actions/workflows/game.yml)

欢迎 Fork 本仓库，在自己的分支修改后向 main 发送 Pull Request。请写明改动地点、操作方式、改动前后表现和实测结果。涉及地图时附上可追溯的来源、日期和许可，保留楼高估算标记。请勿上传商业游戏的资产、未授权地图、账号数据或个人存档。

## 获取可玩版本

打开上方的检查记录，选择最近一次成功的 main 推送，登录 GitHub 后下载 Beijing-offline，解压后用桌面 Chrome 或 Edge 打开 index.html。也可以按下文从源代码自行构建。

项目使用原创任务和现有北京地图快照。Game 是五章浏览器版的源码，street-release 装有离线地图、车辆和材质输入。工程不包含玩家存档。游戏使用的第三方素材及地图授权说明见 Game/Rocketbox-LICENSE.txt、Game/五章说明.txt 和 street-release/试玩说明.txt。

## 云端或本地检查

使用 Node.js 22 或 24，在仓库根目录运行以下命令。

```sh
npm ci
npm run verify
```

生成的 Game/five/index.html 可离线打开。用 Chrome 实测时，在 Game 目录执行 `node queue-qa.mjs`、`node crash-qa.mjs` 和 `node first-live.mjs five/index.html`。浏览器测试使用临时的独立存储和 Game/shots 目录。

单独运行 `npm test` 可构建五章浏览器版并检查碰撞、行人与交通。运行 `npm run city` 将当前离线资产转为虚幻引擎工程使用的厘米制网格，并验证分块、车辆长度、建筑数据、起点、交接路线和剧情图。Unreal/Content/CityData 是自动生成目录，不提交到 Git。网格转换通过不代表 UE5 已编译。

## 虚幻引擎迁移

[UE5 工程和开发说明](Unreal/README.md) 包含驾驶、城市网格、任务分支和存档接入代码。云端构建包 Beijing-UE-source 含预生成数据。GitHub Actions 运行 C++ 读取器测试，不包含 Unreal Editor，不能据此判断 UE 工程已经编译或能直接运行。

## 来源及使用范围

地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，依 ODbL 1.0 许可。补充轮廓来自 [Overture Maps](https://docs.overturemaps.org/attribution/) 和 [建筑数据集](https://doi.org/10.5281/zenodo.8174931)，来源、快照和分项许可见 street-release/city-data.js。Car Concept 由 Eric Chadwick 创作，© 2024 Darmstadt Graphics Group GmbH，CC BY 4.0，已调整外观和车身变形。Microsoft Rocketbox 角色和动作使用 MIT 许可。完整声明随构建输出。仓库公开供查看和协作，第三方资产分别遵守其许可。

不要提交安装器、引擎本体、账号资料、构建缓存、存档、截图或授权令牌。仅在具有 Epic 授权和对应工具链的环境中编译虚幻引擎工程。
