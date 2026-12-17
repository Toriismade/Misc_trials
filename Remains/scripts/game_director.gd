class_name GameDirector
extends Node
## 游戏流程总控：标题 → 七个早晨 → 结尾。台词在 story_seven_mornings.gd 里。
## 这里只放流程、状态和“讲故事用的小工具”（A / M / N / C / Q）。

signal _log_closed

enum Mode { TITLE, IDLE, LOG, WALK, END }

@export var story: StorySevenMornings
@export var sfx: Sfx

@export_group("World nodes")
@export var framing: WorldFraming
@export var desk_scene: Node2D
@export var room_scene: Node2D
@export var hall_scene: Node2D
@export var laptop: Laptop
@export var screen: LaptopScreen
@export var calendar: Node2D
@export var player: Player
@export var fade_rect: ColorRect
@export var room_door_open: CanvasItem   ## 结尾：门打开后的样子（门外的白光），叠在蓝门那张画面上

@export_group("UI nodes")
@export var hud: Hud
@export var dialogue: DialogueBox
@export var title_screen: Control
@export var day_card: Control
@export var day_card_title: Label
@export var day_card_date: Label
@export var day_card_sub: Label
@export var log_panel: Control
@export var log_text: RichTextLabel
@export var end_screen: Control

@export_group("Music layers")
@export var desk_sound: SceneSound
@export var room_sound: SceneSound
@export var hall_sound: SceneSound
@export var flame_music: AudioStreamPlayer2D       ## 第二层：小火的音乐，摆在屏幕上
@export var ambience_bus := &"Ambience"
@export var duck_db := -9.0                        ## 小火音乐响起时，环境层压低多少
@export var duck_fade_sec := 1.2
@export var flame_music_fade_in_sec := 2.0
@export var flame_music_fade_out_sec := 1.5
@export var flame_music_loud_db := -4.0            ## 第一天 Token 最多时的音量
@export var flame_music_quiet_db := -16.0          ## Token 快耗尽时的音量
@export var music_bpm := 66.0
@export var sync_flame_to_bar := true              ## 等环境层到下一小节再进，避免节拍错开

@export_group("Days")
@export var tokens_per_day := PackedFloat32Array([0.0, 0.70, 0.60, 0.50, 0.40, 0.30, 0.12, 0.05])  ## ×10 = 显示的百分比
@export var zoom_per_day := PackedFloat32Array([0.0, 0.0, 0.17, 0.34, 0.50, 0.66, 0.83, 1.0])     ## 蓝屏占画面的程度
@export var short_version := false        ## 勾上 = 四天短版（录视频用）；取消 = 原来的七天版
@export var short_day_map := PackedInt32Array([0, 1, 3, 5, 7])  ## 短版第 N 天沿用七天版第几天的 Token 和蓝屏程度
@export var short_tokens_per_day := PackedFloat32Array([0.0, 0.70, 0.50, 0.30, 0.12])  ## 短版每天开始时的 Token（×10 = 显示的百分比）
@export var token_drop_sec := 1.2         ## Token 从一个值平滑降到下一个值用的秒数（不做断崖式跳变）
@export var day_card_sub_first := "one hour"   ## 第一天的副标题（还谈不上“和往常一样”）
@export var day_card_sub_normal := "one hour, the same as always"
@export var day_card_sub_last := "the last hour"
@export var default_location := "Bedroom"
@export var player_start_x := 126.0       ## 结尾卧室里小人的起始 x

@export_group("Ending")
@export var ending_light_color := Color("#e6e0cf")   ## 开门后涌进来的白光
@export var ending_knock_count := 3
@export var ending_light_sec := 1.6

@export_group("Timing")
@export var overlay_fade_sec := 0.6
@export var day_card_hold_sec := 2.3
@export var day_card_after_sec := 0.5
@export var minutes_per_line_min := 3
@export var minutes_per_line_max := 5
@export var minutes_per_choice := 2
@export var clock_stop_minute := 57

@export_group("Log colors")
@export var log_me_color := Color("#3a4640")
@export var log_ai_color := Color("#1f2c9a")
@export var log_meta_color := Color("#6b7868")
@export var log_mark_color := Color("#2e42c6")   ## 原话被火焰重复的部分：加下划线 + 这个颜色
@export var log_meta_font_size := 4

