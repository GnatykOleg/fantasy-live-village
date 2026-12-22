export type Lang = 'uk' | 'en';

export const NAMES: Record<Lang, { male: string[]; female: string[]; surnames: string[] }> = {
  uk: {
    male: ['Богдан', 'Тарас', 'Остап', 'Ярослав', 'Святослав', 'Левко', 'Орест', 'Мирон', 'Назар', 'Данило', 'Захар', 'Роман', 'Гнат', 'Олекса', 'Степан', 'Тимофій', 'Юрко', 'Василь', 'Максим', 'Андрій', 'Дмитро', 'Ілля', 'Климент', 'Лук’ян', 'Марко', 'Назарій', 'Олесь', 'Панас', 'Устим', 'Феодосій', 'Хома', 'Яким', 'Мартин', 'Дорош', 'Іван', 'Петро', 'Микита', 'Опанас', 'Кирило', 'Влас', 'Герасим', 'Денис', 'Євген', 'Захарій', 'Корній', 'Любомир', 'Мстислав', 'Радим', 'Сава', 'Тихін'],
    female: ['Оксана', 'Мар’яна', 'Соломія', 'Квітка', 'Ярина', 'Леся', 'Дарина', 'Злата', 'Мирослава', 'Василина', 'Катерина', 'Олена', 'Софія', 'Маруся', 'Орися', 'Галина', 'Устина', 'Христина', 'Зоряна', 'Любава', 'Милана', 'Надія', 'Ольга', 'Пріся', 'Раїса', 'Святослава', 'Тетяна', 'Уляна', 'Юлія', 'Явдоха', 'Анастасія', 'Богдана', 'Варвара', 'Горпина', 'Докія', 'Євдокія', 'Жанна', 'Зінаїда', 'Іванна', 'Калина', 'Лада', 'Марта', 'Ніна', 'Оляна', 'Параска', 'Романа', 'Стефанія', 'Таїсія', 'Фрося', 'Ганна'],
    surnames: ['Коваленко', 'Шевченко', 'Мельник', 'Бондаренко', 'Ткаченко', 'Кравчук', 'Олійник', 'Мороз', 'Петренко', 'Лисенко', 'Гончар', 'Савчук', 'Волошин', 'Руденко', 'Захарченко', 'Яременко', 'Головко', 'Сидоренко'],
  },
  en: {
    male: ['Bran', 'Tobias', 'Edmund', 'Garrick', 'Rowan', 'Hugh', 'Alden', 'Osric', 'Wulf', 'Thomas', 'Cedric', 'Godwin', 'Leofric', 'Martin', 'Piers', 'Roland', 'Silas', 'Tristan', 'Ulric', 'Walter', 'Alaric', 'Benedict', 'Colin', 'Dunstan', 'Edwin', 'Fergus', 'Gareth', 'Harold', 'Ivor', 'Jasper', 'Kendrick', 'Lionel', 'Merrick', 'Nolan', 'Oswin', 'Percival', 'Quentin', 'Ralph', 'Stephen', 'Tybalt', 'Uther', 'Vance', 'Warin', 'Aldric', 'Bertram', 'Conrad', 'Darrow', 'Everard', 'Florian', 'Gilbert'],
    female: ['Mirabel', 'Elara', 'Hilda', 'Wren', 'Rosalind', 'Maud', 'Isolde', 'Brenna', 'Freya', 'Linnea', 'Agatha', 'Beatrice', 'Cecily', 'Dorothea', 'Edith', 'Fiona', 'Gwen', 'Helena', 'Ida', 'Joan', 'Kira', 'Lilith', 'Margery', 'Nora', 'Odette', 'Petra', 'Rhea', 'Sybil', 'Thea', 'Una', 'Vera', 'Willow', 'Ysolde', 'Zora', 'Alys', 'Bryony', 'Clara', 'Elsie', 'Faye', 'Greta', 'Heather', 'Ingrid', 'Juliet', 'Kestrel', 'Lorna', 'Morwen', 'Nell', 'Orla', 'Primrose', 'Rowena'],
    surnames: ['Miller', 'Baker', 'Fletcher', 'Cooper', 'Thatcher', 'Fisher', 'Hunter', 'Carter', 'Archer', 'Mason', 'Sawyer', 'Weaver', 'Turner', 'Tanner', 'Wright', 'Brewer', 'Porter', 'Fowler'],
  },
};
