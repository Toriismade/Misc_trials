class_name Laptop
extends Node2D
## 桌上的笔记本：底座 + 可开合的盖子。节点原点 = 底座左上角 (125, 116)。

@export var palette: FlamePalette
## 1 = 合上，0 = 完全打开
@export_range(0.0, 1.0) var lid := 1.0:
	set(v):
		lid = v
		queue_redraw()
@export var open_lid_height := 37


func _draw() -> void:
	if palette == null:
		return
	var P := palette
	# 键盘底座（相对原点偏移，坐标与 demo 一致减去 125,116）
	for i in 6:
		PixelDraw.rect(self, -3 - i, i, 56 + i * 2, 1, P.s2 if i == 0 else P.s1)
	for x in range(0, 50, 3):
		PixelDraw.rect(self, x, 2, 1, 1, P.k)
	for x in range(-1, 51, 3):
		PixelDraw.rect(self, x, 4, 1, 1, P.k)
	PixelDraw.rect(self, 18, 5, 14, 1, P.k)
	PixelDraw.line(self, -9, 6, -4, 0, P.k)
	PixelDraw.line(self, 59, 6, 53, 0, P.k)
	# 盖子
	var bh := roundi(open_lid_height * (1.0 - lid)) + 2
	var y := -bh
	PixelDraw.rect(self, 0, y, 50, bh, P.k)
	PixelDraw.outline(self, [Vector2i(0, y), Vector2i(49, y), Vector2i(49, -1), Vector2i(0, -1)], P.s1)
	if bh <= 8:
		PixelDraw.rect(self, 1, y + 1, 48, maxi(0, bh - 1), P.s1)
