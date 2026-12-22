import { NAMES, type Lang } from './names';

export type { Lang };
export type Params = Record<string, string | number>;

const uk: Record<string, string> = {
  // professions
  'prof.farmer': 'Фермер', 'prof.smith': 'Коваль', 'prof.baker': 'Пекар', 'prof.innkeeper': 'Шинкар', 'prof.lumberjack': 'Лісоруб',
  'prof.fisher': 'Рибалка', 'prof.merchant': 'Торговець', 'prof.guard': 'Вартовий', 'prof.priest': 'Священник', 'prof.child': 'Дитина',
  'prof.elder': 'Старійшина', 'prof.bard': 'Бард', 'prof.hunter': 'Мисливець', 'prof.herbalist': 'Маг-травниця',
  'prof.knight': 'Лицар', 'prof.wizard': 'Чарівник', 'prof.dwarf': 'Гном-копальник', 'prof.elf': 'Ельф-лучник',
  'work.farmer': 'Порає поле', 'work.smith': 'Кує залізо', 'work.baker': 'Пече хліб', 'work.innkeeper': 'Наливає ель', 'work.lumberjack': 'Рубає дрова',
  'work.fisher': 'Ловить рибу', 'work.merchant': 'Торгує на ринку', 'work.guard': 'Несе варту', 'work.priest': 'Молиться в каплиці', 'work.child': 'Гуляє й бавиться',
  'work.elder': 'Роздумує про справи села', 'work.bard': 'Грає на лютні', 'work.hunter': 'Полює', 'work.herbalist': 'Збирає трави',
  'work.knight': 'Тренується з мечем', 'work.wizard': 'Чаклує в магічному колі', 'work.dwarf': 'Копає руду', 'work.elf': 'Стріляє з лука по мішенях',
  'place.farmer': 'на полі', 'place.smith': 'у кузні', 'place.baker': 'у пекарні', 'place.innkeeper': 'у таверні', 'place.lumberjack': 'у лісі',
  'place.fisher': 'біля річки', 'place.merchant': 'на ринку', 'place.guard': 'на посту', 'place.priest': 'у каплиці', 'place.child': 'на площі',
  'place.elder': 'на площі', 'place.bard': 'біля вогнища', 'place.hunter': 'у лісі', 'place.herbalist': 'у саду',
  'place.knight': 'на тренувальному дворі', 'place.wizard': 'у магічному колі', 'place.dwarf': 'у копальні', 'place.elf': 'на стрільбищі',
  'pers.social': 'товариський', 'pers.hardworking': 'працьовитий', 'pers.lazy': 'лінивий',
  'prof.alchemist': 'Алхімік', 'prof.druid': 'Друїд', 'prof.halfling': 'Гобіт-ласун',
  'work.alchemist': 'Вариться зілля в казані', 'work.druid': 'Спілкується з духами лісу', 'work.halfling': 'Влаштовує пікнік',
  'place.alchemist': 'біля казана', 'place.druid': 'у фейському колі', 'place.halfling': 'на пікніку',
  'task.wish': 'Загадує бажання біля колодязя', 'task.stargaze': 'Дивиться на зорі', 'task.potionShop': 'Купує зілля в алхіміка',
  'log.potion': '{who} зварив чудодійне зілля.', 'log.potion_f': '{who} зварила чудодійне зілля.',
  'log.potionBoom': 'Бабах! У {who} вибухнув казан із зіллям!',
  'log.druid': '{who} шепоче з деревами — гай відповідає шелестом.',
  'log.picnic': '{who} розкладає на ковдрі пиріг. Другий сніданок!',
  // buildings
  'b.tavern': 'Таверна «П’яний гусак»', 'b.smithy': 'Кузня', 'b.bakery': 'Пекарня', 'b.chapel': 'Каплиця', 'b.market': 'Ринок',
  'b.barn': 'Комора', 'b.mill': 'Млин', 'b.lumber': 'Хатина лісоруба', 'b.house': 'Будинок родини {fam}',
  'k.house': 'Житловий будинок', 'k.tavern': 'Таверна', 'k.smithy': 'Кузня', 'k.bakery': 'Пекарня', 'k.chapel': 'Каплиця',
  'k.market': 'Ринок', 'k.barn': 'Комора', 'k.mill': 'Вітряк', 'k.lumber': 'Хатина лісоруба',
  // tasks
  'task.sleep': 'Спить', 'task.eatTavern': 'Обідає в таверні', 'task.eatHome': 'Їсть удома', 'task.deliver': 'Несе товар на ринок',
  'task.wage': 'Отримує платню', 'task.patrolNight': 'Нічний обхід', 'task.guard': 'Стоїть на посту',
  'task.chatWith': 'Іде погомоніти з {other}', 'task.fireside': 'Святкує біля вогнища', 'task.fireSit': 'Сидить біля вогнища',
  'task.tavernRest': 'Відпочиває в таверні', 'task.squareChat': 'Балакає на площі', 'task.browse': 'Дивиться товари торговця',
  'task.fairWalk': 'Гуляє ярмарком', 'task.dance': 'Танцює біля вогнища', 'task.bench': 'Відпочиває на лавці', 'task.river': 'Милується річкою',
  'task.stroll': 'Гуляє селом', 'task.prayChapel': 'Молиться в каплиці', 'task.warm': 'Гріється біля вогнища', 'task.tag': 'Грається в наздоганяла',
  'task.summon': 'Іде на ваш поклик', 'task.talking': 'Розмовляє з {other}', 'task.thinking': 'Задумався',
  'task.heading': 'Прямує: {task}', 'task.wolfFlee': 'Тікає до лісу', 'task.wolfProwl': 'Нишпорить біля паркану',
  'task.leave': 'Виїжджає із села', 'task.setup': 'Розкладає товари', 'task.flee': 'Тікає', 'task.prowl': 'Крадеться вздовж паркану',
  'task.fireWatch': 'Із жахом дивиться на пожежу', 'task.fire': 'Гасить пожежу', 'task.defend': 'Проганяє вовка',
  'task.hide': 'Ховається від вовка', 'task.shelter': 'Пережидає грозу', 'task.pet': 'Блукає собі',
  'task.dragonLook': 'Задивився на дракона', 'task.dragonVisit': 'Підійшов подивитися на дракона',
  // logs
  'log.dawn': 'Над селом сходить сонце. Починається новий день.', 'log.calm': 'Життя в селі тече своєю чергою.',
  'log.tool': '{who} викував новий інструмент.', 'log.bread': '{who} виймає з печі свіжий хліб.', 'log.sold': '{who} продає товар на ринку за {n} мон.',
  'log.scared': '{who} прогнав вовка від паркану!', 'log.scared_f': '{who} прогнала вовка від паркану!',
  'log.porridge': '{who} заїдає кашею: на ринку немає хліба.',
  'log.shiftEnd': '{who} закінчив зміну {place}.', 'log.shiftEnd_f': '{who} закінчила зміну {place}.',
  'log.magic': '{who} чаклує — над площею спалахують вогники.',
  'log.fair': 'На площі відкрився ярмарок!', 'log.festival': 'Розпочалося свято — танці біля вогнища!', 'log.trader': 'До села приїхав торговець із дивовижами.',
  'log.fire': 'Пожежа! Горить будинок родини {fam}!', 'log.wolf': 'Біля паркану помічено вовка! Варто, на пости!',
  'log.storm': 'Налетіла гроза! Усі ховаються по домівках.', 'log.rain': 'Почався дощ.', 'log.clear': 'Небо розчистилося.', 'log.fog': 'Над селом опустився туман.',
  'log.stormEnd': 'Гроза вщухла.', 'log.rainEnd': 'Дощ скінчився.', 'log.fogEnd': 'Туман розвіявся.',
  'log.lightning': 'Блискавка влучила в будинок родини {fam}! Пожежа!', 'log.fairEnd': 'Ярмарок скінчився, торговці збирають намети.',
  'log.festEnd': 'Свято добігло кінця, усі розходяться.', 'log.fireOut': 'Пожежу загашено! Будинок родини {fam} закіптявів, але вцілів.',
  'log.traderLeft': 'Торговець зібрав товари й поїхав.', 'log.wolfFled': 'Вовк утік до лісу.',
  'log.dragon': 'Над селом з’явився дракон! Усі задирають голови.', 'log.dragonLand': 'Дракон приземлився на пасовиську й вмостився відпочити.',
  'log.dragonLeft': 'Дракон здійнявся в небо й полетів за гори.',
  'log.ghost': 'Біля каплиці з’явився примарний привид…', 'log.exorcise': '{who} молитвою проганяє привида.',
  // ui
  'weather.clear': 'Ясно', 'weather.rain': 'Дощ', 'weather.storm': 'Гроза', 'weather.fog': 'Туман',
  'part.night': 'Ніч', 'part.morning': 'Ранок', 'part.day': 'День', 'part.evening': 'Вечір',
  'ui.day': 'День', 'ui.residents': 'Мешканців', 'ui.newVillage': '🎲 Нове село', 'ui.events': 'Події', 'ui.time': 'Час', 'ui.sound': 'Звук', 'ui.view': 'Вигляд',
  'ui.bubbles': '💬 Бульбашки', 'ui.on': '🔊 Увімк.', 'ui.off': '🔇 Вимк.', 'ui.log': 'Журнал', 'ui.collapse': 'Згорнути', 'ui.expand': 'Розгорнути',
  'ev.fair': '🎪 Ярмарок', 'ev.storm': '⛈️ Гроза', 'ev.rain': '🌧️ Дощ', 'ev.fog': '🌫️ Туман', 'ev.clear': '☀️ Ясно', 'ev.fire': '🔥 Пожежа',
  'ev.trader': '🛒 Торговець', 'ev.festival': '💃 Свято', 'ev.wolf': '🐺 Вовк', 'ev.dragon': '🐉 Дракон',
  'time.morning': '🌅 Ранок', 'time.day': '☀️ День', 'time.evening': '🌇 Вечір', 'time.night': '🌙 Ніч',
  'need.hunger': 'Голод', 'need.energy': 'Сон', 'need.social': 'Спілкування', 'need.mood': 'Настрій',
  'card.now': 'Зараз', 'card.coins': 'Монети', 'card.items': 'Речі', 'card.home': 'Дім', 'card.friends': 'Друзі', 'card.none': 'порожньо', 'card.noFriends': 'поки немає',
  'card.follow': 'стежити за персонажем', 'card.rmb': 'ПКМ по мапі — відправити мешканця туди',
  'act.summon': '👋 Покликати', 'act.feed': '🍞 Пригостити', 'act.cheer': '🥳 Розвеселити', 'act.gold': '🪙 +5 монет', 'act.rest': '😌 Відпочинок',
  'bcard.inside': 'Усередині зараз', 'bcard.residents': 'Мешканці (клік — обрати)',
  'banner.fire': '🔥 ПОЖЕЖА!', 'banner.wolf': '🐺 Вовк біля паркану', 'banner.dragon': '🐉 Дракон над селом', 'banner.fair': '🎪 Ярмарок', 'banner.festival': '💃 Свято', 'banner.trader': '🛒 Заїжджий торговець',
  'banner.show': 'показати', 'banner.summon': '👆 Клацніть по мапі, куди відправити мешканця (Esc — скасувати)',
  'hint': 'Тягніть мапу · WASD · колесо — масштаб · клік: мешканець / будівля / вогнище · ПКМ — відправити мешканця · Пробіл — пауза · M — звук',
  'sound.hint': '🔊 Клацніть по мапі, щоб увімкнути звук і музику',
  'marker.wolf': 'Вовк', 'marker.fire': 'Пожежа', 'marker.dragon': 'Дракон',
  'visitor.trader': 'Заїжджий торговець', 'visitor.wolf': 'Вовк',
  'title': 'Живе село',
};

