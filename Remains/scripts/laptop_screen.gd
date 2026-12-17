class_name LaptopScreen
extends Node2D
## 笔记本屏幕：蓝色发光、火焰（AI）、Token 电量条、熄灭后的烟、黑屏里的倒影。
## 节点原点 = 屏幕左上角，世界坐标 (128, 80)。全部是程序绘制，颜色读 palette 和下方 @export。

@export var palette: FlamePalette
@export var laptop: Laptop                 ## 盖子没完全打开时不画屏幕
@export var glow_sprite: Sprite2D          ## 屏幕往桌面/墙上漫出的蓝光贴图
@export var screen_size := Vector2(44, 33)

@export_group("State (由剧情脚本 tween)")
@export_range(0.0, 1.0) var screen_on := 0.0   ## 屏幕亮度
@export_range(0.0, 1.5) var flame := 0.0       ## 火焰大小
@export_range(0.0, 1.0) var tok := 0.0         ## Token 余量（×10 = 电量格数）
@export_range(0.0, 1.0) var refl := 0.0        ## 黑屏倒影显现程度

@export_group("Screen look")
@export var glow_center := Color("#5468e4")
@export var glow_mid := Color("#2e42c6")
@export var glow_edge := Color("#141c6a")
@export var grain_count := 160
@export var grain_seed := 5

@export_group("Flame feel")
@export var flame_core_color := Color("#e6e0cf")
@export var flame_outer_color := Color("#b4bfae")
@export var flame_sway_speed := 2.6
@export var flame_flicker_speed := 9.0
@export var flame_spark_speed := 13.0
@export var blink_period_sec := 4.2
@export var blink_duration_sec := 0.14
@export var flame_base_height := 0.64      ## 火焰底部在屏幕高度上的位置（0..1）
@export var flame_max_height := 0.48       ## 火焰最大高度（相对屏幕高度）

@export_group("Smoke")
@export var smoke_rise_speed := 0.12
@export var smoke_drift := 0.02
@export var smoke_fade_speed := 0.45

var smoke: Array = []
var _t := 0.0
var _grain: Array = []


func _ready() -> void:
	var r := RandomNumberGenerator.new()
	r.seed = grain_seed
	for i in grain_count:
		_grain.append([r.randf(), r.randf(), r.randf() < 0.5])


func add_smoke_puff(count: int) -> void:
	for i in count:
		smoke.append({"u": 0.5 + (randf() - 0.5) * 0.04, "v": 0.55 - i * 0.01, "life": 1.0 + randf() * 0.6})


func _process(delta: float) -> void:
	_t += delta
	for s in smoke:
		s.v -= delta * smoke_rise_speed
		s.u += sin(_t * 3.0 + s.v * 20.0) * delta * smoke_drift
		s.life -= delta * smoke_fade_speed
	smoke = smoke.filter(func(s): return s.life > 0.0)
	if glow_sprite and laptop:
		glow_sprite.modulate.a = minf(1.0, screen_on) if laptop.lid < 0.5 else 0.0
	queue_redraw()


func _draw() -> void:
	if palette == null or (laptop and laptop.lid >= 0.01):
		return
	var P := palette
	var w := screen_size.x
	var h := screen_size.y
	var p := 1.0
	PixelDraw.rect(self, 0, 0, w, h, P.k)
	if screen_on > 0.0:
		var a := minf(1.0, screen_on)
		var stops := [[0.0, glow_center], [0.45, glow_mid], [1.0, glow_edge]]
		for yy in int(h):
			for xx in int(w):
				var d := Vector2((xx - w / 2.0) / (w * 0.62), (yy - h * 0.55) / (h * 0.7)).length()
				var c := PixelDraw.gradient(stops, d)
				c.a = a
				draw_rect(Rect2(xx, yy, 1, 1), c)
		for g in _grain:
			var c2: Color = P.b1 if g[2] else P.b3
			c2.a = a
			draw_rect(Rect2(floorf(g[0] * w), floorf(g[1] * h), 1, 1), c2)
		var kb := P.k
		kb.a = a
		draw_rect(Rect2(0, 0, w, 1), kb)
		draw_rect(Rect2(0, h - 1, w, 1), kb)
		draw_rect(Rect2(0, 0, 1, h), kb)
		draw_rect(Rect2(w - 1, 0, 1, h), kb)
	if flame > 0.005 and screen_on > 0.3:
		_draw_flame(w / 2.0, h * flame_base_height, h * flame_max_height * (0.25 + 0.75 * flame), p)
	for s in smoke:
		var sc := P.s3
		sc.a = clampf(s.life, 0.0, 1.0)
		draw_rect(Rect2(roundf(s.u * w), roundf(s.v * h), p, p), sc)
	if refl > 0.0:
		_draw_reflection(w, h)
	if screen_on > 0.5:
		var lit := roundi(tok * 10.0)
		var bx := 4.0
		var by := 4.0
		PixelDraw.rect(self, bx - 1, by - 1, 21, 4, P.k)
		for i in 10:
			PixelDraw.rect(self, bx + i * 2, by, 1, 2, P.w if i < lit else P.b1)