var mode := Mode.TITLE
var day := 1
var minute := 0
var scene := "desk"
var mem := {}
var mem_id := {}
var defaults := {}
var transcript: Array = []
var _started := false
var _tweens := {}


func _ready() -> void:
	dialogue.line_started.connect(_on_line_started)
	dialogue.option_chosen.connect(_on_option_chosen)
	player.stepped.connect(func(): sfx.play(sfx.footstep))
	# 标题画面：黑暗房间里合着的笔记本
	show_scene("desk")
	laptop.lid = 1.0
	framing.z = 0.0
	calendar.set("day", 1)
	fade_rect.color.a = 0.0
	hud.hide_all()
	for c in [day_card, log_panel, end_screen]:
		c.visible = false
		c.modulate.a = 0.0
	title_screen.visible = true
	title_screen.modulate.a = 1.0
	mode = Mode.TITLE


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("advance") and not event.is_echo():
		get_viewport().set_input_as_handled()
		_advance()
	elif event.is_action_pressed("mute"):
		sfx.toggle_mute()
	elif mode == Mode.TITLE:
		for n in range(1, 8):
			if event.is_action_pressed("jump_day_%d" % n):
				start_game(n)
				return


func _advance() -> void:
	if dialogue.advance():
		return
	match mode:
		Mode.LOG:
			_log_closed.emit()
		Mode.WALK:
			player.auto_walk = true
		Mode.TITLE:
			start_game(1)
		Mode.END:
			get_tree().reload_current_scene()


# ───────────── 讲故事用的小工具 ─────────────

func A(t: String) -> void:   ## 火焰说话
	await dialogue.say("ai", t)


func M(t: String) -> void:   ## 我说话
	await dialogue.say("me", t)


func N(t: String) -> void:   ## 旁白
	await dialogue.say("nar", t)


func o(text: String, quote := "", id := "") -> Dictionary:
	return {"text": text, "quote": quote, "id": id}


## 让玩家选。key 不为空时，选项里的 quote（没有就用 text）会被记住，之后火焰会原话说回来。
func C(key: String, opts: Array) -> Dictionary:
	if key != "" and not defaults.has(key):
		defaults[key] = opts[0].quote if opts[0].quote != "" else opts[0].text
	return await dialogue.choose(key, opts)


## 取回玩家说过的话（首字母大写）
func Q(key: String) -> String:
	var s: String = mem.get(key, defaults.get(key, ""))
	return s.substr(0, 1).to_upper() + s.substr(1) if s != "" else ""


func wait(sec: float) -> void:
	await get_tree().create_timer(sec).timeout


func tw(obj: Object, prop: String, to: Variant, sec: float) -> void:
	var k := "%d:%s" % [obj.get_instance_id(), prop]
	if _tweens.has(k) and _tweens[k].is_valid():
		_tweens[k].kill()
	var t := create_tween().set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN_OUT)
	t.tween_property(obj, prop, to, sec)
	_tweens[k] = t
	await t.finished


func hide_box() -> void:
	dialogue.hide_box()


func show_scene(name_: String) -> void:
	var sounds := {"desk": desk_sound, "room": room_sound, "hall": hall_sound}
	if scene != name_ and sounds.get(scene):
		sounds[scene].exit()
	if sounds.get(name_):
		sounds[name_].enter()
	scene = name_
	desk_scene.visible = name_ == "desk"
	room_scene.visible = name_ == "room"
	hall_scene.visible = name_ == "hall"


func refresh_hud(show := true, location := "", time_override := "") -> void:
	hud.show_hud(show, day, time_override if time_override != "" else clock_text(),
		location if location != "" else default_location, scene == "desk", screen.tok)


func clock_text() -> String:
	if minute >= 60:
		return "6:00 AM"
	return "5:%02d AM" % mini(59, minute)


func set_overlay(c: Control, on: bool) -> void:
	if on:
		c.visible = true
	var t := create_tween()
	t.tween_property(c, "modulate:a", 1.0 if on else 0.0, overlay_fade_sec)
	if not on:
		t.tween_callback(func(): c.visible = false)


# ───────────── 音乐层 ─────────────

## 最后一天是第几天（短版 4，长版 7）
func last_day() -> int:
	return short_day_map.size() - 1 if short_version else 7


## 把显示的第几天换成 tokens_per_day / zoom_per_day 里的下标
func day_key(d: int) -> int:
	return short_day_map[d] if short_version and d < short_day_map.size() else d


