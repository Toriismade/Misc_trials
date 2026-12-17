extends Node2D
## 桌前窗外：远处城市闪烁的灯 + 一架慢慢飞过的送货无人机（一个像素点）。
## 节点放在窗户左上角，夹在 DeskSky 和 DeskForeground 两张图之间。

@export var palette: FlamePalette
@export var window_size := Vector2(84, 60)
@export var light_count := 80
@export var random_seed := 11
@export var drone_speed := 7.0      ## 像素/秒
@export var drone_height := 30.0

var _lights: Array = []
var _t := 0.0


func _ready() -> void:
	var r := RandomNumberGenerator.new()
	r.seed = random_seed
	for i in light_count:
		var q := r.randf()
		_lights.append({"u": r.randf(), "v": 0.5 + r.randf() * 0.28, "ph": r.randf() * TAU, "sp": 0.5 + r.randf() * 2.0, "warm": q < 0.5})


func _process(delta: float) -> void:
	_t += delta
	queue_redraw()


func _draw() -> void:
	if palette == null:
		return
	for l in _lights:
		if sin(_t * l.sp + l.ph) < -0.85:
			continue
		var c: Color = palette.w if l.warm else palette.s4
		draw_rect(Rect2(roundf(l.u * (window_size.x - 1)), roundf(l.v * window_size.y), 1, 1), c)
	var dx := fmod(_t * drone_speed, window_size.x + 60.0) - 30.0
	if dx > 0.0 and dx < window_size.x and int(_t * 3.0) % 2 == 1:
		draw_rect(Rect2(roundf(dx), drone_height, 1, 1), palette.w)
