# Pianora · 键盘钢琴

用 47 个美式键位弹奏 88 键钢琴。基于 Tauri 2、TypeScript、Web Audio 和 Canvas，支持 Linux 与 Windows。音源、曲谱和界面资源随应用打包，演奏无需网络。

![Pianora 演奏界面](docs/pianora.png)

[深色模式预览](docs/night.png) · [新手引导预览](docs/guide.png)

## 首次使用

首次启动会自动显示 8 步引导，第一步可按提示试弹中央 C。点击「下一步」或用左右方向键浏览，按 Esc 或点击「跳过」退出。完成或跳过后不再自动显示。如需重看，请点击右上角的问号，再选择「重新观看引导」。

## 创作与回放

开启琴键上方的 **创作模式**，第一音开始计时。按 Esc 或再次点击开关即可保存。打开顶部的 **创作**，点作品回放，或选择导出音频、重命名、删除。空白演奏不会保存。曲目与作品都可变速和循环。

- 作品保存在当前设备的应用本地存储中。桌面版点击「创作 → 存储位置 → 打开目录」可以查看自动同步的 `works/works.json`，复制到别处即可备份。修改这个副本不会更改演奏列表。浏览器和桌面版各自保存。
- 每个音保存 MIDI 音高（21–108）、相对按下和松开时间、可选的力度与延音结束时间。所有时间均以毫秒为单位。旧作品中的物理按键和 Shift 字段会自动移除，保留原有音高和时序。
- 内置曲目、导入曲谱与创作都按当前键位显示和复制。展开全谱，点击「修改键位」保存后即可看到更新的字符序列，仍停留在原页。改键不会改变回放或音频导出的音高。
- 曲库和创作共用同一个按键回放引擎，使用钢琴采样实时发声。创作模式不访问麦克风，也不生成录音文件。

## 独立曲库

