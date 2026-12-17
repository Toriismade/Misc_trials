extends Node2D
## 走廊吸顶灯偶尔暗一下。节点原点 = 灯管左上角 (112, 7)。

@export var palette: FlamePalette
@export var lamp_size := Vector2(16, 3)
@export var flicker_speed := 23.0
@export var flicker_gate_speed := 3.0

var _t := 0.0


func _process(delta: float) -> void:
	_t += delta
	queue_redraw()


func _draw() -> void:
	if palette and sin(_t * flicker_speed) < -0.9 and sin(_t * flicker_gate_speed) < 0.0:
		draw_rect(Rect2(Vector2.ZERO, lamp_size), palette.s3)
