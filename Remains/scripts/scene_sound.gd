class_name SceneSound
extends Node2D
## 挂在三个场景根节点上：进入场景时把“耳朵”设为当前听者，并淡入本场景的环境声；离开时停掉。
## 环境声播放器（AudioStreamPlayer2D）都直接摆在 .tscn 里，位置 = 声音的来源。

@export var ears: AudioListener2D
@export var ambience_players: Array[AudioStreamPlayer2D] = []
@export var fade_in_sec := 1.5
@export var silent_db := -40.0

var _base_db := {}


func _ready() -> void:
	for p in ambience_players:
		_base_db[p] = p.volume_db


func enter() -> void:
	if ears:
		ears.make_current()
	for p in ambience_players:
		if p.playing:
			continue
		p.volume_db = silent_db
		p.play()
		create_tween().tween_property(p, "volume_db", _base_db[p], fade_in_sec)


func exit() -> void:
	for p in ambience_players:
		p.stop()
