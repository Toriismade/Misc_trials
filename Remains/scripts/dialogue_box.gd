class_name DialogueBox
extends Control
## 底部对话框：打字机效果 + 选项。由 GameDirector 调用 say() / choose()。

signal line_started(who: String, text: String)    ## 每句台词开始时（导演用来推进时钟、记日志）
signal option_chosen(key: String, option: Dictionary)
signal _advanced
signal _picked(option: Dictionary)

@export var sfx: Sfx
@export var option_scene: PackedScene             ## scenes/choice_option.tscn

@export_group("Nodes")
@export var frame: PanelContainer
@export var body_label: Label
@export var choice_list: VBoxContainer
@export var name_tag: PanelContainer
@export var name_label: Label
@export var more_anchor: Node2D                  ## “下一句”小三角
@export var hint_box: PanelContainer             ## 结尾走路时顶部的提示框
@export var hint_label: Label

@export_group("Look")
@export var flame_name := "FLAME"
@export var me_name := "ME"
@export var flame_text_color := Color("#1f2c9a")
@export var me_text_color := Color("#0a0b0c")
@export var narrator_text_color := Color("#3a4640")
@export var flame_tag_style: StyleBox
@export var me_tag_style: StyleBox
@export var more_offset_from_corner := Vector2(11, 7)
@export var more_bob_pixels := 1.0
@export var more_bob_period_sec := 0.8

@export_group("Feel")
@export var char_interval_sec := 0.030
@export var narrator_char_interval_sec := 0.026

var _who := ""
var _typing := false
var _waiting := false
var _shown := 0
var _acc := 0.0
var _choosing := false
var _sel := 0
var _options: Array = []
var _choice_key := ""
var _t := 0.0


func _ready() -> void:
	hide_box()
	hint_box.visible = false


func is_busy() -> bool:
	return _typing or _waiting or _choosing


func say(who: String, text: String) -> void:
	_show(who)
	body_label.visible = true
	body_label.text = text
	body_label.visible_characters = 0
	_shown = 0
	_acc = 0.0
	_typing = true
	_waiting = false
	more_anchor.visible = false
	line_started.emit(who, text)
	await _advanced


## options: Array of {text, quote, id}。返回被选中的那一项。
func choose(key: String, options: Array) -> Dictionary:
	_show("me")
	body_label.visible = false
	more_anchor.visible = false
	_clear_options()
	_options = options
	_choice_key = key
	for i in options.size():
		var opt: ChoiceOption = option_scene.instantiate()
		choice_list.add_child(opt)
		opt.setup(i, options[i].text)
		opt.picked.connect(_pick)
		opt.hovered.connect(func(idx): _sel = idx; _paint())
	_sel = 0
	_paint()
	_choosing = true
	var o: Dictionary = await _picked
	return o


## 玩家按 Enter / 点击。返回 true 表示对话框处理了这次输入。
func advance() -> bool:
	if _typing:
		_finish_typing()
		return true
	if _waiting:
		_waiting = false
		_advanced.emit()
		return true
	if _choosing:
		_pick(_sel)
		return true
	return false


func show_hint(text: String) -> void:
	hint_label.text = text
	hint_box.visible = true


func hide_hint() -> void:
	hint_box.visible = false


func hide_box() -> void:
	frame.visible = false
	name_tag.visible = false


func _show(who: String) -> void:
	_who = who
	frame.visible = true
	name_tag.visible = who != "nar"
	if who == "ai":
		name_label.text = flame_name
		name_tag.add_theme_stylebox_override("panel", flame_tag_style)
		body_label.add_theme_color_override("font_color", flame_text_color)
	elif who == "me":
		name_label.text = me_name
		name_tag.add_theme_stylebox_override("panel", me_tag_style)
		body_label.add_theme_color_override("font_color", me_text_color)
	else:
		body_label.add_theme_color_override("font_color", narrator_text_color)


func _process(delta: float) -> void:
	_t += delta
	if _typing:
		var interval := narrator_char_interval_sec if _who == "nar" else char_interval_sec
		_acc += delta
		var text := body_label.text
		while _typing and _acc >= interval:
			_acc -= interval
			_shown += 1
			body_label.visible_characters = _shown
			if _shown % 2 == 0 and _shown < text.length() and text[_shown] != " " and sfx:
				sfx.play_blip(_who)
			if _shown >= text.length():
				_finish_typing()
	if frame.visible:
		more_anchor.position = frame.size - more_offset_from_corner
		if int(_t / (more_bob_period_sec / 2.0)) % 2 == 1:
			more_anchor.position.y += more_bob_pixels


func _unhandled_input(event: InputEvent) -> void:
	if not _choosing:
		return
	if event.is_action_pressed("choice_up"):
		_sel = (_sel + _options.size() - 1) % _options.size()
		_paint()
		if sfx: sfx.play(sfx.choice_move)
		get_viewport().set_input_as_handled()
	elif event.is_action_pressed("choice_down"):
		_sel = (_sel + 1) % _options.size()
		_paint()
		if sfx: sfx.play(sfx.choice_move)
		get_viewport().set_input_as_handled()


func _finish_typing() -> void:
	_typing = false
	_waiting = true
	body_label.visible_characters = -1
	more_anchor.visible = true


func _paint() -> void:
	var i := 0
	for c in choice_list.get_children():
		if c is ChoiceOption and not c.is_queued_for_deletion():
			c.set_selected(i == _sel)
			i += 1


func _clear_options() -> void:
	for c in choice_list.get_children():
		choice_list.remove_child(c)
		c.queue_free()


func _pick(i: int) -> void:
	if not _choosing:
		return
	_choosing = false
	var o: Dictionary = _options[i]
	if sfx:
		sfx.play(sfx.choice_confirm)
	_clear_options()
	hide_box()
	option_chosen.emit(_choice_key, o)
	_picked.emit(o)