const en: Record<string, string> = {
  'prof.farmer': 'Farmer', 'prof.smith': 'Blacksmith', 'prof.baker': 'Baker', 'prof.innkeeper': 'Innkeeper', 'prof.lumberjack': 'Lumberjack',
  'prof.fisher': 'Fisher', 'prof.merchant': 'Merchant', 'prof.guard': 'Guard', 'prof.priest': 'Priest', 'prof.child': 'Child',
  'prof.elder': 'Elder', 'prof.bard': 'Bard', 'prof.hunter': 'Hunter', 'prof.herbalist': 'Herbalist Mage',
  'prof.knight': 'Knight', 'prof.wizard': 'Wizard', 'prof.dwarf': 'Dwarf Miner', 'prof.elf': 'Elf Archer',
  'work.farmer': 'Tending the field', 'work.smith': 'Forging iron', 'work.baker': 'Baking bread', 'work.innkeeper': 'Pouring ale', 'work.lumberjack': 'Chopping wood',
  'work.fisher': 'Fishing', 'work.merchant': 'Trading at the market', 'work.guard': 'On guard duty', 'work.priest': 'Praying in the chapel', 'work.child': 'Playing around',
  'work.elder': 'Pondering village matters', 'work.bard': 'Playing the lute', 'work.hunter': 'Hunting', 'work.herbalist': 'Gathering herbs',
  'work.knight': 'Sword training', 'work.wizard': 'Casting in the magic circle', 'work.dwarf': 'Mining ore', 'work.elf': 'Shooting at targets',
  'place.farmer': 'in the field', 'place.smith': 'in the forge', 'place.baker': 'in the bakery', 'place.innkeeper': 'at the tavern', 'place.lumberjack': 'in the forest',
  'place.fisher': 'by the river', 'place.merchant': 'at the market', 'place.guard': 'on guard', 'place.priest': 'in the chapel', 'place.child': 'in the square',
  'place.elder': 'in the square', 'place.bard': 'by the fire', 'place.hunter': 'in the forest', 'place.herbalist': 'in the garden',
  'place.knight': 'in the training yard', 'place.wizard': 'at the magic circle', 'place.dwarf': 'in the mine', 'place.elf': 'at the archery range',
  'pers.social': 'sociable', 'pers.hardworking': 'hardworking', 'pers.lazy': 'lazy',
  'prof.alchemist': 'Alchemist', 'prof.druid': 'Druid', 'prof.halfling': 'Halfling Gourmand',
  'work.alchemist': 'Brewing potions in the cauldron', 'work.druid': 'Speaking with forest spirits', 'work.halfling': 'Having a picnic',
  'place.alchemist': 'at the cauldron', 'place.druid': 'in the fairy ring', 'place.halfling': 'at the picnic',
  'task.wish': 'Making a wish at the well', 'task.stargaze': 'Stargazing', 'task.potionShop': 'Buying a potion from the alchemist',
  'log.potion': '{who} brewed a miraculous potion.',
  'log.potionBoom': 'Boom! {who}’s potion cauldron exploded!',
  'log.druid': '{who} whispers to the trees — the grove rustles back.',
  'log.picnic': '{who} lays out a pie on the blanket. Second breakfast!',
  'b.tavern': 'The Drunken Goose Tavern', 'b.smithy': 'Smithy', 'b.bakery': 'Bakery', 'b.chapel': 'Chapel', 'b.market': 'Market',
  'b.barn': 'Barn', 'b.mill': 'Windmill', 'b.lumber': 'Lumberjack’s Cabin', 'b.house': 'The {fam} family house',
  'k.house': 'Residence', 'k.tavern': 'Tavern', 'k.smithy': 'Smithy', 'k.bakery': 'Bakery', 'k.chapel': 'Chapel',
  'k.market': 'Market', 'k.barn': 'Barn', 'k.mill': 'Windmill', 'k.lumber': 'Lumberjack’s cabin',
  'task.sleep': 'Sleeping', 'task.eatTavern': 'Having lunch at the tavern', 'task.eatHome': 'Eating at home', 'task.deliver': 'Carrying goods to the market',
  'task.wage': 'Collecting wages', 'task.patrolNight': 'Night patrol', 'task.guard': 'Standing guard',
  'task.chatWith': 'Going to chat with {other}', 'task.fireside': 'Celebrating by the fire', 'task.fireSit': 'Sitting by the fire',
  'task.tavernRest': 'Relaxing at the tavern', 'task.squareChat': 'Chatting in the square', 'task.browse': 'Browsing the trader’s wares',
  'task.fairWalk': 'Strolling around the fair', 'task.dance': 'Dancing by the fire', 'task.bench': 'Resting on a bench', 'task.river': 'Admiring the river',
  'task.stroll': 'Strolling around the village', 'task.prayChapel': 'Praying at the chapel', 'task.warm': 'Warming up by the fire', 'task.tag': 'Playing tag',
  'task.summon': 'Coming at your call', 'task.talking': 'Talking with {other}', 'task.thinking': 'Lost in thought',
  'task.heading': 'Heading out: {task}', 'task.wolfFlee': 'Fleeing to the forest', 'task.wolfProwl': 'Prowling by the fence',
  'task.leave': 'Leaving the village', 'task.setup': 'Setting out wares', 'task.flee': 'Running away', 'task.prowl': 'Sneaking along the fence',
  'task.fireWatch': 'Watching the fire in horror', 'task.fire': 'Fighting the fire', 'task.defend': 'Chasing off the wolf',
  'task.hide': 'Hiding from the wolf', 'task.shelter': 'Waiting out the storm', 'task.pet': 'Wandering about',
  'task.dragonLook': 'Gazing at the dragon', 'task.dragonVisit': 'Came to see the dragon up close',
  'log.dawn': 'The sun rises over the village. A new day begins.', 'log.calm': 'Village life goes on as usual.',
  'log.tool': '{who} forged a new tool.', 'log.bread': '{who} pulled fresh bread from the oven.', 'log.sold': '{who} sold goods at the market for {n} coins.',
  'log.scared': '{who} drove the wolf away from the fence!', 'log.porridge': '{who} makes do with porridge: no bread at the market.',
  'log.shiftEnd': '{who} finished the shift {place}.', 'log.magic': '{who} casts a spell — lights flicker over the square.',
  'log.fair': 'A fair has opened in the square!', 'log.festival': 'A festival begins — dancing by the fire!', 'log.trader': 'A trader with curious wares has arrived.',
  'log.fire': 'Fire! The {fam} family house is burning!', 'log.wolf': 'A wolf was spotted by the fence! Guards, to your posts!',
  'log.storm': 'A thunderstorm rolls in! Everyone takes shelter.', 'log.rain': 'It began to rain.', 'log.clear': 'The sky has cleared.', 'log.fog': 'Fog settles over the village.',
  'log.stormEnd': 'The storm has passed.', 'log.rainEnd': 'The rain has stopped.', 'log.fogEnd': 'The fog has lifted.',
  'log.lightning': 'Lightning struck the {fam} family house! Fire!', 'log.fairEnd': 'The fair is over, traders are packing up.',
  'log.festEnd': 'The festival is over, everyone heads home.', 'log.fireOut': 'The fire is out! The {fam} family house is sooty but standing.',
  'log.traderLeft': 'The trader packed up and left.', 'log.wolfFled': 'The wolf fled into the forest.',
  'log.dragon': 'A dragon appears over the village! Everyone looks up.', 'log.dragonLand': 'The dragon landed in the pasture and settled down to rest.',
  'log.dragonLeft': 'The dragon took to the sky and flew beyond the mountains.',
  'log.ghost': 'A ghostly apparition drifts out near the chapel…', 'log.exorcise': '{who} banishes the ghost with a prayer.',
  'weather.clear': 'Clear', 'weather.rain': 'Rain', 'weather.storm': 'Storm', 'weather.fog': 'Fog',
  'part.night': 'Night', 'part.morning': 'Morning', 'part.day': 'Day', 'part.evening': 'Evening',
  'ui.day': 'Day', 'ui.residents': 'Residents', 'ui.newVillage': '🎲 New village', 'ui.events': 'Events', 'ui.time': 'Time', 'ui.sound': 'Sound', 'ui.view': 'View',
  'ui.bubbles': '💬 Bubbles', 'ui.on': '🔊 On', 'ui.off': '🔇 Off', 'ui.log': 'Log', 'ui.collapse': 'Collapse', 'ui.expand': 'Expand',
  'ev.fair': '🎪 Fair', 'ev.storm': '⛈️ Storm', 'ev.rain': '🌧️ Rain', 'ev.fog': '🌫️ Fog', 'ev.clear': '☀️ Clear', 'ev.fire': '🔥 Fire',
  'ev.trader': '🛒 Trader', 'ev.festival': '💃 Festival', 'ev.wolf': '🐺 Wolf', 'ev.dragon': '🐉 Dragon',
  'time.morning': '🌅 Morning', 'time.day': '☀️ Day', 'time.evening': '🌇 Evening', 'time.night': '🌙 Night',
  'need.hunger': 'Hunger', 'need.energy': 'Energy', 'need.social': 'Social', 'need.mood': 'Mood',
  'card.now': 'Now', 'card.coins': 'Coins', 'card.items': 'Items', 'card.home': 'Home', 'card.friends': 'Friends', 'card.none': 'empty', 'card.noFriends': 'none yet',
  'card.follow': 'follow this character', 'card.rmb': 'Right-click the map to send them there',
  'act.summon': '👋 Call', 'act.feed': '🍞 Feed', 'act.cheer': '🥳 Cheer up', 'act.gold': '🪙 +5 coins', 'act.rest': '😌 Rest',
  'bcard.inside': 'Inside right now', 'bcard.residents': 'Residents (click to select)',
  'banner.fire': '🔥 FIRE!', 'banner.wolf': '🐺 Wolf at the fence', 'banner.dragon': '🐉 Dragon over the village', 'banner.fair': '🎪 Fair', 'banner.festival': '💃 Festival', 'banner.trader': '🛒 Visiting trader',
  'banner.show': 'show', 'banner.summon': '👆 Click the map to send the villager there (Esc — cancel)',
  'hint': 'Drag the map · WASD · wheel — zoom · click: villager / building / campfire · right-click — send villager · Space — pause · M — sound',
  'sound.hint': '🔊 Click the map to enable sound and music',
  'marker.wolf': 'Wolf', 'marker.fire': 'Fire', 'marker.dragon': 'Dragon',
  'visitor.trader': 'Visiting trader', 'visitor.wolf': 'Wolf',
  'title': 'Living Village',
};

const DICT: Record<Lang, Record<string, string>> = { uk, en };
// fix a typo-prone template above: gendered verb for the forging log
uk['log.tool'] = '{who} викував новий інструмент.';
uk['log.tool_f'] = '{who} викувала новий інструмент.';
uk['log.bread_f'] = '{who} виймає з печі свіжий хліб.';

/** Translate `key`, replacing {param} placeholders. Param `g` ('m'|'f') selects key_g variants. */
export function tr(lang: Lang, key: string, params?: Params): string {
  const d = DICT[lang];
  let s = (params?.g && d[`${key}_${params.g}`]) || d[key] || DICT.en[key] || key;
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
  return s;
}

export function firstName(lang: Lang, gender: 'm' | 'f', idx: number): string {
  const l = gender === 'm' ? NAMES[lang].male : NAMES[lang].female;
  return l[idx % l.length];
}
export function surname(lang: Lang, idx: number): string {
  const l = NAMES[lang].surnames;
  return l[idx % l.length];
}
