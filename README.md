# MAI Desklet

把待办放进今天的队列，选一项开始专注，收工时就能沿着时间线回看这一天。MAI Desklet 是一款 Windows 桌面工具，平时收在屏幕顶部，旁边有一只会沿桌面边缘散步的史莱姆。

**[下载 Windows x64 测试版](https://github.com/hasumai/mai-desklet-community/releases/tag/v0.3.0-beta.194)** · [反馈问题或建议](https://github.com/hasumai/mai-desklet-community/issues) · [MIT 许可证](LICENSE)

![今日看板的示例画面：完成三项任务、三轮番茄钟，记录饮水 1000 ml。左侧按时间绘图，右侧列出任务与专注记录。](docs/media/today.png)

*今日看板，使用虚构的任务记录演示。*

## 第一次使用

1. 在下载页的 **Assets** 中选择 `MAI-Desklet-0.3.0-beta.194-Setup-x64.exe`，安装后从开始菜单打开 **MAI Desklet**。适用于 Windows 10/11 x64。当前测试版安装包尚未签名，下载页附有 SHA-256 校验文件。
2. 将鼠标移到顶部胶囊，展开后打开「待办清单」，添加今天要做的事。点右上角的看板图标，在「待办优先级」里按紧急程度和重要性摆放任务，拖动执行队列决定先后。
3. 在「番茄专注」里选一项任务计时。完成后勾选待办，「今日轨迹」会分别记录完成时间和专注时段。「每周回顾」可以查看这一周完成了哪些事。

## 还有什么可以用？

| 想做的事 | 在哪里操作 |
| --- | --- |
| 看今天的专注、完成和饮水记录 | 打开右上角的今日看板 |
| 把零散待办排进日程 | 打开项目工作台，进入日程 |
| 让史莱姆陪伴工作 | 在桌宠设置中调整互动与专注时的表现 |
| 快速收起或找回窗口 | 默认按 `Ctrl + Shift + Space`；也可使用系统托盘菜单 |

待办、专注和饮水记录保存在当前 Windows 用户的本机资料中。天气查询、连接 Codex 额度和使用已配置的 AI 服务会访问相应服务。提交反馈时，请用示例任务复现问题，并遮住截图中的账号和私人内容。

## 从源码运行

在 Windows x64 上安装 Node.js 24.15 或更新的 24.x 版本。启动和打包会调用 Windows .NET Framework 的 C# 编译器，并使用 Windows Media 元数据编译本机辅助程序。在仓库根目录运行以下命令。

```powershell
npm ci
npm start
```

`npm run preview` 提供浏览器界面预览。`npm run check` 检查源码语法。`npm run dist:win` 将安装包写入 `dist/`。

如果这只桌宠帮你坚持完成了一件事，欢迎给项目点一颗 ⭐ Star。