## 第 d 天开始时的 Token
func day_tokens(d: int) -> float:
	if short_version:
		return short_tokens_per_day[mini(d, short_tokens_per_day.size() - 1)]
	return tokens_per_day[mini(d, tokens_per_day.size() - 1)]


## Token 平滑降到 to（HUD 和电量格一起跟着走）
func drain_tokens(to: float, sec := -1.0) -> void:
	if sec < 0.0:
		sec = token_drop_sec
	var from := screen.tok
	var steps := maxi(1, roundi(sec / 0.06))
	for i in steps:
		screen.tok = lerpf(from, to, float(i + 1) / steps)
		refresh_hud(true)
		await wait(sec / steps)


func start_flame_music(d: int) -> void:
	if flame_music == null:
		return
	if sync_flame_to_bar and desk_sound and not desk_sound.ambience_players.is_empty():
		var bar := 4.0 * 60.0 / music_bpm
		var pos := desk_sound.ambience_players[0].get_playback_position()
		await wait(fposmod(-pos, bar))
	var k := clampf(day_tokens(d) / maxf(tokens_per_day[1], 0.001), 0.0, 1.0)
	flame_music.volume_db = -40.0
	flame_music.play()
	tw(flame_music, "volume_db", lerpf(flame_music_quiet_db, flame_music_loud_db, k), flame_music_fade_in_sec)
	duck_ambience(true)


func stop_flame_music() -> void:
	if flame_music == null or not flame_music.playing:
		return
	duck_ambience(false)
	await tw(flame_music, "volume_db", -40.0, flame_music_fade_out_sec)
	flame_music.stop()


func duck_ambience(on: bool) -> void:
	var idx := AudioServer.get_bus_index(ambience_bus)
	if idx < 0:
		return
	var t := create_tween()
	t.tween_method(func(v: float): AudioServer.set_bus_volume_db(idx, v), AudioServer.get_bus_volume_db(idx), duck_db if on else 0.0, duck_fade_sec)


# ───────────── 一天的固定段落 ─────────────

func boot_screen(d: int) -> void:
	hide_box()
	for i in 4:
		screen.screen_on = 1.0
		sfx.play(sfx.boot_tick, (120.0 + i * 40.0) / 120.0)
		await wait(0.07 + i * 0.02)
		screen.screen_on = 0.0
		await wait(0.11)
	screen.screen_on = 1.0
	sfx.play(sfx.boot_chime)
	start_flame_music(d)
	await tw(screen, "flame", day_tokens(d) / 0.7, 1.1)


func show_day_card(d: int) -> void:
	day_card_title.text = "DAY %d" % d
	day_card_date.text = "%s · 5:00 AM" % hud.weekday_names[d]
	day_card_sub.text = day_card_sub_last if d == last_day() else (day_card_sub_first if d == 1 else day_card_sub_normal)
	set_overlay(day_card, true)
	sfx.play(sfx.day_card)
	await wait(day_card_hold_sec)
	set_overlay(day_card, false)
	await wait(day_card_after_sec)


func setup_desk(d: int) -> void:
	show_scene("desk")
	day = d
	minute = 0
	screen.tok = day_tokens(d)
	screen.refl = 0.0
	screen.smoke.clear()
	screen.flame = 0.0
	screen.screen_on = 0.0
	laptop.lid = 1.0 if d == 1 else 0.0
	framing.z = zoom_per_day[day_key(d)]
	calendar.set("day", d)
	refresh_hud(true)


func end_of_day() -> void:
	minute = 60
	refresh_hud(true)
	await drain_tokens(day_tokens(day + 1))
	await N("6:00. The hour is up. The flame folds itself small, and the screen goes to sleep.")
	hide_box()
	stop_flame_music()
	await tw(screen, "flame", 0.0, 0.9)
	await tw(screen, "screen_on", 0.0, 0.5)
	await tw(fade_rect, "color:a", 1.0, 0.9)


