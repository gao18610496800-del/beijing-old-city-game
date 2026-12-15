# 交车之前 · UE5 迁移工程

这是用于接入 UE 5.6 的 C++ 源码和分块资源。还没有在 Unreal Editor 中编译、渲染和验证，不含引擎或 Windows 游戏程序。已验证的五章游戏仍在仓库 Game 目录。

## 构建入口

从 Git 检出时先在仓库根目录用 Node 22 或 24 执行 `npm ci` 和 `npm run city`。若来自 Beijing-UE-source 云构建包，已包含 Content/CityData。具备 UE 5.6、VS 2022 C++ 游戏开发组件及 Windows SDK 的 Windows 构建机，可运行 `BuildEditor.ps1 -EngineRoot "C:\Program Files\Epic Games\UE_5.6"`。脚本只负责校验输入和构建编辑器目标。打开 Beijing.uproject，在场景中点击 Play。场景在游戏启动时创建。

## 当前实现与检查路线

- 复用现有地图数据，以厘米为单位，X 向东、Y 向南、Z 向上。街区边长 220 米。按车辆位置载入附近九块，使用自编分块逻辑。尚未接入 World Partition、Mass AI 或车辆轮胎悬挂模型。
- 以珠市口东大街为起点。车身使用 Car Concept 的网格和一个平面运动的 Chaos 刚体，W/S 前进和倒车，A/D 转向，空格刹车。停车后按 E 与任务点互动。数字 1、2、3 选择对话，退格退出对话。Shift+Home 重置当前 UE 进度。UE 存档与原浏览器版隔离。
- 五章任务数据从原有分支代码生成，包含第三章行车路径和四个结局。UE 端暂用固定名字，任务点以停车范围判定，调查车辆按正确目标导出。完整捏脸、步行上下车、动态人车及其互动、连撞与车身形变、车内动作、原版地图和存档导入仍未移植。尚未实现完整城市运营、警察响应、经济生活和天气系统。
- 生成文件含外围背景数据。老城暂定边界约 64.2 平方公里，范围内 75,214 个建筑轮廓，69,648 个楼高待核。地面路段生成网格，其他道路仍保留在 roads.json。未还原所有桥隧高差、水体、边界阻挡、手工门面、树木和真实招牌。模型带 UV 和材质源图，UE 端当前只使用基础色。高级材质及性能待引擎实测。
- 运行时自动检查仅覆盖二进制读取器。若要核验引擎，应检查启动日志、车身和楼体朝向、驾驶与建筑碰撞、跨分块加载、交接路线、剧情分支及退出续接。CI 读取器通过不能替代这些测试。

## 版权与数据

地图数据 © OpenStreetMap contributors，根据 ODbL 1.0 提供，https://www.openstreetmap.org/copyright 。补充轮廓来自 Overture Maps，许可分项在 manifest.json，https://docs.overturemaps.org/attribution/ 以及 https://doi.org/10.5281/zenodo.8174931 。路网使用局部投影，分块网格与车道标识为游戏估绘。

Car Concept 由 Eric Chadwick 创作，© 2024 Darmstadt Graphics Group GmbH，CC BY 4.0。转换时烘焙节点矩阵、统一单位和坐标轴、简化材质。https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept 及 https://creativecommons.org/licenses/by/4.0/ 。沥青纹理由 Poly Haven 以 CC0 提供，https://polyhaven.com/a/asphalt_02 。窗户、灰砖立面和店面纹理为本作使用 ImageGen 生成的游戏材质。
