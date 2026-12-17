extends Node2D
## 墙上日历：已经过去的日子被涂黑。

@export var palette: FlamePalette
@export var day := 1:
	set(v):
		day = v
		queue_redraw()
@export var cell_size := Vector2(2, 3)
@export var cell_step := Vector2(3, 5)
@export var columns := 4


func _draw() -> void:
	if palette == null:
		return
	for i in 7:
		var p := Vector2((i % columns) * cell_step.x, floorf(i / float(columns)) * cell_step.y)
		draw_rect(Rect2(p, cell_size), palette.k if i < day - 1 else palette.s1)