func show_log() -> void:
	var keys_order := ["who", "hope1", "fail", "hope2", "world", "hope3", "door", "hope4"]
	var bb := ""
	for k in keys_order:
		var q: String = String(mem.get(k, defaults.get(k, ""))).strip_edges()
		if q == "":
			continue
		var ql := q.to_lower()
		var ai_lines := transcript.filter(func(e): return e.who == "ai" and String(e.text).to_lower().contains(ql))
		if ai_lines.is_empty():
			continue
		for e in transcript:
			if e.who == "me" and String(e.text).to_lower().contains(ql):
				bb += _log_entry(e, q, log_me_color, "ME")
				break
		for e in ai_lines:
			bb += "[indent]" + _log_entry(e, q, log_ai_color, "FLAME") + "[/indent]"
	log_text.text = bb
	set_overlay(log_panel, true)
	hide_box()
	mode = Mode.LOG
	sfx.play(sfx.log_open)
	await _log_closed
	set_overlay(log_panel, false)
	mode = Mode.IDLE
	await wait(0.4)


func _log_entry(e: Dictionary, q: String, col: Color, who: String) -> String:
	var text: String = e.text
	var i := text.to_lower().find(q.to_lower())
	var esc := func(s: String) -> String: return s.replace("[", "[lb]")
	var body: String
	if i < 0:
		body = esc.call(text)
	else:
		body = esc.call(text.substr(0, i)) + "[u][color=#%s]%s[/color][/u]" % [log_mark_color.to_html(false), esc.call(text.substr(i, q.length()))] + esc.call(text.substr(i + q.length()))
	return "[color=#%s][font_size=%d][color=#%s]DAY %d · %s[/color][/font_size]  %s[/color]\n" % [col.to_html(false), log_meta_font_size, log_meta_color.to_html(false), e.day, who, body]


# ───────────── 流程 ─────────────

## 直接跳到后面的日子时，假装前几天每次都选了第一项
func preset_history(to_day: int) -> void:
	var p0 := {
		"who": [1, "Honestly? I don't know who I am anymore.", "I don't know who I am anymore.", "low"],
		"hope1": [1, "Okay. It's nice to talk to something that answers.", "it's nice to talk to something that answers.", "low"],
		"fail": [2, "I quit everything halfway. School. Work. People.", "I quit everything halfway.", "low"],
		"hope2": [2, "I'd say you're allowed to be slow.", "you're allowed to be slow.", "low"],
		"world": [3, "So quiet you can hear the traffic lights click for no one.", "you can hear the traffic lights click for no one.", "low"],
		"hope3": [3, "I wonder if someone else still wakes up at five.", "someone else still wakes up at five.", "low"],
		"door": [4, "Last night there was light under the neighbour's door. I pretended I didn't see it.", "I pretended I didn't see it.", "low"],
		"hope4": [4, "I don't know. Maybe I'd just ask if they're awake too.", "are you awake too?", "low"],
	}
	for k in p0:
		var v: Array = p0[k]
		if v[0] < to_day:
			mem[k] = v[2]
			mem_id[k] = v[3]
			transcript.append({"day": v[0], "who": "me", "text": v[1]})
	for echo in [["hope1", 3], ["hope2", 4], ["hope3", 5], ["who", 5]]:
		if echo[1] < to_day:
			transcript.append({"day": echo[1], "who": "ai", "text": Q(echo[0])})
	transcript.sort_custom(func(a, b): return a.day < b.day)


func start_game(first_day: int) -> void:
	if _started:
		return
	_started = true
	set_overlay(title_screen, false)
	mode = Mode.IDLE
	if first_day > 1:
		preset_history(first_day)
	await tw(fade_rect, "color:a", 1.0, 0.6)
	for d in range(mini(first_day, last_day()), last_day() + 1):
		fade_rect.color.a = 1.0
		hud.hide_all()
		await show_day_card(d)
		setup_desk(d)
		tw(fade_rect, "color:a", 0.0, 0.9)
		await story.play_day(d)
		if d < last_day():
			await end_of_day()
	await story.play_ending()


func _on_line_started(who: String, text: String) -> void:
	transcript.append({"day": day, "who": who, "text": text})
	if scene == "desk" and who != "nar" and minute < clock_stop_minute:
		minute += randi_range(minutes_per_line_min, minutes_per_line_max)
		refresh_hud(true)


func _on_option_chosen(key: String, opt: Dictionary) -> void:
	if key != "":
		mem[key] = opt.quote if opt.quote != "" else opt.text
		mem_id[key] = opt.id
	transcript.append({"day": day, "who": "me", "text": opt.text})
	if scene == "desk":
		sfx.type_burst(String(opt.text).length())
	if scene == "desk" and minute < clock_stop_minute:
		minute += minutes_per_choice
		refresh_hud(true)
