class_name Player
extends Node2D
## 结尾在卧室里走向门口（第一人称、平视）。看不到自己，只有画面往门口推近、随脚步上下晃。
## 仍然用 position.x 记录“走了多远”：从 start_x 走到 door_x（和旧版接口一致，剧情脚本不用改）。
## 推近的是 view 这个节点（卧室画面），以 door_focus 为中心放大。

signal reached_door
signal stepped

@export var view: Node2D                    ## 要推近的卧室画面（RoomView）
@export var ears: Node2D                    ## 可选：耳朵跟着往门口走
@export var walk_speed := 30.0              ## 每秒前进多少（和 start_x..door_x 同一单位）
@export var min_x := 126.0                  ## 往回退最多退到这里（= 起点）
@export var door_x := 186.0                 ## 走到这里触发 reached_door
@export var step_interval_sec := 0.18

@export_group("First person feel")
@export var door_focus := Vector2(174.5, 102.5)   ## 门在画面里的位置（推近的中心）
@export var max_zoom := 2.6                        ## 走到门口时放大多少倍
@export var bob_pixels := Vector2(0.6, 1.6)        ## 走路时画面左右/上下晃动幅度
@export var door_screen_target := Vector2(120, 104)  ## 走到门口时门在屏幕上的位置
@export var view_size := Vector2(240, 180)          ## 画面大小（推近时不让画面边缘露出来）
@export var ears_start := Vector2(120, 175)

## 由剧情脚本打开；打开后按 → / D 或点击即可走
var walking_enabled := false
var auto_walk := false

var _start_x := 0.0
var _acc := 0.0
var _phase := 0.0
var _bob := 0.0
var _done := false


func _ready() -> void:
	_start_x = position.x


func start_walk() -> void:
	walking_enabled = true
	auto_walk = false
	_done = false
	_start_x = position.x


func _process(delta: float) -> void:
	var dir := 0
	if walking_enabled:
		if auto_walk or Input.is_action_pressed("walk_right"):
			dir = 1
		elif Input.is_action_pressed("walk_left"):
			dir = -1
	if dir != 0:
		position.x = clampf(position.x + dir * walk_speed * delta, min_x, door_x)
		_phase += delta * PI / step_interval_sec
		_bob = 1.0
		_acc += delta
		if _acc > step_interval_sec * 2.0:
			_acc = 0.0
			stepped.emit()
	else:
		_bob = move_toward(_bob, 0.0, delta * 4.0)
	_apply_view()
	if walking_enabled and position.x >= door_x and not _done:
		_done = true
		walking_enabled = false
		reached_door.emit()


func _apply_view() -> void:
	var span := maxf(0.001, door_x - _start_x)
	var t := clampf((position.x - _start_x) / span, 0.0, 1.0)
	var k := lerpf(1.0, max_zoom, t * t * (3.0 - 2.0 * t))
	var bob := Vector2(sin(_phase) * bob_pixels.x, -absf(sin(_phase)) * bob_pixels.y) * _bob
	if view:
		view.scale = Vector2(k, k)
		var pos := door_focus.lerp(door_screen_target, t) - door_focus * k
		pos.x = clampf(pos.x, view_size.x - view_size.x * k, 0.0)
		pos.y = clampf(pos.y, view_size.y - view_size.y * k, 0.0)
		view.position = pos + bob
	if ears:
		ears.position = ears_start.lerp(door_focus, t)
