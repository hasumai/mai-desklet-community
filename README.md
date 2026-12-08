# MAI Desklet

**English** · [简体中文](docs/readme/zh-CN.md) · [日本語](docs/readme/ja.md) · [Español](docs/readme/es.md)

MAI Desklet keeps your task list, focus timer and daily timeline in a small panel at the top of your Windows desktop. Queue up your work in the morning, start a timer for the next task, and see what you finished at the end of the day. If you prefer a desktop pet, a slime can wander along the edge of your screen and open the panel wherever it stops.

**[Download the Windows x64 beta](https://github.com/hasumai/mai-desklet-community/releases/tag/v0.3.0-beta.194)** · [All releases](https://github.com/hasumai/mai-desklet-community/releases) · [Feedback and issues](https://github.com/hasumai/mai-desklet-community/issues)

![Daily dashboard with focus sessions and task completions on the left and a chronological list on the right](docs/media/today.png)

*One example day: 3 tasks completed, 75 minutes of focus and 1,000 ml of water. Both screenshots use fictional tasks. The current desktop interface is in Simplified Chinese. This guide includes the labels to look for.*

[Getting started](#getting-started) · [Planning and reviews](#planning-and-reviews) · [Desktop controls](#desktop-controls) · [Backup and transfer](#backup-and-transfer) · [Common questions](#common-questions) · [Run from source](#run-from-source)

## Getting started

1. On the download page, expand **Assets** and choose `MAI-Desklet-0.3.0-beta.194-Setup-x64.exe`. The installer runs on Windows 10/11 x64. Launch **MAI Desklet** from Start. The installed app runs independently of Node.js or a terminal.
2. Choose **Set up later (稍后设置)** to skip the welcome screen. Hover over or click the top panel to expand it. Click the name in its upper-left corner to switch cards.
3. Press `Ctrl + Alt + Q`, enter `Review the demo slides`, then select **Save (记下)**. A task defaults to today. To try a due date, paste `明天下午三点 Review the demo slides`. The Chinese date prefix means *tomorrow at 3 pm*. Check the date and time in the preview before saving.
4. Find the new task in **Tasks (待办清单)**. Open the dashboard using the icon at the top right and choose **Task priorities (待办优先级)**. Once you check off the task in your list, its completion appears in **Today's timeline (今日轨迹)**.

<details>
<summary>Verify the installer with PowerShell</summary>

This beta installer is unsigned. Download the matching `.sha256` file from the same release. Run these commands in your downloads folder and compare the two hashes. Letter case does not matter.

```powershell
(Get-FileHash .\MAI-Desklet-0.3.0-beta.194-Setup-x64.exe -Algorithm SHA256).Hash
Get-Content .\MAI-Desklet-0.3.0-beta.194-Setup-x64.exe.sha256
```

</details>

## Planning and reviews

Drag a task from **Unassigned (待分配)** onto the four-quadrant board. Importance increases from bottom to top and urgency from left to right. Click **Add to queue (加入队列)**, then drag tasks on the right or use the arrow buttons to order them. For example, fix the button for today's demo first and sketch next week's home page second. Each task keeps its quadrant and scheduled date when you reorder it.

![Five sample tasks across the inbox and four quadrants; the queue starts with fixing the demo button, followed by sketching next week's home page](docs/media/priority.png)

In **Focus (番茄专注)**, select a task and start a countdown or a stopwatch. Pausing stops the focus clock. You can spend several sessions on the same task and check it off when the work is done. To reserve a time slot, choose **Schedule (安排到日程)** in the queue. You can also pull the expanded panel down from its bottom edge and open **Schedule (日程)** in the workspace.

| Dashboard tab | What you can do |
| --- | --- |
| Today's timeline (今日轨迹) | See when you focused, when you finished tasks and how much water you logged. Use **记一杯** on the water card to log a cup. |
| Task priorities (待办优先级) | Choose your next task. Checking it off removes it from the quadrants and queue. Its completion stays available in your review. |
| Weekly review (每周回顾) | Switch weeks, browse daily entries, then copy the summary (**复制总结**) or export it as text (**导出 TXT**). Weeks run Monday through Sunday in local time and use the date you completed each task. |
| App usage (软件使用) | View foreground time by app and on a timeline. Under **记录设置**, adjust the idle threshold, exclude apps or export records. **查看示例** opens sample data. |

## Desktop controls

| To… | Use… |
| --- | --- |
| Switch between the top panel and the slime | Right-click the tray icon. Under **显示模式**, choose **仅顶部灵动岛** for the top panel or **史莱姆巡视 · 原地展开** for the roaming pet. **离线动作手册** opens the offline motion guide. |
| Show or hide the panel | Press `Ctrl + Shift + Space`. If another app uses the shortcut, choose **显示灵动岛** in the tray menu. |
| Change the monitor or scale | Choose **显示器** in the tray menu. **界面大小** offers 100%, 125% and 150%. |
| Gather files and pinned images | Drag files onto **临时文件架**. Choose **整理拖出** to arrange a batch for dragging out, or **找回贴图** to find locally saved pinned images. |
| Quit the app | Choose **退出** from the tray menu. Relaunch it from Start. |

## Backup and transfer

Your Windows user profile holds your tasks, focus records and water log. To move them to another PC, use the desktop app on both machines.

1. Expand the panel and pull down from its bottom edge. Open **Settings (设置) → Backup and restore (备份与恢复)**.
2. Under **导出范围**, choose **项目与待办** for projects and tasks and **专注、完成与日结记录** for focus, completions and daily reviews. Select **任务附件** to include task attachments. Personal finance and pet growth are separate choices. Select **保存备份** and copy the file to the other PC.
3. On the new PC, open the same page and choose **选择备份 → 预览恢复**. To merge, choose **合并到本机**, then decide whether conflicts keep the local record (**保留本机**) or use the backup (**采用备份**). **替换所选资料** overwrites the selected categories. Check the preview counts before confirming.

Tasks, timers and local weekly reviews work independently. The Codex quota card queries the Codex account signed in on your PC. If you enable **AI 自动周总结**, opening a weekly review sends that week's task titles, notes, project context and focus records to your configured model provider. For a local report, use **复制总结**.

## Common questions

**Why does today show zero when my list has tasks?** Tasks due today and tasks completed today are separate counts. Open **待办清单 → 全部** to check dates and completion status. Use **未安排任务 → 今天** to assign undated tasks to today. The local calendar shows tasks by scheduled date.

**I use Codex Desktop. How do I see my quota?** Sign in to Codex on Windows. In MAI Desklet, open **AI 额度 → 连接额度**. The app looks for the native component included with Codex Desktop first and also supports an installed native CLI. After connection, it refreshes every 60 seconds by default. Each bar shows the remaining percentage for its own pool and time window. An expired reading is the last known value. Check the network and account, then choose **重试** (retry) or **刷新** (refresh).

**Why are the tray icon and quota missing in the browser?** The browser preview lets you try the task list and dashboard and stores its data in that browser. The tray icon, global shortcuts, local quota and pet need the Windows desktop app. Browser tasks do not automatically transfer to the installed app.

## Run from source

On Windows x64, install Node.js 24.x, version 24.15 or later. Extract the source and run the following commands in the folder containing `package.json`.

```powershell
npm ci
npm start
```

Startup and packaging use the Windows .NET Framework C# compiler and Windows Media metadata to build native helpers. Use `npm run preview` for a browser preview on local port 4173, `npm run check` for JavaScript syntax checks, and `npm run dist:win` to write the x64 installer to `dist/`.

By **hasumai**. [MIT License](LICENSE)

If MAI Desklet helped you finish something, a star helps others find it. When reporting an issue, include the app and Windows versions, steps to reproduce and what you expected. Use sample tasks in screenshots and hide account details. [Open an issue](https://github.com/hasumai/mai-desklet-community/issues)
