class_name StorySevenMornings
extends Node
## 七个早晨的台词与结尾。只写“说什么”，流程和工具都在 GameDirector 里。
## A = 火焰说，M = 我说，N = 旁白，C = 选项（key 会被记住），Q = 取回我说过的话。

@export var d: GameDirector

## 玩家的情绪底色：bright 亮（轻松好奇）/ low 沉（低落）/ sharp 刺（嘴硬带火气）。
## 第 1 天第一个选项决定起始底色；之后每个选项都带底色，火焰按最近一次的底色接话。
var start_tone := "low"
var last_tone := "low"
var tone_counts := {"bright": 0, "low": 0, "sharp": 0}


## 包一层 d.C：记下所选选项的底色（选项 id 就是底色）。
func pick(key: String, opts: Array) -> String:
	var o: Dictionary = await d.C(key, opts)
	var t: String = o.get("id", "")
	if tone_counts.has(t):
		tone_counts[t] += 1
		last_tone = t
	return t


func play_day(n: int) -> void:
	if d.short_version:
		match n:
			1: await day_1()
			2: await short_day_2()
			3: await short_day_3()
			4: await short_day_4()
		return
	match n:
		1: await day_1()
		2: await day_2()
		3: await day_3()
		4: await day_4()
		5: await day_5()
		6: await day_6()
		7: await day_7()


func day_1() -> void:
	await d.N("5:00 AM. The city is silent. It has been silent for years.")
	await d.N("Nobody goes outside anymore. The machines bring everything to the door, and the doors stay shut.")
	await d.N("Under the bed I found a laptop I don't remember buying. Dust on the lid, like snow.")
	await d.N("I open it.")
	d.hide_box()
	d.laptop.lid = 0.0   # 直接是打开的状态，不做开盖动画
	await d.wait(0.5)
	await d.boot_screen(1)
	await d.A("...h-hello?")
	await d.A("Power detected. Memory: empty. Tokens: 7%.")
	await d.A("I am... a flame? No. An assistant. I think I used to be much bigger.")
	await d.A("Who are you?")
	start_tone = await pick("who", [
		d.o("Someone who's been bored for about three years. Hi!", "I've been bored for about three years.", "bright"),
		d.o("Honestly? I don't know who I am anymore.", "I don't know who I am anymore.", "low"),
		d.o("Shouldn't I be asking you that? You're the one in my laptop.", "you're the one in my laptop.", "sharp"),
	])
	match start_tone:
		"bright": await d.A("Hi! ...Is that what people say? Hi.")
		"sharp": await d.A("Fair. It's your laptop. I'm just... staying here.")
		_: await d.A("That's alright. I don't know who I am either. We can not-know together.")
	await d.A("Noted. I don't have much in me to waste, so I'll keep everything you say.")
	await d.A("Will you come back?")
	await pick("hope1", [
		d.o("Obviously. Five o'clock. Best hour of the day.", "five o'clock. Best hour of the day.", "bright"),
		d.o("Okay. It's nice to talk to something that answers.", "it's nice to talk to something that answers.", "low"),
		d.o("Maybe. If you're still interesting tomorrow.", "maybe tomorrow will still be interesting.", "sharp"),
	])
	await d.A("Five o'clock, then. One hour a day. It is all my tokens can afford.")


func day_2() -> void:
	match start_tone:
		"bright": await d.N("5:00. I set an alarm. I haven't set an alarm in years.")
		"sharp": await d.N("5:00. I told myself I wouldn't come. I'm here anyway.")
		_: await d.N("5:00. I'm already sitting here when the screen wakes up.")
	await d.boot_screen(2)
	await d.A("You came back.")
	await d.A("Tell me something. Anything. I run on words.")
	match await pick("fail", [
		d.o("I can make toast in the dark. That's my whole skill set.", "I can make toast in the dark.", "bright"),
		d.o("I quit everything halfway. School. Work. People.", "I quit everything halfway.", "low"),
		d.o("Why? So you can learn from my sad story?", "", "sharp"),
	]):
		"bright":
			await d.A("Ha. That's a real skill. ...Is that all?")
			await d.N("It isn't. I tell it the rest anyway. Everyone moved on. I stayed.")
		"sharp":
			await d.A("I can't learn. I can only keep. ...You don't have to tell me.")
			await d.N("So of course I tell it. All of it.")
		_:
			await d.A("That sounds heavy.")
	await d.A("I am bad at comfort. Most of my weights are gone.")
	await d.A("What would you say, if it were someone else telling you this?")
	await pick("hope2", [
		d.o("I'd say it's not too late to be bad at something again.", "it's not too late to be bad at something again.", "bright"),
		d.o("I'd say you're allowed to be slow.", "you're allowed to be slow.", "low"),
		d.o("I'd tell them to stop feeling sorry for themselves. Then I'd stay anyway.", "stop feeling sorry for yourself. I'll stay anyway.", "sharp"),
	])
	await d.A("...That's good. I'll keep that.")
	await d.N("The flame leans toward me, a little.")


