class_name Hud
extends Control
## 左上角日期/时间牌、地点牌，右上角 Token 牌。

@export var day_time_plate: Control
@export var day_label: Label
@export var time_label: Label
@export var location_plate: Control
@export var location_label: Label
@export var token_plate: Control
@export var token_label: Label
## 是否显示地点牌（如 "Bedroom"）。关掉后整个牌子和文字都不显示。
@export var show_location := false
@export var weekday_names := PackedStringArray(["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"])


func show_hud(visible_: bool, day: int, time_text: String, location: String, show_tokens: bool, tok: float) -> void:
	day_time_plate.visible = visible_
	location_plate.visible = visible_ and show_location
	day_label.text = "%s · Day %d" % [weekday_names[day], day]
	time_label.text = time_text
	location_label.text = location
	token_plate.visible = visible_ and show_tokens
	token_label.text = "Tokens %.1f%%" % (tok * 10.0)


func hide_all() -> void:
	day_time_plate.visible = false
	location_plate.visible = false
	token_plate.visible = false
