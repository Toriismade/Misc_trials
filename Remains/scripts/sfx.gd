class_name Sfx
extends Node
## 音效播放器。所有音效都是 @export 的 AudioStream，可以在检查器里直接拖拽替换。
## voices 是场景里预先摆好的几个 AudioStreamPlayer，轮流使用，避免短音互相打断。

@export var voices: Array[AudioStreamPlayer] = []
@export var muted := false

@export_group("Dialogue")
@export var blip_flame: AudioStream
@export var blip_me: AudioStream
@export var blip_narrator: AudioStream
@export var choice_move: AudioStream
@export var choice_confirm: AudioStream
@export var flame_blip_enabled := false     ## 火焰说话时是否有逐字音（默认关：只有我打字时有声音）
@export var narrator_blip_enabled := false  ## 旁白是否有逐字音（默认关）
@export_range(0.0, 0.5) var flame_blip_pitch_jitter := 0.17  ## 火焰说话时每个字音高的随机浮动

@export_group("Positional voices (摆在场景里的 AudioStreamPlayer2D)")
@export var flame_voice: AudioStreamPlayer2D     ## 小火说话：在屏幕上，Flame 总线
@export var typing_voice: AudioStreamPlayer2D    ## 我打字：在键盘上，Typing 总线
@export var door_knock_voice: AudioStreamPlayer2D  ## 结尾真正的敲门：在邻居门上，和背景里的敲门声同位置、同采样
@export var typing_clicks: AudioStream           ## 键盘敲击（AudioStreamRandomizer，多种随机）
@export var typing_gap_min_sec := 0.04
@export var typing_gap_max_sec := 0.09
@export var typing_burst_max_clicks := 18

@export_group("Story")
@export var boot_tick: AudioStream
@export var boot_chime: AudioStream
@export var day_card: AudioStream
@export var log_open: AudioStream
@export var flame_out: AudioStream
@export var footstep: AudioStream
@export var knock: AudioStream
@export var door_open: AudioStream      ## 结尾：打开自己的门

var _next := 0


func play(stream: AudioStream, pitch := 1.0, volume_db := 0.0) -> void:
	if muted or stream == null or voices.is_empty():
		return
	var p := voices[_next]
	_next = (_next + 1) % voices.size()
	p.stream = stream
	p.pitch_scale = pitch
	p.volume_db = volume_db
	p.play()


func play_blip(who: String) -> void:
	match who:
		"ai":
			if not flame_blip_enabled:
				return
			if flame_voice:
				play_at(flame_voice, blip_flame, 1.0 + randf() * flame_blip_pitch_jitter)
			else:
				play(blip_flame, 1.0 + randf() * flame_blip_pitch_jitter)
		"me":
			if typing_voice and typing_clicks:
				play_at(typing_voice, typing_clicks)
			else:
				play(blip_me)
		_:
			if narrator_blip_enabled:
				play(blip_narrator)


## 在场景里某个位置播放（用于有空间位置的声音）
func play_at(voice: AudioStreamPlayer2D, stream: AudioStream, pitch := 1.0) -> void:
	if muted or voice == null or stream == null:
		return
	voice.stream = stream
	voice.pitch_scale = pitch
	voice.play()


## 选完选项后，按句子长度补一小段敲键盘的声音
func type_burst(char_count: int) -> void:
	var n := mini(typing_burst_max_clicks, maxi(3, char_count / 3))
	for i in n:
		play_at(typing_voice, typing_clicks)
		await get_tree().create_timer(randf_range(typing_gap_min_sec, typing_gap_max_sec)).timeout


func play_door_knock() -> void:
	if door_knock_voice:
		play_at(door_knock_voice, knock)
	else:
		play(knock)


func toggle_mute() -> void:
	muted = not muted
