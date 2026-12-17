class_name ChoiceOption
extends MarginContainer
## 一个对话选项（预制体 scenes/choice_option.tscn）。

signal picked(index: int)
signal hovered(index: int)

@export var label: Label
@export var arrow: Node2D
@export var normal_color := Color("#5b6a5f")
@export var selected_color := Color("#0a0b0c")

var index := 0


func _ready() -> void:
	mouse_entered.connect(func(): hovered.emit(index))


func setup(i: int, text: String) -> void:
	index = i
	label.text = text


func set_selected(on: bool) -> void:
	arrow.visible = on
	label.add_theme_color_override("font_color", selected_color if on else normal_color)


func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		accept_event()
		picked.emit(index)
