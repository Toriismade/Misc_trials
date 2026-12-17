class_name PixelDraw
extends RefCounted
## 像素绘制小工具：只在 _draw() 里调用，不创建任何节点。


static func rect(ci: CanvasItem, x: float, y: float, w: float, h: float, c: Color) -> void:
	if w <= 0.0 or h <= 0.0:
		return
	ci.draw_rect(Rect2(x, y, w, h), c)


## Bresenham 像素线（与 demo 的 line() 一致）
static func line(ci: CanvasItem, x0: int, y0: int, x1: int, y1: int, c: Color) -> void:
	var dx := absi(x1 - x0)
	var dy := -absi(y1 - y0)
	var sx := 1 if x0 < x1 else -1
	var sy := 1 if y0 < y1 else -1
	var e := dx + dy
	while true:
		ci.draw_rect(Rect2(x0, y0, 1, 1), c)
		if x0 == x1 and y0 == y1:
			break
		var e2 := 2 * e
		if e2 >= dy:
			e += dy
			x0 += sx
		if e2 <= dx:
			e += dx
			y0 += sy


static func outline(ci: CanvasItem, pts: Array, c: Color) -> void:
	for i in pts.size():
		var a: Vector2i = pts[i]
		var b: Vector2i = pts[(i + 1) % pts.size()]
		line(ci, a.x, a.y, b.x, b.y, c)


## 多段渐变：stops = [[位置0..1, Color], ...]
static func gradient(stops: Array, t: float) -> Color:
	for i in range(1, stops.size()):
		if t <= stops[i][0]:
			var span: float = stops[i][0] - stops[i - 1][0]
			var k: float = clampf((t - stops[i - 1][0]) / span, 0.0, 1.0)
			return (stops[i - 1][1] as Color).lerp(stops[i][1], k)
	return stops[stops.size() - 1][1]