Pianora 1.2.0 起支持[单独发布的曲库](https://github.com/primercoder/keyboard-piano-library)，无需重新安装程序即可更新曲目。1.5.0 构建时集成最新曲库，首次启动即可离线演奏。展开「曲库 → 存储位置」可分别打开导入目录与内置曲谱目录。后者是随查看更新的 `bundled/` 副本，如需改编，请复制到导入目录再编辑。

1. 点击「曲库 → 下载曲包」打开发布页，或[直接下载最新 ZIP](https://github.com/primercoder/keyboard-piano-library/releases/latest/download/pianora-library.zip)。
2. 点击「导入曲包」，选择 `pianora-library.zip` 或单首 JSON。相同曲目 ID 会更新，个人创作不受影响。
3. 也可以打开「存储位置 → 导入曲库」，将 ZIP 里的 JSON 直接解压到显示的目录，点击刷新或重启。删除对应 JSON 后刷新，即可移除扩展曲目或恢复内置版本。

| 系统 | 默认曲库目录 |
| --- | --- |
| Linux | `~/.config/com.primercoder.pianora/library/`，遵循 XDG_CONFIG_HOME |
| Windows | `%APPDATA%\com.primercoder.pianora\library\` |

[曲谱格式和打包方法](https://github.com/primercoder/keyboard-piano-library#制作曲谱)在独立仓库维护。曲包仅含按键时间表和说明。未修改的旧版官方曲谱如果被标记为已替换，会自动采用新版内置曲谱。自定义曲谱优先于内置版。浏览器调试版将导入的曲目存入浏览器本地存储。

## 导出音频

在「曲库」或「创作」中，点击曲目右侧的向上箭头导出图标，查看文件名、音色、播放速度和保存位置。默认使用系统下载目录，可点击「选择目录」更改。点击「导出 WAV」开始，遇到同名文件会自动编号。导出过程中可以取消。浏览器调试版遵循浏览器的下载设置。

程序从头渲染整首曲子，保留和弦、触键力度和已记录的延音，使用当前钢琴音色与播放速度。输出为 44.1 kHz、16 位立体声 PCM WAV，每分钟约 10.6 MB。固定使用默认演奏音量，末尾留出 2.35 秒自然衰减。音量滑块、静音、节拍器和循环开关不影响文件。桌面版分段渲染并写入磁盘，完成后才生成目标 WAV 文件。

## 开始演奏

默认按 G 弹奏中央 C。试试直接依次敲击 L、9、L、9、L，这就是默认键位下《致爱丽丝》的开头。也可以用鼠标或触屏在琴键上滑奏。

| 快捷键 | 演奏操作 |
| --- | --- |
| 按住 Ctrl | 踩下延音踏板，松开后已放开的琴音自然衰减 |
| 左 Shift（⇦） | 只切换左手键位，默认向低音延伸 |
| 右 Shift（⇨） | 只切换右手键位，默认向高音延伸 |
| Ctrl + Shift + 音符键 | 可同时使用踏板和左右 Shift，松开修饰键不会改变已经按下的音 |
| 空格 | 启停节拍器，启动程序时默认关闭，长按只切换一次 |
| ↑ 或 →、↓ 或 ← | 前两键加快，后两键减慢。每次 1 BPM，长按连续调整，范围 40–220 BPM |

延音和节拍器仅通过键盘启停。点击这两个图标会显示快捷键提示，不会改变当前状态。创作模式会记录延音的释放时刻。节拍器旁的数字可直接编辑，按 Enter 返回演奏。搜索、重命名等对话框保留正常文字输入。部分系统输入法或浏览器可能优先处理组合键，建议用桌面版演奏。

- 拖动按键谱、横移滚轮或移动底部滑条只改变视野。高亮始终跟随演奏进度。播放时停止浏览 3 秒后平滑回到当前音符，暂停时保留浏览位置。点击音符或上方进度条可跳转。悬停音符可查看时间戳。
- **音名提示** 开启后，琴键顶部显示 A0 至 C8 的音名和八度。与 **键位标注** 分别开关，切换后会自动记住。
- 顶栏月亮或太阳图标可切换明暗主题，选择保存在本机。
- 打开曲库、创作、键位设置、帮助或完整曲谱时继续播放。点 **曲库** 搜索曲目。点播放试听，可调节速度、循环或点按键谱跳转。
- 打开 **跟弹模式**，从左向右看谱，上排为中央 C 及以上，下排为更低的音。和弦与相隔不超过 80 毫秒的相邻高低音会一起亮起，顺序不限，弹齐后再前进。最后一音弹对后回到第一音，等你开始下一轮，与示范播放的循环开关无关。展开按键谱可查看并复制全曲的按键文本。
- 右键琴键或点 **键位设置**，选定音高后按下实体键或点击虚拟键。保存后，钢琴标注、跟弹和复制文本会同步更新。设置保存在本机。
- 可切换三角、柔和、明亮三种音色，控制音量、延音和独立节拍器。切出窗口会释放手动按键和延音踏板，并关闭节拍器。曲库和创作回放会继续。

### 默认键位

按键按美式键盘的物理位置识别，字母大小写无关。空格用于节拍器。

每行从左向右音高递增。空隙对应左右手分界。主键行的 **A S D**、**G H J**、**K L ;** 分别是三个八度的 C 大三和弦。试试按住左 Shift 弹 F（C2），右手仍可直接弹 H J K（E4、G4、C5）。

```text
`12345    67890-=
 qwert    yuiop[]\
 asdfg    hjkl;'
 zxcvb    nm,./
```

| 按法 | 默认范围 | 曲谱标记 |
| --- | --- | --- |
| 直接弹奏 | 左手 F♯2 – D4，右手 D♯4 – E6 | 键位字符 |
| 按住左 Shift | 左手 A0 – F2，右手不变 | ⇦ 和 `LShift+` |
| 按住右 Shift | 右手 F6 – C8，左手不变 | ⇨ 和 `RShift+` |

两侧 Shift 可同时按住。47 个键位中有 41 个复用，未复用的按键在任何 Shift 状态下都保持原音。键位设置面板在每个实体按键下标注当前层的音名。改键只交换同一层的音，跨手改动扩展音时使用新键所在侧的 Shift。

升级时，未修改的旧默认布局自动切换到左右手布局。旧自定义键位保留经典模式，仍可用任一 Shift 弹奏高音。要改用新版布局，打开「键位设置 → 恢复默认 → 保存设置」。不同实体键盘能同时识别的按键组合取决于硬件。

### 曲谱和音源

1.7.0 随附曲库 1.3.0 的 19 首曲目，包括《致爱丽丝》《友谊地久天长》《城南花已开》的双手谱改编版、贝多芬《月光奏鸣曲》的三个完整乐章和《菊次郎的夏天》等。按键文本记录顺序，回放使用精确时间戳，可同时演奏多个音。

内置 30 个 Yamaha C5 录音样本，按最近采样移调，三种音色共用一套录音。支持多音同时演奏、释放衰减、卷积混响和动态压缩。采样未就绪或无法解码时使用合成音。

## 开发与测试

建议使用 Node.js 24 或更新版本、npm、Git、Rust stable 和 [Tauri 2 系统依赖](https://v2.tauri.app/start/prerequisites/)。Linux 需要 WebKitGTK 4.1 和支持 MP3 的 GStreamer 插件，Debian / Ubuntu 可使用 gstreamer1.0-plugins-good。Windows 需要 WebView2 和 MSVC C++ 构建工具。

```sh
npm ci
npm run tauri dev
```

`npm run build` 和 Tauri 打包会读取独立曲库仓库 `main` 的最新提交，校验全部曲谱后生成 `src/generated/library.json`。启动软件无需联网。离线构建会尝试同级的 `../keyboard-piano-library/library` 和已有的生成文件，二者都不存在时构建报错。开发与测试优先使用同级曲库。要指定固定的曲谱目录，可设置环境变量 `PIANORA_LIBRARY_DIR` 指向包含 JSON 的目录。

也可用 `npm run dev` 在浏览器调试前端。运行测试和构建前端的命令如下。

```sh
npm test
cargo test --manifest-path src-tauri/Cargo.toml
npx playwright install chromium
npm run test:e2e
npm run build
```

单元测试遍历全部 88 × 47 种单次改键，检查映射往返、曲谱音高和节拍。Playwright 测试覆盖窗口适配、采样解码、输出信号、演奏、跟弹、改键持久化及播放控制。Linux 已安装 Google Chrome 时会优先使用它。

| 目标系统 | 在对应系统构建 | 输出位置 |
| --- | --- | --- |
| Debian / Ubuntu | `npm run tauri build -- --bundles deb` | `src-tauri/target/release/bundle/deb/` |
| Windows | `npm run tauri build -- --bundles nsis` | `src-tauri/target/release/bundle/nsis/` |

## 第三方资源

- [《月光奏鸣曲》三个乐章](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=276) 采用 Stewart Holmes 在 Mutopia 发布的版本。根据其 MIDI 转换为[钢琴按键事件](https://github.com/primercoder/keyboard-piano-library/tree/main/library)，调整了速度、力度和触键时长。这三份乐谱数据继续采用 [CC BY-SA 2.5](https://creativecommons.org/licenses/by-sa/2.5/) 许可。数组每行依次是 MIDI 音高、按下毫秒、松开毫秒和力度。

- [Salamander Grand Piano V2](https://github.com/Tonejs/audio/tree/master/salamander) 由 Alexander Holm 录制，依照 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) 使用。随附 Tone.js 分发的 MP3 版本和[原始说明](public/samples/README)。MP3 文件未修改，演奏时实时处理。
- [Lucide](https://lucide.dev/) 图标使用[随附许可](public/LUCIDE-LICENSE.txt)。
- 曲包读取使用 fflate，桌面端使用 Tauri API 和 Windows 文件夹选择器 rfd。参见[随附许可](public/FILE-TOOLS-LICENSES.txt)。
