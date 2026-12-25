export default {
  "version": "v1.1-hq-r1",
  "purpose": "Единая спецификация и стартовые числа для проверки. Игровую логику реализует чат 01.",
  "heroes": {
    "V": "Владимир",
    "A": "Александр"
  },
  "worlds": {
    "G": {
      "title": "Наш гараж",
      "receiver": "лоток",
      "artOwner": "00",
      "items": {
        "1": {
          "id": "G.1",
          "name": "Пачка банкнот",
          "file": "G/item.webp"
        },
        "3": {
          "id": "G.3",
          "name": "Ключи от автомобиля",
          "file": "G/items/3.webp"
        },
        "5": {
          "id": "G.5",
          "name": "Бриллиант",
          "file": "G/items/5.webp"
        },
        "10": {
          "id": "G.10",
          "name": "Золотой суперкар",
          "file": "G/items/10.webp"
        },
        "25": {
          "id": "G.25",
          "name": "Плазменный двигатель",
          "file": "G/items/25.webp"
        }
      }
    },
    "M": {
      "title": "Блочная мастерская",
      "receiver": "ящик",
      "artOwner": "00",
      "items": {
        "1": {
          "id": "M.1",
          "name": "Золотой слиток",
          "file": "M/item.webp"
        },
        "3": {
          "id": "M.3",
          "name": "Изумруд",
          "file": "M/items/3.webp"
        },
        "5": {
          "id": "M.5",
          "name": "Алмаз",
          "file": "M/items/5.webp"
        },
        "10": {
          "id": "M.10",
          "name": "Магический кристалл",
          "file": "M/items/10.webp"
        },
        "25": {
          "id": "M.25",
          "name": "Сердце вулкана",
          "file": "M/items/25.webp"
        }
      }
    },
    "F": {
      "title": "Рыбацкое озеро",
      "receiver": "подсачек",
      "artOwner": "03",
      "items": {
        "1": {
          "id": "F.1",
          "name": "Карась",
          "file": "F/item.webp"
        },
        "3": {
          "id": "F.3",
          "name": "Щука",
          "file": "F/items/3.webp"
        },
        "5": {
          "id": "F.5",
          "name": "Сом",
          "file": "F/items/5.webp"
        },
        "10": {
          "id": "F.10",
          "name": "Золотой осётр",
          "file": "F/items/10.webp"
        },
        "25": {
          "id": "F.25",
          "name": "Радужный карп кои",
          "file": "F/items/25.webp"
        }
      }
    },
    "P": {
      "title": "Гоночный пит-стоп",
      "receiver": "тележка механика",
      "artOwner": "03",
      "items": {
        "1": {
          "id": "P.1",
          "name": "Гоночное колесо",
          "file": "P/item.webp"
        },
        "3": {
          "id": "P.3",
          "name": "Спортивный руль",
          "file": "P/items/3.webp"
        },
        "5": {
          "id": "P.5",
          "name": "Турбина",
          "file": "P/items/5.webp"
        },
        "10": {
          "id": "P.10",
          "name": "Кубок чемпиона",
          "file": "P/items/10.webp"
        },
        "25": {
          "id": "P.25",
          "name": "Шлем чемпиона",
          "file": "P/items/25.webp"
        }
      }
    },
    "S": {
      "title": "Космическая станция",
      "receiver": "энергетический захват",
      "artOwner": "04",
      "items": {
        "1": {
          "id": "S.1",
          "name": "Метеорит",
          "file": "S/item.webp"
        },
        "3": {
          "id": "S.3",
          "name": "Лунный кристалл",
          "file": "S/items/3.webp"
        },
        "5": {
          "id": "S.5",
          "name": "Энергетическое ядро",
          "file": "S/items/5.webp"
        },
        "10": {
          "id": "S.10",
          "name": "Сверхновая звезда",
          "file": "S/items/10.webp"
        },
        "25": {
          "id": "S.25",
          "name": "Спиральная галактика",
          "file": "S/items/25.webp"
        }
      }
    },
    "R": {
      "title": "Ретро-аркада",
      "receiver": "неоновая платформа",
      "artOwner": "04",
      "items": {
        "1": {
          "id": "R.1",
          "name": "Жетон",
          "file": "R/item.webp"
        },
        "3": {
          "id": "R.3",
          "name": "Картридж",
          "file": "R/items/3.webp"
        },
        "5": {
          "id": "R.5",
          "name": "Джойстик",
          "file": "R/items/5.webp"
        },
        "10": {
          "id": "R.10",
          "name": "Пиксельная корона",
          "file": "R/items/10.webp"
        },
        "25": {
          "id": "R.25",
          "name": "Крылатый игровой автомат",
          "file": "R/items/25.webp"
        }
      }
    }
  },
  "geometry": {
    "width": 390,
    "height": 480,
    "feet": [
      195,
      428
    ],
    "item": [
      44,
      26
    ],
    "rim": 72,
    "paths": {
      "LT": [
        [
          27,
          112
        ],
        [
          110,
          154
        ],
        [
          110,
          172
        ]
      ],
      "RT": [
        [
          363,
          112
        ],
        [
          280,
          154
        ],
        [
          280,
          172
        ]
      ],
      "LB": [
        [
          27,
          262
        ],
        [
          110,
          304
        ],
        [
          110,
          322
        ]
      ],
      "RB": [
        [
          363,
          262
        ],
        [
          280,
          304
        ],
        [
          280,
          322
        ]
      ]
    },
    "drop": 0.15
  },
  "modes": [
    "training",
    "classic",
    "hardcore",
    "duel"
  ],
  "soloLives": 3,
  "readyMs": 2000,
  "clockGapMs": 300,
  "firstSpawnMs": 400,
  "minVisibleMs": 1400,
  "minDifferentLaneMs": 550,
  "minSameLaneMs": 850,
  "maxConcurrent": 3,
  "training": {
    "maxConcurrent": 1,
    "travelMs": 2800,
    "intervalMs": 3400,
    "primer": [
      "LT",
      "RT",
      "RB",
      "LB"
    ],
    "rare": false,
    "lives": null
  },
  "pointsByTier": [
    1,
    3,
    5,
    10,
    25
  ],
  "tiers": [
    "Обычный",
    "Редкий",
    "Эпический",
    "Легендарный",
    "Сверхредкий"
  ],
  "soloRareBlocks": [
    [
      30,
      7,
      2,
      1,
      0
    ],
    [
      29,
      7,
      2,
      1,
      1
    ]
  ],
  "soloTotalFor80": 166,
  "tierDrops": [
    0,
    1,
    2,
    4,
    "reset"
  ],
  "levelStepCatches": 10,
  "levelCap": 8,
  "intervalMs": [
    1850,
    1690,
    1530,
    1370,
    1210,
    1050,
    890,
    730
  ],
  "travelMs": {
    "classic": [
      [
        3200,
        3077,
        2963,
        2857,
        2759
      ],
      [
        2970,
        2856,
        2750,
        2652,
        2560
      ],
      [
        2740,
        2635,
        2537,
        2446,
        2362
      ],
      [
        2510,
        2413,
        2324,
        2241,
        2164
      ],
      [
        2280,
        2192,
        2111,
        2036,
        1966
      ],
      [
        2050,
        1971,
        1898,
        1830,
        1767
      ],
      [
        1820,
        1750,
        1685,
        1625,
        1569
      ],
      [
        1600,
        1545,
        1493,
        1445,
        1400
      ]
    ],
    "hardcore": [
      [
        1600,
        1545,
        1493,
        1445,
        1400
      ],
      [
        1580,
        1531,
        1485,
        1441,
        1400
      ],
      [
        1560,
        1517,
        1476,
        1437,
        1400
      ],
      [
        1540,
        1502,
        1467,
        1433,
        1400
      ],
      [
        1520,
        1488,
        1458,
        1428,
        1400
      ],
      [
        1500,
        1474,
        1448,
        1424,
        1400
      ],
      [
        1480,
        1459,
        1439,
        1419,
        1400
      ],
      [
        1460,
        1445,
        1429,
        1415,
        1400
      ]
    ]
  },
  "duel": {
    "lengthPerHero": 50,
    "base": "classic",
    "rare": true,
    "lives": null,
    "plan": "Use the first 50 of a separately shuffled pair of blocks. Precompute assuming every catch succeeds. Replay the same plan twice."
  }
}
