extends Label
## 标题画面“click or press Enter”一闪一闪。

@export var period_sec := 1.1

var _t := 0.0


func _process(delta: float) -> void:
	_t += delta
	self_modulate.a = 1.0 if fmod(_t, period_sec) < period_sec / 2.0 else 0.0
