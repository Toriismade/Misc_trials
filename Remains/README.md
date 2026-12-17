# Small Hours（Godot 4 版，原 Five O'Clock Flame）

由 `flame-demo/index.html` 移植。用 Godot 4.3 或更新版本打开本文件夹里的 `project.godot`，按 F5 运行。

操作：Enter / 空格 / 点击 = 下一句；↑↓ = 选择；→ = 走路；M = 静音；标题画面按 1–7 直接跳到某一天。

## 结构
- `scenes/main.tscn`：`GameWorld`(Layer 0) → `ShaderLayer`(Layer 10，纸张颗粒 + 淡入淡出) → `UILayer`(Layer 20，所有文字和 UI)
- `scenes/desk_scene.tscn` / `room_scene.tscn` / `hall_scene.tscn`：三个场景，背景是 `art/` 里的 PNG，可直接替换
- `scenes/choice_option.tscn`：选项预制体
- `scripts/game_director.gd`：流程与状态；`scripts/story_seven_mornings.gd`：全部台词
- `data/palette.tres`：调色板（程序绘制的火焰、屏幕、笔记本、小人都读这里）
- `ui/*.tres`：牌子、对话框、名字标签、日志页的 StyleBox
- `audio/*.wav`：音效，全部在 `Main/Sfx` 节点的检查器里替换

## 三层 BGM（8bit，66 BPM，同一调性）
- 音频总线：`default_bus_layout.tres` 里的 Ambience / Flame / Typing，在编辑器底部 Audio 面板调总音量
- 第一层 环境：`audio/bgm_ambience_outside.wav`（窗外）+ `audio/bgm_ambience_knocks.wav`（远处的敲门声，和结尾真敲门用同一个采样），由各场景根节点的 `scene_sound.gd` 负责开关
- 第二层 小火：`audio/bgm_flame.wav`，在屏幕位置；响起时环境层按 `Main` 上的 `duck_db` 压低
- 第三层 打字：`audio/typing_clicks.tres`（AudioStreamRandomizer），在键盘位置
- 每个场景的 `Ears`（AudioListener2D）是听者位置；所有音源是 `Sound/` 下的 AudioStreamPlayer2D，拖动它们就能改声音方位
- BGM 循环靠 `audio/bgm_*.wav.import` 里的 `loop_mode=2`，请连同 .import 文件一起保留