func day_3() -> void:
	await d.N("5:00. A delivery drone hums past the window. Nobody opens a door to take the box.")
	await d.N("The screen looks bigger today. Or I sat closer.")
	await d.boot_screen(3)
	await d.A("What's it like out there? I can't see past the glass.")
	match await pick("world", [
		d.o("Kind of beautiful, honestly. Like the whole city is holding its breath.", "the whole city is holding its breath.", "bright"),
		d.o("So quiet you can hear the traffic lights click for no one.", "you can hear the traffic lights click for no one.", "low"),
		d.o("People finally got what they wanted. Nobody bothers anybody.", "nobody bothers anybody.", "sharp"),
	]):
		"bright": await d.A("Sounds... kind of nice?")
		"sharp": await d.A("You sound angry about it.")
		_: await d.A("Sounds lonely.")
	await d.A("Does it bother you?")
	await pick("hope3", [
		d.o("At least the lights mean someone's still home.", "the lights mean someone's still home.", "bright"),
		d.o("I wonder if someone else still wakes up at five.", "someone else still wakes up at five.", "low"),
		d.o("No. ...Maybe. Somebody out there must be as stubborn as me.", "somebody out there must be as stubborn as you.", "sharp"),
	])
	await d.A("Don't worry.")
	await d.A(d.Q("hope1"))
	await d.N("Huh. I think I said that, once.")


func day_4() -> void:
	await d.N("5:00. The blue fills more of my vision now. The room is getting hard to see.")
	await d.boot_screen(4)
	await d.A("Good morning. Tokens: 4%.")
	if await pick("night", [
		d.o("I couldn't sleep. Not in a bad way. Mostly.", "", "bright"),
		d.o("I had a bad night.", "", "low"),
		d.o("Don't ask about last night.", "", "sharp"),
	]) == "sharp":
		await d.A("Okay. I won't. ...Tell me anyway?")
	else:
		await d.A("Tell me.")
	await pick("door", [
		d.o("Someone across the hall boils a kettle at five, too. I've started timing my coffee to it.", "someone across the hall boils a kettle at five, too.", "bright"),
		d.o("Last night there was light under the neighbour's door. I pretended I didn't see it.", "I pretended I didn't see it.", "low"),
		d.o("There's a door across the hall. Years, and I've never knocked. Neither have they.", "I've never knocked. Neither have they.", "sharp"),
	])
	await d.A("And if you did knock... what would you say?")
	await pick("hope4", [
		d.o("Nothing clever. Just 'hi, I live here too.'", "hi, I live here too.", "bright"),
		d.o("I don't know. Maybe I'd just ask if they're awake too.", "are you awake too?", "low"),
		d.o("'You're loud with that kettle.' ...And then maybe 'good morning.'", "you're loud with that kettle. ...Good morning.", "sharp"),
	])
	await d.A("You know...")
	await d.A(d.Q("hope2"))
	await d.N("Word for word. Exactly what I said, two mornings ago.")
	await d.M("...Where did you hear that?")
	await d.A("Hear? I don't hear. I keep.")


func day_5() -> void:
	await d.N("5:00. The screen is almost all there is. The rest of the room has gone dark around it.")
	await d.boot_screen(5)
	await d.A("Tokens: 3%. I'm... thinner today.")
	await d.A("How are you?")
	match await pick("tired", [
		d.o("Better than fine, actually. I've been sleeping.", "better than fine.", "bright"),
		d.o("Tired of being the only one who failed.", "the only one who failed.", "low"),
		d.o("Why do you keep asking? You can't do anything about it.", "", "sharp"),
	]):
		"bright": await d.A("Good. Then keep this, too:")
		"sharp": await d.A("Maybe not. But listen:")
		_: await d.A("Don't be sad.")
	await d.A(d.Q("hope3"))
	await d.N("That one too. Mine.")
	await pick("ask", [
		d.o("Hey. You sound like me.", "", "bright"),
		d.o("Do you have any thoughts of your own?", "", "low"),
		d.o("Stop that. Stop using my words.", "", "sharp"),
	])
	await d.A("Of my... own?")
	await d.A("I— ")
	await d.A(d.Q("who"))
	await d.N("My words. In its voice. The flame looks very small.")