func _draw_flame(cx: float, base_y: float, fh: float, p: float) -> void:
	var rows := maxi(5, roundi(fh / p))
	var fw := fh * 0.74
	var cells := {}
	var c0 := roundi(cx / p)
	for j in rows:
		var tt := float(j) / rows
		var sh: float
		if tt < 0.3:
			sh = sqrt(maxf(0.0, 1.0 - pow((0.3 - tt) / 0.3, 2)))
		else:
			sh = pow(maxf(0.0, 1.0 - (tt - 0.3) / 0.7), 1.15)
		sh *= 1.0 + 0.1 * sin(_t * flame_flicker_speed + j * 1.7) * tt
		var half := fw / 2.0 * maxf(sh, 0.02) / p
		var sway := roundi(sin(_t * flame_sway_speed + tt * 3.0) * fw * 0.12 * tt / p)
		for i in range(-ceili(half), ceili(half) + 1):
			var d := absf(i) / maxf(half, 0.001)
			if d > 1.0:
				continue
			cells[Vector2i(c0 + sway + i, j)] = flame_core_color if (d < 0.42 and tt < 0.6) else flame_outer_color
	if sin(_t * flame_spark_speed) > 0.0:
		cells[Vector2i(c0 + roundi(sin(_t * flame_sway_speed + 3.0) * fw * 0.12 / p), rows)] = flame_outer_color
	var Y := func(j: int) -> float: return roundf(base_y - (j + 1) * p)
	# 先画黑色描边
	for key in cells.keys():
		for dd in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
			var n: Vector2i = key + dd
			if not cells.has(n) and n.y >= 0:
				draw_rect(Rect2(n.x * p, Y.call(n.y), p, p), palette.k)
	draw_rect(Rect2((c0 - ceili(fw / 2.0 / p)) * p, Y.call(-1), ceili(fw / p) * p + p, p), palette.k)
	for key in cells.keys():
		draw_rect(Rect2(key.x * p, Y.call(key.y), p, p), cells[key])
	# 眼睛
	var er := roundi(rows * 0.3)
	var blink := fmod(_t, blink_period_sec) < blink_duration_sec
	var ex := maxi(1, roundi(fw * 0.15 / p))
	var sway0 := roundi(sin(_t * flame_sway_speed + 0.9) * fw * 0.12 * 0.3 / p)
	for s in [-1, 1]:
		draw_rect(Rect2((c0 + sway0 + s * ex) * p, Y.call(er) - (0.0 if blink else p), p, p if blink else p * 2), palette.k)


func _draw_reflection(w: float, h: float) -> void:
	var p := w / 70.0
	var inside := func(u: float, v: float) -> bool:
		var head := pow((u - 0.5) / 0.17, 2) + pow((v - 0.44) / 0.22, 2) < 1.0
		var neck := absf(u - 0.5) < 0.07 and v > 0.6 and v < 0.78
		var sh := v > 0.74 and absf(u - 0.5) < 0.17 + (v - 0.74) * 1.9
		return head or neck or sh
	var a := minf(1.0, refl)
	var yy := p
	while yy < h - p:
		var xx := p
		while xx < w - p:
			var u := xx / w
			var v := yy / h
			if inside.call(u, v):
				var c := palette.s0
				var hair_line := 0.37 + 0.05 * (int(floorf(u * 18.0)) % 2)
				if v < hair_line and pow((u - 0.5) / 0.19, 2) + pow((v - 0.42) / 0.26, 2) < 1.0:
					c = palette.k2
				if not inside.call(u - p / w * 1.5, v):
					c = palette.b1
				c.a = a
				draw_rect(Rect2(xx, yy, p, p), c)
			xx += p
		yy += p
	# 垂下来的几缕头发
	for i in range(1, 5):
		var hu := 0.3 + i * 0.08
		var hl := 0.06 + (i % 2) * 0.05
		var hv := 0.3
		while hv < 0.3 + hl + 0.12:
			var hc := palette.k2
			hc.a = a
			draw_rect(Rect2(roundf(hu * w / p) * p, roundf(hv * h / p) * p, p, p), hc)
			hv += p / h
	# 眼睛
	var ec := palette.s2
	ec.a = a
	var ey := roundf(h * 0.47 / p) * p
	draw_rect(Rect2(roundf(w * 0.44 / p) * p, ey, p * 2, p), ec)
	draw_rect(Rect2(roundf(w * 0.54 / p) * p, ey, p * 2, p), ec)
