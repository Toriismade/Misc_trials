class_name WorldFraming
extends Node
## 每天一个固定的、更近的取景（硬切，不推镜）。
## 通过改 GameWorld 这个 CanvasLayer 的 transform 实现，等价于 demo 里的裁切缩放。

@export var world_layer: CanvasLayer
@export var view_size := Vector2(240, 180)          ## 世界画面原始尺寸
@export var closest_view_width := 48.0              ## z = 1 时取景宽度（只剩屏幕）
@export var far_center := Vector2(120, 90)          ## z = 0 时取景中心
@export var near_center := Vector2(150, 96.5)       ## z = 1 时取景中心（笔记本屏幕）
@export var shake_pixels := Vector2(6, 4)           ## 敲门时画面抖动幅度

## 0 = 整个房间，1 = 蓝色屏幕占满画面
@export_range(0.0, 1.0) var z := 0.0
## >0 时画面抖动
@export_range(0.0, 1.0) var shake := 0.0


func _process(_delta: float) -> void:
	if world_layer == null:
		return
	var zz := clampf(z, 0.0, 1.0)
	var cw := view_size.x * pow(closest_view_width / view_size.x, zz)
	var ch := cw * view_size.y / view_size.x
	var t := (view_size.x - cw) / (view_size.x - closest_view_width)
	var c := far_center.lerp(near_center, t)
	c.x = clampf(c.x, cw / 2.0, view_size.x - cw / 2.0)
	c.y = clampf(c.y, ch / 2.0, view_size.y - ch / 2.0)
	var k := view_size.x / cw
	var origin := -(c - Vector2(cw, ch) / 2.0) * k
	if shake > 0.0:
		origin += Vector2(roundf((randf() - 0.5) * shake * shake_pixels.x), roundf((randf() - 0.5) * shake * shake_pixels.y))
	world_layer.transform = Transform2D(0.0, Vector2(k, k), 0.0, origin)
