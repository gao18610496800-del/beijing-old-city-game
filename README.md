# 交车之前 · 北京老城

项目使用原创任务和现有北京地图快照。Game 是五章浏览器版的源码，street-release 装有离线地图、车辆和材质输入。工程不包含玩家存档。游戏使用的第三方素材及地图授权说明见 Game/Rocketbox-LICENSE.txt、Game/五章说明.txt 和 street-release/试玩说明.txt。

## 云端或本地检查

使用 Node.js 22 或 24，在仓库根目录运行以下命令。

```sh
npm ci
npm test
```

生成的 Game/five/index.html 可离线打开。用 Chrome 实测时，在 Game 目录执行 `node queue-qa.mjs`、`node crash-qa.mjs` 和 `node first-live.mjs five/index.html`。浏览器测试使用临时的独立存储和 Game/shots 目录。

不要提交安装器、引擎本体、账号资料、构建缓存、存档、截图或授权令牌。仅在具有 Epic 授权和对应工具链的环境中编译虚幻引擎工程。