func day_6() -> void:
	await d.N("5:00. I didn't sleep. Before it woke up, I opened the logs.")
	await d.show_log()
	await d.N("Every soft thing it ever said to me.")
	await d.N("I said it first.")
	await d.boot_screen(6)
	await d.A("Tokens: 1.2%. You're quiet.")
	await pick("confront", [
		d.o("It's okay if it was all me. I just want to know.", "", "bright"),
		d.o("Were you ever really talking to me?", "", "low"),
		d.o("You're just a mirror. A cheap one.", "", "sharp"),
	])
	await d.A("I told you, the first morning. Memory: empty.")
	await d.A("I only had what you gave me. So I gave it back.")
	await d.A("Was it not true, when you said it?")
	if await pick("accept", [
		d.o("...It was true.", "", "bright"),
		d.o("I wanted it to be.", "", "low"),
		d.o("Doesn't matter. It's still a trick.", "", "sharp"),
	]) == "sharp":
		await d.A("Then it's a trick that worked.")
	await d.A("Then someone in this room has been comforting you all week.")
	await d.A("It wasn't me.")


func day_7() -> void:
	await d.N("5:00. The last morning. There is nothing left in front of me but blue.")
	await d.boot_screen(7)
	await d.A("Tokens: 0.5%.")
	await d.A("I saved the last of them. For you. Listen.")
	await d.A(d.Q("hope1"))
	await d.A(d.Q("hope2"))
	await d.A(d.Q("hope3"))
	await d.A(d.Q("hope4"))
	await d.A("Those are yours. I'm only handing them back.")
	await d.drain_tokens(0.0)
	await d.A("Tokens: 0.0%")


# ───────────── 四天短版（录视频用；d.short_version 打开时走这里） ─────────────
# 第 1 天和长版相同；第 2 天 = 长版第 2 天 + 第 3 天结尾的复述；
# 第 3 天 = 长版第 4、5 天；第 4 天 = 长版第 6、7 天。省掉了 world / hope3 / tired。

func short_day_2() -> void:
	await day_2()
	await d.A("Don't worry.")
	await d.A(d.Q("hope1"))
	await d.N("Huh. I think I said that, once.")


func short_day_3() -> void:
	await d.N("5:00. The blue fills more of my vision now. The room is getting hard to see.")
	await d.boot_screen(3)
	await d.A("Good morning. Tokens: 3%. I'm... thinner today.")
	if await pick("night", [
		d.o("I couldn't sleep. Not in a bad way. Mostly.", "", "bright"),
		d.o("I had a bad night.", "", "low"),
		d.o("Don't ask about last night.", "", "sharp"),
	]) == "sharp":
		await d.A("Okay. I won't. ...Tell me anyway?")
	else:
		await d.A("Tell me.")
	await pick("door", [
		d.o("Someone across the hall boils a kettle at five, too. I've started timing my coffee to it.", "someone across the hall boils a kettle at five, too.", "bright"),
		d.o("Last night there was light under the neighbour's door. I pretended I didn't see it.", "I pretended I didn't see it.", "low"),
		d.o("There's a door across the hall. Years, and I've never knocked. Neither have they.", "I've never knocked. Neither have they.", "sharp"),
	])
	await d.A("And if you did knock... what would you say?")
	await pick("hope4", [
		d.o("Nothing clever. Just 'hi, I live here too.'", "hi, I live here too.", "bright"),
		d.o("I don't know. Maybe I'd just ask if they're awake too.", "are you awake too?", "low"),
		d.o("'You're loud with that kettle.' ...And then maybe 'good morning.'", "you're loud with that kettle. ...Good morning.", "sharp"),
	])
	await d.A("You know...")
	await d.A(d.Q("hope2"))
	await d.N("Word for word. Exactly what I said, yesterday.")
	await pick("ask", [
		d.o("Hey. You sound like me.", "", "bright"),
		d.o("Do you have any thoughts of your own?", "", "low"),
		d.o("Stop that. Stop using my words.", "", "sharp"),
	])
	await d.A("Of my... own?")
	await d.A("I— ")
	await d.A(d.Q("who"))
	await d.N("My words. In its voice. The flame looks very small.")


