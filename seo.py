# SEO-данные для алгоритма YouTube (первые 24–48 ч): теги до 500 символов + поисковые первые строки описания.
# python3 series/kak-ustroeno/seo.py check            — проверить длины
# python3 series/kak-ustroeno/seo.py publish <stamp>  — заявки publish/seo-<id>-<stamp>.json для вышедших видео
import json, sys

def tlen(tags):  # как считает YouTube: теги с пробелом — в кавычках, плюс запятые
    return sum(len(t) + (2 if " " in t else 0) for t in tags) + len(tags) - 1

COMMON = {
 "en": ["How It Works", "Leo and Bolt", "3D animation", "science explained", "science for kids", "educational video", "how things work"],
 "ru": ["Лео и Болт", "Как это устроено", "3D анимация", "наука простыми словами", "наука для детей", "познавательное видео", "как это работает"],
 "kk": ["Лео мен Болт", "Бұл қалай жұмыс істейді", "3D анимация", "ғылым қазақша", "балаларға арналған", "танымдық видео", "қазақша"],
}
TOPIC = {
 "internet": {
  "en": ["how does the internet work", "how the internet works", "internet explained", "how internet works 3d", "undersea cables", "submarine cables", "data packets", "what is an ip address", "how dns works", "how wifi works", "fiber optic cable", "data center", "router explained", "computer networks"],
  "ru": ["как работает интернет", "как устроен интернет", "интернет простыми словами", "подводные кабели", "оптоволокно", "пакеты данных", "что такое ip адрес", "как работает dns", "как работает wifi", "дата центр", "роутер", "компьютерные сети"],
  "kk": ["интернет қалай жұмыс істейді", "интернет деген не", "интернет қазақша", "су асты кабельдері", "оптикалық талшық", "деректер пакеті", "ip адрес деген не", "dns", "wifi қалай жұмыс істейді", "дата орталық", "роутер", "компьютерлік желі"],
 },
 "electricity": {
  "en": ["how does electricity work", "how electricity works", "electricity explained", "how power plants work", "where does electricity come from", "power grid", "how a generator works", "electric current", "transformer explained", "volts and amps", "power station", "energy explained"],
  "ru": ["как работает электричество", "откуда берётся электричество", "электричество простыми словами", "как работает электростанция", "генератор", "электрический ток", "трансформатор", "ЛЭП", "энергосистема", "напряжение и ток", "энергия"],
  "kk": ["электр қалай жұмыс істейді", "электр қайдан келеді", "электр қазақша", "электр станциясы", "генератор", "электр тогы", "трансформатор", "электр желісі", "кернеу", "энергия", "физика қазақша"],
 },
 "body": {
  "en": ["how does the human body work", "human body 3d animation", "how the human body works", "journey through the human body", "inside the human body", "human anatomy", "how the heart works", "how the brain works", "how lungs work", "red blood cells", "immune system explained", "digestive system", "biology explained"],
  "ru": ["как устроен организм человека", "организм человека", "как работает организм", "тело человека изнутри", "анатомия человека", "как работает сердце", "как работает мозг", "как работают лёгкие", "эритроциты", "иммунитет", "пищеварение", "биология простыми словами"],
  "kk": ["адам ағзасы", "адам ағзасы қалай жұмыс істейді", "адам денесі", "анатомия қазақша", "жүрек қалай жұмыс істейді", "ми қалай жұмыс істейді", "өкпе", "эритроцит", "иммунитет", "ас қорыту", "биология қазақша"],
 },
}
# первые 2 строки описания — то, что видит поиск и превью: запрос + обещание
HEAD = {
 "internet": {"en": "How does the internet work? Follow one message in 3D — from your phone through Wi-Fi, fiber and undersea cables to a data center and back in a blink.",
              "ru": "Как работает интернет? Следим за одним сообщением в 3D — от телефона через Wi-Fi, оптоволокно и подводные кабели до дата-центра и обратно за мгновение.",
              "kk": "Интернет қалай жұмыс істейді? Бір хабарламаны 3D-де бақылаймыз — телефоннан Wi-Fi, оптикалық талшық және су асты кабельдері арқылы дата-орталыққа дейін."},
 "electricity": {"en": "How does electricity work? See in 3D how a power plant spins a generator and how electricity races through wires, transformers and the grid to your socket.",
                 "ru": "Как работает электричество? В 3D показываем, как электростанция крутит генератор и как ток бежит по проводам, трансформаторам и сети до твоей розетки.",
                 "kk": "Электр қалай жұмыс істейді? Электр станциясы генераторды қалай айналдыратынын және ток сымдар мен желі арқылы розеткаға қалай жететінін 3D-де көрсетеміз."},
}
VIDEOS = [  # (videoId, тема, язык)
 ("0_jow8js5zE", "internet", "en"), ("O2XEusyDbyE", "internet", "ru"), ("oJo7RG94rQQ", "internet", "kk"),
 ("slZjYUiJh7U", "electricity", "en"), ("SKnku_t_fD8", "electricity", "ru"), ("ScP0t33eleU", "electricity", "kk"),
]

def tags(topic, lang):
    out = []
    for t in TOPIC[topic][lang] + COMMON[lang]:
        if t not in out and tlen(out + [t]) <= 490: out.append(t)
    return out

if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "check"
    for topic in TOPIC:
        for lang in ("en", "ru", "kk"):
            t = tags(topic, lang); print(topic, lang, len(t), "тегов,", tlen(t), "симв.")
    if cmd == "publish":
        stamp = sys.argv[2]
        for vid, topic, lang in VIDEOS:
            p = {"videoId": vid, "tags": tags(topic, lang), **({"channel": "ru"} if lang != "en" else {})}
            assert "<" not in json.dumps(p) and ">" not in json.dumps(p)
            json.dump(p, open(f"publish/seo-{topic}-{lang}-{stamp}.json", "w"), ensure_ascii=False, indent=1)
            print("→", f"publish/seo-{topic}-{lang}-{stamp}.json")