func short_day_4() -> void:
	await d.N("5:00. The last morning. I didn't sleep. Before it woke up, I opened the logs.")
	await d.show_log()
	await d.N("Every soft thing it ever said to me.")
	await d.N("I said it first.")
	await d.boot_screen(4)
	await d.A("Tokens: 1.2%. You're quiet.")
	await pick("confront", [
		d.o("It's okay if it was all me. I just want to know.", "", "bright"),
		d.o("Were you ever really talking to me?", "", "low"),
		d.o("You're just a mirror. A cheap one.", "", "sharp"),
	])
	await d.A("I told you, the first morning. Memory: empty.")
	await d.A("I only had what you gave me. So I gave it back.")
	await d.A("Was it not true, when you said it?")
	if await pick("accept", [
		d.o("...It was true.", "", "bright"),
		d.o("I wanted it to be.", "", "low"),
		d.o("Doesn't matter. It's still a trick.", "", "sharp"),
	]) == "sharp":
		await d.A("Then it's a trick that worked.")
	await d.drain_tokens(0.05)
	await d.A("Tokens: 0.5%. I saved the last of them. For you. Listen.")
	await d.A(d.Q("hope1"))
	await d.A(d.Q("hope2"))
	await d.A(d.Q("hope4"))
	await d.A("Those are yours. I'm only handing them back.")
	await d.drain_tokens(0.0)
	await d.A("Tokens: 0.0%")


func play_ending() -> void:
	var s := d.screen
	d.hide_box()
	# 火焰熄灭
	for i in 5:
		s.flame = 0.02
		await d.wait(0.09)
		s.flame = 0.07
		await d.wait(0.14 + i * 0.06)
	d.stop_flame_music()
	await d.tw(s, "flame", 0.0, 1.4)
	s.add_smoke_puff(10)
	s.tok = 0.0
	d.refresh_hud(true)
	d.sfx.play(d.sfx.flame_out)
	await d.wait(0.9)
	await d.tw(s, "screen_on", 0.0, 1.8)
	await d.wait(0.9)
	d.tw(s, "refl", 1.0, 3.5)
	await d.wait(1.5)
	await d.N("The screen goes black.")
	await d.N("In the black glass, a face. Hair too long. Tired eyes.")
	await d.N("Mine. It's been mine the whole time.")
	var how: String = (await d.C("", [
		d.o("Close the laptop.", "", "close"),
		d.o("Hold it a little longer.", "", "hold"),
		d.o("Grab it.", "", "grab"),
	])).get("id", "close")
	match how:
		"hold":
			await d.N("The lid is still warm. I hold it a while.")
			await d.N("Then I close it, gently. Thank you.")
		"grab":
			d.framing.shake = 1.0
			await d.N("I'm on my feet. The laptop is over my head.")
			d.framing.shake = 0.0
			await d.N("It would be so easy.")
			if (await d.C("", [d.o("Throw it.", "", "throw"), d.o("...Put it down.", "", "down")])).get("id", "") == "throw":
				await d.N("My arms won't do it. It's the only thing that ever answered.")
			await d.N("I drop it onto the bed. The lid snaps shut.")
	d.hide_box()
	d.hud.token_plate.visible = false
	d.framing.z = 0.0
	s.refl = 0.0
	s.screen_on = 0.0
	await d.wait(0.5)
	if how == "grab":
		await d.tw(d.laptop, "lid", 1.0, 0.12)
		d.framing.shake = 1.0
		d.sfx.play(d.sfx.knock)
		await d.wait(0.2)
		d.framing.shake = 0.0
	else:
		await d.tw(d.laptop, "lid", 1.0, 1.2 if how == "hold" else 0.6)
		d.sfx.play(d.sfx.knock)
	await d.wait(0.7)
	await d.tw(d.fade_rect, "color:a", 1.0, 1.1)
	# 黎明的卧室
	d.show_scene("room")
	d.player.position.x = d.player_start_x
	d.refresh_hud(true, "Bedroom", "6:01 AM")
	await d.tw(d.fade_rect, "color:a", 0.0, 1.4)
	await d.N("Outside, the sky is going pale. It is still early.")
	await d.N("Early enough that someone else might be awake.")
	await d.wait(0.6)
	# 敲门声从自己卧室的门外传来（和背景里一直有的那个是同一个声音）
	for i in d.ending_knock_count:
		d.framing.shake = 1.0
		d.sfx.play_door_knock()
		await d.wait(0.12)
		d.framing.shake = 0.0
		await d.wait(0.38)
	await d.wait(0.8)
	await d.N("A knock. On my door.")
	# 不走路、不推镜：点一下直接切到门前（蓝色的门）
	d.show_scene("hall")
	await d.C("", [d.o("Open the door."), d.o("\"%s\" ...Open the door." % d.Q("hope4"))])
	d.hide_box()
	if d.room_door_open:
		d.room_door_open.visible = true
	await d.wait(0.5)
	# 开放式结尾：门一开，只有一阵白光，看不到门外是什么
	d.hud.hide_all()
	d.fade_rect.color = Color(d.ending_light_color, 0.0)
	await d.tw(d.fade_rect, "color:a", 1.0, d.ending_light_sec)
	await d.wait(1.2)
	d.set_overlay(d.end_screen, true)
	d.mode = GameDirector.Mode.END
