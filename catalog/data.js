// Made by catalog/build.js from the game. Don't edit it: change the game or catalog/notes.js, then run: node catalog/build.js
window.CATALOG = {
 "groups": [
  "Cities",
  "Mining",
  "Power",
  "Transport",
  "Weapons",
  "Vehicles",
  "Scenery",
  "Deposits",
  "Effects",
  "Icons"
 ],
 "entries": [
  {
   "id": "settlement",
   "name": "Settlement",
   "group": "Cities",
   "about": "A new village: 20 settlers move in and it houses 120. It stores goods, and while it has people, enemies cannot take the land within 5 tiles of it without fighting them. Defenders stop 50% more attackers at full health. Shelling reduces this advantage. After 25 seconds without combat, let repairs happen gradually for free or spend materials to restore the city immediately. Click a city to upgrade it: there are 16 levels on Earth, from Village and Township up to Teralopolis and Ecumenopolis. Each level holds about two thirds more people than the one before, for less a home, so one great city beats many small ones. Every upgrade needs its power first: one wood burner carries a Village up to a Borough, a Metropolis takes 93 MW, a Megalopolis 1,300 and an Ecumenopolis of 250,000 people 7,500. Bigger cities also use power better: 8 people a MW in a Township, 25 in an Ecumenopolis, so when power is short, one bigger city is the best use of it. A city that loses its power keeps its level, but its people leave over a few minutes, down to about a quarter in the biggest. Cities need 10 tiles between them. On the Moon a Moon Metropolis can become a Moonopolis (an Ariopolis on Aries, Vulcanopolis on Vulcan): 40,000 people under glass domes, once your empire has reached 20,000 people and the colony has a fusion plant. Its life support takes a whole fusion plant's power, 24,000 MW.",
   "facts": [
    [
     "Unlocks at",
     "the start"
    ],
    [
     "Cost",
     {
      "wood": 100,
      "stone": 100
     }
    ],
    [
     "Cost on the Moon",
     {
      "stone": 100,
      "iron": 100
     }
    ]
   ],
   "define": "ITEMS.settlement",
   "looks": [
    {
     "label": "Build menu",
     "name": "settlement",
     "file": "prototype/sprites/settlement.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Village",
     "name": "settle1",
     "file": "prototype/sprites/settle1.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Township",
     "name": "township",
     "file": "prototype/sprites/township.png",
     "size": 32,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Town",
     "name": "settle2",
     "file": "prototype/sprites/settle2.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Borough",
     "name": "borough",
     "file": "prototype/sprites/borough.png",
     "size": 32,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "City",
     "name": "city",
     "file": "prototype/sprites/city.png",
     "size": 38,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Grand City",
     "name": "grandCity",
     "file": "prototype/sprites/grandCity.png",
     "size": 40,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Metropolis",
     "name": "cityMetro",
     "file": "prototype/sprites/cityMetro.png",
     "size": 48,
     "madeBy": "tools/city_sprites.py"
    },
    {
     "label": "Supercity",
     "name": "supercity",
     "file": "prototype/sprites/supercity.png",
     "size": 50,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Megacity",
     "name": "cityMega",
     "file": "prototype/sprites/cityMega.png",
     "size": 56,
     "madeBy": "tools/city_sprites.py"
    },
    {
     "label": "Hypercity",
     "name": "hypercity",
     "file": "prototype/sprites/hypercity.png",
     "size": 62,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Ultracity",
     "name": "ultracity",
     "file": "prototype/sprites/ultracity.png",
     "size": 68,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Megalopolis",
     "name": "cityMegalo",
     "file": "prototype/sprites/cityMegalo.png",
     "size": 76,
     "madeBy": "tools/city_sprites.py"
    },
    {
     "label": "Titanopolis",
     "name": "titanopolis",
     "file": "prototype/sprites/titanopolis.png",
     "size": 80,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Gigalopolis",
     "name": "gigalopolis",
     "file": "prototype/sprites/gigalopolis.png",
     "size": 88,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Teralopolis",
     "name": "teralopolis",
     "file": "prototype/sprites/teralopolis.png",
     "size": 97,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Ecumenopolis",
     "name": "ecumenopolis",
     "file": "prototype/sprites/ecumenopolis.png",
     "size": 106,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Moon: build menu",
     "name": "moonSettlement",
     "file": "prototype/sprites/moonSettlement.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Moon Village",
     "name": "moonSettle1",
     "file": "prototype/sprites/moonSettle1.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Moon Town",
     "name": "moonSettle2",
     "file": "prototype/sprites/moonSettle2.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Moon City",
     "name": "moonSettle3",
     "file": "prototype/sprites/moonSettle3.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Moon Metropolis and up",
     "name": "moonSettle4",
     "file": "prototype/sprites/moonSettle4.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Moonopolis",
     "name": "moonSettle5",
     "file": "prototype/sprites/moonSettle5.png",
     "size": 64,
     "madeBy": null
    },
    {
     "label": "Aries: build menu",
     "name": "ariesSettlement",
     "file": "prototype/sprites/ariesSettlement.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Aries Village",
     "name": "ariesSettle1",
     "file": "prototype/sprites/ariesSettle1.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Aries Town",
     "name": "ariesSettle2",
     "file": "prototype/sprites/ariesSettle2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Aries City",
     "name": "ariesSettle3",
     "file": "prototype/sprites/ariesSettle3.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Aries Metropolis and up",
     "name": "moonSettle4",
     "file": "prototype/sprites/moonSettle4.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Ariopolis",
     "name": "ariesSettle5",
     "file": "prototype/sprites/ariesSettle5.png",
     "size": 64,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan: build menu",
     "name": "vulcanSettlement",
     "file": "prototype/sprites/vulcanSettlement.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan Village",
     "name": "vulcanSettle1",
     "file": "prototype/sprites/vulcanSettle1.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan Town",
     "name": "vulcanSettle2",
     "file": "prototype/sprites/vulcanSettle2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan City",
     "name": "vulcanSettle3",
     "file": "prototype/sprites/vulcanSettle3.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan Metropolis and up",
     "name": "moonSettle4",
     "file": "prototype/sprites/moonSettle4.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Vulcanopolis",
     "name": "vulcanSettle5",
     "file": "prototype/sprites/vulcanSettle5.png",
     "size": 64,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena: build menu",
     "name": "athenaSettlement",
     "file": "prototype/sprites/athenaSettlement.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena Village",
     "name": "athenaSettle1",
     "file": "prototype/sprites/athenaSettle1.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena Town",
     "name": "athenaSettle2",
     "file": "prototype/sprites/athenaSettle2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena City",
     "name": "athenaSettle3",
     "file": "prototype/sprites/athenaSettle3.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena Metropolis and up",
     "name": "moonSettle4",
     "file": "prototype/sprites/moonSettle4.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Hermes: build menu",
     "name": "hermesSettlement",
     "file": "prototype/sprites/hermesSettlement.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes Village",
     "name": "hermesSettle1",
     "file": "prototype/sprites/hermesSettle1.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes Town",
     "name": "hermesSettle2",
     "file": "prototype/sprites/hermesSettle2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes City",
     "name": "hermesSettle3",
     "file": "prototype/sprites/hermesSettle3.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes Metropolis and up",
     "name": "moonSettle4",
     "file": "prototype/sprites/moonSettle4.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Hephaestus: build menu",
     "name": "hephaestusSettlement",
     "file": "prototype/sprites/hephaestusSettlement.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus Village",
     "name": "hephaestusSettle1",
     "file": "prototype/sprites/hephaestusSettle1.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus Town",
     "name": "hephaestusSettle2",
     "file": "prototype/sprites/hephaestusSettle2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus City",
     "name": "hephaestusSettle3",
     "file": "prototype/sprites/hephaestusSettle3.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus Metropolis and up",
     "name": "moonSettle4",
     "file": "prototype/sprites/moonSettle4.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Triton: build menu",
     "name": "tritonSettlement",
     "file": "prototype/sprites/tritonSettlement.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton Village",
     "name": "tritonSettle1",
     "file": "prototype/sprites/tritonSettle1.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton Town",
     "name": "tritonSettle2",
     "file": "prototype/sprites/tritonSettle2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton City",
     "name": "tritonSettle3",
     "file": "prototype/sprites/tritonSettle3.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton Metropolis and up",
     "name": "moonSettle4",
     "file": "prototype/sprites/moonSettle4.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Amphitrite: build menu",
     "name": "amphitriteSettlement",
     "file": "prototype/sprites/amphitriteSettlement.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite Village",
     "name": "amphitriteSettle1",
     "file": "prototype/sprites/amphitriteSettle1.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite Town",
     "name": "amphitriteSettle2",
     "file": "prototype/sprites/amphitriteSettle2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite City",
     "name": "amphitriteSettle3",
     "file": "prototype/sprites/amphitriteSettle3.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite Metropolis and up",
     "name": "moonSettle4",
     "file": "prototype/sprites/moonSettle4.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "settleSprite",
    "drawSettlementDetail",
    "drawMoonopolisLights",
    "drawCapitals"
   ],
   "code": [
    "upgradeCity",
    "upgradeStep",
    "settlementCap",
    "stepCapitals",
    "fightCity",
    "occupyCity",
    "repairCity"
   ],
   "settings": [
    {
     "key": "settlement",
     "value": "{ reach: 12, perMW: 12.5, fuelSec: 120, shrink: 0.01, spacing: 10, shellFloor: 0.1, capitalLevel: 5, levels: [{ name: 'Village', hp: 60, base: 120, housing: 120, zone: 5, store: 1, hits: 1 }, { name: 'Township', hp: 80, base: 192, housing: 200, mw: 1, zone: 5, store: 1.5, hits: 1, cost: { base: { wood: 40, stone: 40 } } }, { name: 'Town', hp: 100, base: 305, housing: 330, mw: 2.9, zone: 6, store: 2, hits: 2, cost: { base: { wood: 60, stone: 60 } } }, { name: 'Borough', hp: 130, base: 475, housing: 550, mw: 7.9, zone: 7, store: 3, hits: 2, cost: { base: { wood: 90, stone: 90 } } }, { name: 'City', hp: 160, base: 710, housing: 920, mw: 20, zone: 8, store: 4, hits: 3, cost: { base: { wood: 120, stone: 135, iron: 25 } } }, { name: 'Grand City', hp: 200, base: 1025, housing: 1530, mw: 45, zone: 9, store: 6, hits: 3, cost: { base: { wood: 165, stone: 185, iron: 60 } } }, { name: 'Metropolis', hp: 240, base: 1425, housing: 2550, mw: 93, zone: 10, store: 8, hits: 4, cost: { base: { wood: 240, stone: 270, iron: 120 } } }, { name: 'Supercity', hp: 290, base: 1960, housing: 4250, mw: 176, zone: 11, store: 11, hits: 4, cost: { base: { wood: 350, stone: 395, iron: 200 } } }, { name: 'Megacity', hp: 340, base: 2700, housing: 7100, mw: 310, zone: 12, store: 16, hits: 5, cost: { base: { wood: 520, stone: 590, iron: 325 } } }, { name: 'Hypercity', hp: 390, base: 3750, housing: 11700, mw: 520, zone: 13, store: 20, hits: 5, cost: { base: { wood: 780, stone: 880, iron: 500 } } }, { name: 'Ultracity', hp: 440, base: 5700, housing: 19500, mw: 825, zone: 13, store: 26, hits: 6, cost: { base: { wood: 1170, stone: 1310, iron: 780 } } }, { name: 'Megalopolis', hp: 510, base: 9000, housing: 32500, mw: 1300, zone: 14, store: 32, hits: 6, cost: { base: { wood: 1750, stone: 1980, iron: 1200 } } }, { name: 'Titanopolis', hp: 600, base: 14400, housing: 54000, mw: 2000, zone: 15, store: 40, hits: 7, cost: { base: { wood: 2600, stone: 3000, iron: 1820 } } }, { name: 'Gigalopolis', hp: 700, base: 23500, housing: 90000, mw: 3100, zone: 16, store: 52, hits: 8, cost: { base: { wood: 3950, stone: 4500, iron: 2800 } } }, { name: 'Teralopolis', hp: 850, base: 38500, housing: 150000, mw: 4800, zone: 17, store: 72, hits: 9, cost: { base: { wood: 6000, stone: 6800, iron: 4200 } } }, { name: 'Ecumenopolis', hp: 1000, base: 63000, housing: 250000, mw: 7500, zone: 18, store: 90, hits: 10, cost: { base: { wood: 9450, stone: 10700, iron: 5500 } } }], awayLevels: [{ name: 'Village', like: 1, hp: 60, base: 120, housing: 120, zone: 5, store: 1, hits: 1 }, { name: 'Town', like: 3, hp: 100, base: 240, housing: 288, zone: 6, store: 2, hits: 2, cost: { base: { wood: 100, stone: 100 }, moon: { stone: 100, iron: 100 } } }, { name: 'City', like: 5, hp: 160, base: 480, housing: 960, zone: 8, store: 4, hits: 3, cost: { base: { stone: 300, iron: 80 } } }, { name: 'Metropolis', like: 7, hp: 240, base: 960, housing: 2400, zone: 10, store: 8, hits: 4, cost: { base: { stone: 450, iron: 150 } } }, { name: 'Megacity', like: 9, hp: 340, base: 1920, housing: 5760, zone: 12, store: 16, hits: 5, cost: { base: { stone: 850, iron: 350 } } }, { name: 'Megalopolis', like: 10.5, hp: 480, base: 3840, housing: 13440, zone: 14, store: 32, hits: 6, cost: { base: { stone: 1700, iron: 700 } } }, { name: 'Great city', like: 12.5, top: true, peak: 20000, hp: 800, base: 7680, housing: 40000, zone: 18, store: 64, hits: 7, perMW: 1.6541666666666666, cost: { base: { stone: 9000, iron: 4000, helium: 100 } } }] }"
    },
    {
     "key": "cityHp",
     "value": "{ regrow: 0.2, defense: 0.5, capture: 0.35, salvage: 0.25 }"
    },
    {
     "key": "underFire",
     "value": "25"
    },
    {
     "key": "storage",
     "value": "{ wood: { base: 100, city: 300 }, stone: { base: 100, city: 300 }, iron: { base: 1300, city: 100 }, uranium: { base: 20, city: 20 }, helium: { base: 10, city: 10 } }"
    }
   ],
   "table": {
    "key": "settlement.levels",
    "rows": [
     {
      "name": "Village",
      "hp": 60,
      "base": 120,
      "housing": 120,
      "zone": 5,
      "store": 1,
      "hits": 1
     },
     {
      "name": "Township",
      "hp": 80,
      "base": 192,
      "housing": 200,
      "mw": 1,
      "zone": 5,
      "store": 1.5,
      "hits": 1,
      "cost": {
       "base": {
        "wood": 40,
        "stone": 40
       }
      }
     },
     {
      "name": "Town",
      "hp": 100,
      "base": 305,
      "housing": 330,
      "mw": 2.9,
      "zone": 6,
      "store": 2,
      "hits": 2,
      "cost": {
       "base": {
        "wood": 60,
        "stone": 60
       }
      }
     },
     {
      "name": "Borough",
      "hp": 130,
      "base": 475,
      "housing": 550,
      "mw": 7.9,
      "zone": 7,
      "store": 3,
      "hits": 2,
      "cost": {
       "base": {
        "wood": 90,
        "stone": 90
       }
      }
     },
     {
      "name": "City",
      "hp": 160,
      "base": 710,
      "housing": 920,
      "mw": 20,
      "zone": 8,
      "store": 4,
      "hits": 3,
      "cost": {
       "base": {
        "wood": 120,
        "stone": 135,
        "iron": 25
       }
      }
     },
     {
      "name": "Grand City",
      "hp": 200,
      "base": 1025,
      "housing": 1530,
      "mw": 45,
      "zone": 9,
      "store": 6,
      "hits": 3,
      "cost": {
       "base": {
        "wood": 165,
        "stone": 185,
        "iron": 60
       }
      }
     },
     {
      "name": "Metropolis",
      "hp": 240,
      "base": 1425,
      "housing": 2550,
      "mw": 93,
      "zone": 10,
      "store": 8,
      "hits": 4,
      "cost": {
       "base": {
        "wood": 240,
        "stone": 270,
        "iron": 120
       }
      }
     },
     {
      "name": "Supercity",
      "hp": 290,
      "base": 1960,
      "housing": 4250,
      "mw": 176,
      "zone": 11,
      "store": 11,
      "hits": 4,
      "cost": {
       "base": {
        "wood": 350,
        "stone": 395,
        "iron": 200
       }
      }
     },
     {
      "name": "Megacity",
      "hp": 340,
      "base": 2700,
      "housing": 7100,
      "mw": 310,
      "zone": 12,
      "store": 16,
      "hits": 5,
      "cost": {
       "base": {
        "wood": 520,
        "stone": 590,
        "iron": 325
       }
      }
     },
     {
      "name": "Hypercity",
      "hp": 390,
      "base": 3750,
      "housing": 11700,
      "mw": 520,
      "zone": 13,
      "store": 20,
      "hits": 5,
      "cost": {
       "base": {
        "wood": 780,
        "stone": 880,
        "iron": 500
       }
      }
     },
     {
      "name": "Ultracity",
      "hp": 440,
      "base": 5700,
      "housing": 19500,
      "mw": 825,
      "zone": 13,
      "store": 26,
      "hits": 6,
      "cost": {
       "base": {
        "wood": 1170,
        "stone": 1310,
        "iron": 780
       }
      }
     },
     {
      "name": "Megalopolis",
      "hp": 510,
      "base": 9000,
      "housing": 32500,
      "mw": 1300,
      "zone": 14,
      "store": 32,
      "hits": 6,
      "cost": {
       "base": {
        "wood": 1750,
        "stone": 1980,
        "iron": 1200
       }
      }
     },
     {
      "name": "Titanopolis",
      "hp": 600,
      "base": 14400,
      "housing": 54000,
      "mw": 2000,
      "zone": 15,
      "store": 40,
      "hits": 7,
      "cost": {
       "base": {
        "wood": 2600,
        "stone": 3000,
        "iron": 1820
       }
      }
     },
     {
      "name": "Gigalopolis",
      "hp": 700,
      "base": 23500,
      "housing": 90000,
      "mw": 3100,
      "zone": 16,
      "store": 52,
      "hits": 8,
      "cost": {
       "base": {
        "wood": 3950,
        "stone": 4500,
        "iron": 2800
       }
      }
     },
     {
      "name": "Teralopolis",
      "hp": 850,
      "base": 38500,
      "housing": 150000,
      "mw": 4800,
      "zone": 17,
      "store": 72,
      "hits": 9,
      "cost": {
       "base": {
        "wood": 6000,
        "stone": 6800,
        "iron": 4200
       }
      }
     },
     {
      "name": "Ecumenopolis",
      "hp": 1000,
      "base": 63000,
      "housing": 250000,
      "mw": 7500,
      "zone": 18,
      "store": 90,
      "hits": 10,
      "cost": {
       "base": {
        "wood": 9450,
        "stone": 10700,
        "iron": 5500
       }
      }
     }
    ]
   },
   "note": "These are Earth's 16 levels, each with its own picture, taller and wider than the one before, with more houses spread further out (GROWN_CITY). The other worlds have a shorter list of their own: CFG.settlement.awayLevels. The houses around a city are separate skins: see Houses."
  },
  {
   "id": "ruin",
   "name": "Ruins",
   "group": "Cities",
   "about": "The ruins of a city shelled to nothing. Nobody lives here and it serves no one. On your own land, press Rebuild on its card: for a new settlement's price it comes back as a Village, and settlers move in. Whoever takes this land from you gets it back at 35% health and salvages a quarter of its goods.",
   "facts": [],
   "define": "ITEMS.ruin",
   "looks": [
    {
     "label": "Everywhere",
     "name": "ruin",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><ellipse cx=\"0\" cy=\"10\" rx=\"13\" ry=\"3\" fill=\"#000\" opacity=\"0.2\"/><path d=\"M-12 9 L-12 -2 L-9 -5 L-7 -1 L-7 9 Z\" fill=\"#7d746a\" stroke=\"#3a342e\" stroke-width=\"0.9\"/>\n    <path d=\"M-4 9 L-4 -8 L1 -11 L3 -6 L5 -9 L6 9 Z\" fill=\"#8a8076\" stroke=\"#3a342e\" stroke-width=\"0.9\"/>\n    <path d=\"M7 9 L7 0 L10 -3 L12 1 L12 9 Z\" fill=\"#6f665d\" stroke=\"#3a342e\" stroke-width=\"0.9\"/>\n    <path d=\"M-1 -4 H2 V0 H-1 Z M8 3 H10 V6 H8 Z\" fill=\"#2a2420\"/>\n    <path d=\"M-13 10 Q-6 6 0 9 Q6 6 13 10 Z\" fill=\"#5c544c\"/><circle cx=\"-3\" cy=\"8\" r=\"1.6\" fill=\"#7d746a\"/><circle cx=\"4\" cy=\"8.5\" r=\"1.3\" fill=\"#8a8076\"/>\n    <path d=\"M-2 -12 C-5 -16 1 -18 -1 -22 M4 -10 C2 -14 7 -15 5 -19\" stroke=\"#9a9a9a\" stroke-width=\"1.4\" fill=\"none\" opacity=\"0.55\"/></svg>"
    },
    {
     "label": "Village",
     "name": "ruin1",
     "file": "prototype/sprites/ruin1.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Township",
     "name": "ruinTownship",
     "file": "prototype/sprites/ruinTownship.png",
     "size": 32,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Town",
     "name": "ruin2",
     "file": "prototype/sprites/ruin2.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Borough",
     "name": "ruinBorough",
     "file": "prototype/sprites/ruinBorough.png",
     "size": 32,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "City",
     "name": "ruinCity",
     "file": "prototype/sprites/ruinCity.png",
     "size": 38,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Grand City",
     "name": "ruinGrand",
     "file": "prototype/sprites/ruinGrand.png",
     "size": 40,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Metropolis",
     "name": "ruinMetro",
     "file": "prototype/sprites/ruinMetro.png",
     "size": 48,
     "madeBy": "tools/city_sprites.py"
    },
    {
     "label": "Supercity",
     "name": "ruinSuper",
     "file": "prototype/sprites/ruinSuper.png",
     "size": 50,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Megacity",
     "name": "ruinMega",
     "file": "prototype/sprites/ruinMega.png",
     "size": 56,
     "madeBy": "tools/city_sprites.py"
    },
    {
     "label": "Hypercity",
     "name": "ruinHyper",
     "file": "prototype/sprites/ruinHyper.png",
     "size": 62,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Ultracity",
     "name": "ruinUltra",
     "file": "prototype/sprites/ruinUltra.png",
     "size": 68,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Megalopolis",
     "name": "ruinMegalo",
     "file": "prototype/sprites/ruinMegalo.png",
     "size": 76,
     "madeBy": "tools/city_sprites.py"
    },
    {
     "label": "Titanopolis",
     "name": "ruinTitano",
     "file": "prototype/sprites/ruinTitano.png",
     "size": 80,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Gigalopolis",
     "name": "ruinGiga",
     "file": "prototype/sprites/ruinGiga.png",
     "size": 88,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Teralopolis",
     "name": "ruinTera",
     "file": "prototype/sprites/ruinTera.png",
     "size": 97,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Ecumenopolis",
     "name": "ruinEcumen",
     "file": "prototype/sprites/ruinEcumen.png",
     "size": 106,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Moon Village",
     "name": "moonRuin1",
     "file": "prototype/sprites/moonRuin1.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Moon Town",
     "name": "moonRuin2",
     "file": "prototype/sprites/moonRuin2.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Moon City",
     "name": "moonRuin3",
     "file": "prototype/sprites/moonRuin3.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Moon Metropolis and up",
     "name": "moonRuin4",
     "file": "prototype/sprites/moonRuin4.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Moonopolis",
     "name": "moonRuin5",
     "file": "prototype/sprites/moonRuin5.png",
     "size": 64,
     "madeBy": null
    },
    {
     "label": "Aries Village",
     "name": "ariesRuin1",
     "file": "prototype/sprites/ariesRuin1.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Aries Town",
     "name": "ariesRuin2",
     "file": "prototype/sprites/ariesRuin2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Aries City",
     "name": "ariesRuin3",
     "file": "prototype/sprites/ariesRuin3.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Aries Metropolis and up",
     "name": "ariesRuin4",
     "file": "prototype/sprites/ariesRuin4.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Ariopolis",
     "name": "ariesRuin5",
     "file": "prototype/sprites/ariesRuin5.png",
     "size": 64,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan Village",
     "name": "vulcanRuin1",
     "file": "prototype/sprites/vulcanRuin1.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan Town",
     "name": "vulcanRuin2",
     "file": "prototype/sprites/vulcanRuin2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan City",
     "name": "vulcanRuin3",
     "file": "prototype/sprites/vulcanRuin3.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan Metropolis and up",
     "name": "vulcanRuin4",
     "file": "prototype/sprites/vulcanRuin4.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcanopolis",
     "name": "vulcanRuin5",
     "file": "prototype/sprites/vulcanRuin5.png",
     "size": 64,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena Village",
     "name": "athenaRuin1",
     "file": "prototype/sprites/athenaRuin1.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena Town",
     "name": "athenaRuin2",
     "file": "prototype/sprites/athenaRuin2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena City",
     "name": "athenaRuin3",
     "file": "prototype/sprites/athenaRuin3.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena Metropolis and up",
     "name": "athenaRuin4",
     "file": "prototype/sprites/athenaRuin4.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes Village",
     "name": "hermesRuin1",
     "file": "prototype/sprites/hermesRuin1.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes Town",
     "name": "hermesRuin2",
     "file": "prototype/sprites/hermesRuin2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes City",
     "name": "hermesRuin3",
     "file": "prototype/sprites/hermesRuin3.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes Metropolis and up",
     "name": "hermesRuin4",
     "file": "prototype/sprites/hermesRuin4.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus Village",
     "name": "hephaestusRuin1",
     "file": "prototype/sprites/hephaestusRuin1.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus Town",
     "name": "hephaestusRuin2",
     "file": "prototype/sprites/hephaestusRuin2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus City",
     "name": "hephaestusRuin3",
     "file": "prototype/sprites/hephaestusRuin3.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus Metropolis and up",
     "name": "hephaestusRuin4",
     "file": "prototype/sprites/hephaestusRuin4.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton Village",
     "name": "tritonRuin1",
     "file": "prototype/sprites/tritonRuin1.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton Town",
     "name": "tritonRuin2",
     "file": "prototype/sprites/tritonRuin2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton City",
     "name": "tritonRuin3",
     "file": "prototype/sprites/tritonRuin3.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton Metropolis and up",
     "name": "tritonRuin4",
     "file": "prototype/sprites/tritonRuin4.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite Village",
     "name": "amphitriteRuin1",
     "file": "prototype/sprites/amphitriteRuin1.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite Town",
     "name": "amphitriteRuin2",
     "file": "prototype/sprites/amphitriteRuin2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite City",
     "name": "amphitriteRuin3",
     "file": "prototype/sprites/amphitriteRuin3.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite Metropolis and up",
     "name": "amphitriteRuin4",
     "file": "prototype/sprites/amphitriteRuin4.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "ruinSprite",
    "drawRuinDetail"
   ],
   "code": [
    "ruinCity",
    "stepRuins",
    "takeSpoils",
    "rebuildRuin"
   ],
   "settings": [],
   "table": null,
   "note": "Never built: it is what a city shelled to nothing leaves. Its pictures are the settlement's `ruin` ones, made from the city pictures, so redo them after changing a city. This one stands in until they load."
  },
  {
   "id": "rig",
   "name": "Mining rig",
   "group": "Mining",
   "about": "Build it straight on stone, iron or uranium, or click a miner's camp to upgrade it: 3x a camp's output with no workers, but runs on 4 MW. No power, no output. Upgrade it again for precision or deep drilling.",
   "facts": [
    [
     "Unlocks at",
     "500 people"
    ],
    [
     "Cost",
     {
      "stone": 50,
      "iron": 50
     }
    ],
    [
     "Uses",
     "4 MW"
    ],
    [
     "Works on",
     "stone, iron, uranium"
    ],
    [
     "Upgrades from",
     "Miner's camp"
    ]
   ],
   "define": "ITEMS.rig",
   "looks": [
    {
     "label": "Everywhere",
     "name": "rig",
     "file": "prototype/sprites/rig.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Moon: everywhere",
     "name": "moonRig",
     "file": "prototype/sprites/moonRig.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Aries: everywhere",
     "name": "ariesRig",
     "file": "prototype/sprites/ariesRig.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan: everywhere",
     "name": "vulcanRig",
     "file": "prototype/sprites/vulcanRig.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena: everywhere",
     "name": "athenaRig",
     "file": "prototype/sprites/athenaRig.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes: everywhere",
     "name": "hermesRig",
     "file": "prototype/sprites/hermesRig.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus: everywhere",
     "name": "hephaestusRig",
     "file": "prototype/sprites/hephaestusRig.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton: everywhere",
     "name": "tritonRig",
     "file": "prototype/sprites/tritonRig.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite: everywhere",
     "name": "amphitriteRig",
     "file": "prototype/sprites/amphitriteRig.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "skinOf",
    "drawDrill"
   ],
   "code": [
    "recomputeHarvest",
    "effortOf"
   ],
   "settings": [
    {
     "key": "power.rigMult",
     "value": "3"
    },
    {
     "key": "prodPerTile",
     "value": "{ forest: 0.075, stone: 0.09, iron: 0.075, uranium: 0.02, helium: 0.005 }"
    },
    {
     "key": "collectorReach",
     "value": "4"
    }
   ],
   "table": null,
   "note": ""
  },
  {
   "id": "cabin",
   "name": "Logger's cabin",
   "group": "Mining",
   "about": "Build it in a forest: it cuts the trees within 4 tiles of it. Employs 5 of the country's people, who can't be sent anywhere. It can't go within 4 tiles of another cabin. Upgrade it into a sawmill and later an industrial mill.",
   "facts": [
    [
     "Unlocks at",
     "the start"
    ],
    [
     "Cost",
     {
      "wood": 50,
      "stone": 10
     }
    ],
    [
     "On the Moon",
     "can't be built: no trees"
    ],
    [
     "Workers",
     5
    ],
    [
     "Works on",
     "forest"
    ]
   ],
   "define": "ITEMS.cabin",
   "looks": [
    {
     "label": "Everywhere",
     "name": "cabin",
     "file": "prototype/sprites/cabin.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawDetail",
    "drawWorkers"
   ],
   "code": [
    "recomputeHarvest",
    "collectorNear"
   ],
   "settings": [
    {
     "key": "prodPerTile",
     "value": "{ forest: 0.075, stone: 0.09, iron: 0.075, uranium: 0.02, helium: 0.005 }"
    },
    {
     "key": "collectorReach",
     "value": "4"
    }
   ],
   "table": null,
   "note": ""
  },
  {
   "id": "workshop",
   "name": "Workshop",
   "group": "Mining",
   "about": "Uses 6 MW to turn wood, stone and iron into parts. Pack field kits for long attacks or make cutting tools to raise wood, stone and iron output by up to 35%. Change orders on its card.",
   "facts": [
    [
     "Unlocks at",
     "650 people"
    ],
    [
     "Cost",
     {
      "wood": 120,
      "stone": 80,
      "iron": 50
     }
    ],
    [
     "On the Moon",
     "can't be built: no timber"
    ],
    [
     "Uses",
     "6 MW"
    ]
   ],
   "define": "ITEMS.workshop",
   "looks": [
    {
     "label": "Everywhere",
     "name": "workshop",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><path fill=\"#111c29\" opacity=\".35\" d=\"M-11 0H14V13H-11Z\"/>\n    <g stroke=\"#352b26\" stroke-width=\"1.2\" stroke-linejoin=\"round\">\n    <path fill=\"#744738\" d=\"M4 3V-12H9V3Z\"/><path fill=\"#dd7942\" d=\"M3-10V-13H10V-10Z\"/>\n    <path fill=\"#b05b38\" d=\"M-12 11V-3L-4-9V-3L4-9V-3L12-6V11Z\"/>\n    <path d=\"M-12-3L-4-9V-3L4-9V-3L12-6\" stroke=\"#ffd083\" stroke-width=\"2\" fill=\"none\"/>\n    <path fill=\"#37424a\" d=\"M-6 11V2H3V11Z\"/><path stroke=\"#98b2b8\" d=\"M-5 4H2M-5 7H2\"/>\n    <path fill=\"#ffda71\" d=\"M-10-2H-6V0H-10ZM-2-2H2V0H-2ZM6-2H10V0H6Z\"/>\n    <path fill=\"#e4a24e\" d=\"M5 4H13V12H5Z\"/><path d=\"M6 5L12 11M6 11L12 5\" stroke=\"#805229\"/></g></svg>"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "skinOf"
   ],
   "code": [
    "runWorkshops",
    "setWorkOrder"
   ],
   "settings": [
    {
     "key": "workshop",
     "value": "{ troops: 100, max: 100, rate: 0.25, toolRate: 0.1, bonus: 0.35, reserve: 100, cost: { wood: 12, stone: 6, iron: 5 } }"
    }
   ],
   "table": null,
   "note": ""
  },
  {
   "id": "camp",
   "name": "Miner's camp",
   "group": "Mining",
   "about": "Build it on stone, iron or uranium: it mines the rock within 4 tiles of it. Employs 5 of the country's people, who can't be sent anywhere. It can't go within 4 tiles of another camp.",
   "facts": [
    [
     "Unlocks at",
     "the start"
    ],
    [
     "Cost",
     {
      "wood": 10,
      "stone": 50
     }
    ],
    [
     "On the Moon",
     "can't be built: build a mining rig"
    ],
    [
     "Workers",
     5
    ],
    [
     "Works on",
     "stone, iron, uranium"
    ]
   ],
   "define": "ITEMS.camp",
   "looks": [
    {
     "label": "Everywhere",
     "name": "camp",
     "file": "prototype/sprites/camp.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawDetail",
    "drawWorkers"
   ],
   "code": [
    "recomputeHarvest",
    "collectorNear"
   ],
   "settings": [
    {
     "key": "prodPerTile",
     "value": "{ forest: 0.075, stone: 0.09, iron: 0.075, uranium: 0.02, helium: 0.005 }"
    },
    {
     "key": "collectorReach",
     "value": "4"
    }
   ],
   "table": null,
   "note": ""
  },
  {
   "id": "drill",
   "name": "Ice drill",
   "group": "Mining",
   "about": "Only on polar ice, or the ice of another world (the Moon, Aries, Athena, Triton and Amphitrite have it). Drills ice into icy rocket fuel: 0.5 fuel/s on full power, and it draws a hungry 100 MW. Its pipe lays itself onto the nearest pipe or launch pad within 30 tiles, so your drills join into one network to your pads; with no pad on its network, it waits.",
   "facts": [
    [
     "Unlocks at",
     "800 people"
    ],
    [
     "Cost",
     {
      "stone": 20,
      "iron": 25
     }
    ],
    [
     "On Vulcan",
     "can't be built: no ice"
    ],
    [
     "On Hermes",
     "can't be built: no ice"
    ],
    [
     "On Hephaestus",
     "can't be built: no ice"
    ],
    [
     "Uses",
     "100 MW"
    ],
    [
     "Fuel made",
     "0.5 a second"
    ]
   ],
   "define": "ITEMS.drill",
   "looks": [
    {
     "label": "Everywhere",
     "name": "drill",
     "file": "prototype/sprites/drill.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Moon: build menu",
     "name": "moonDrill",
     "file": "prototype/sprites/moonDrill.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Aries: build menu",
     "name": "ariesDrill",
     "file": "prototype/sprites/ariesDrill.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena: build menu",
     "name": "athenaDrill",
     "file": "prototype/sprites/athenaDrill.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton: build menu",
     "name": "tritonDrill",
     "file": "prototype/sprites/tritonDrill.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite: build menu",
     "name": "amphitriteDrill",
     "file": "prototype/sprites/amphitriteDrill.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawDrill",
    "drawPipes"
   ],
   "code": [
    "buildPipes",
    "drillRate"
   ],
   "settings": [],
   "table": null,
   "note": ""
  },
  {
   "id": "extractor",
   "name": "Helium-3 extractor",
   "group": "Mining",
   "about": "Build it on a helium-3 deposit (on the Moon and other worlds, not at home): it bakes the helium-3 out of the glittering dust within 4 tiles in a red-hot kiln. Runs on 2,400 MW, a whole nuclear plant's worth. No power, no output. Its tanks hold 150 helium-3.",
   "facts": [
    [
     "Unlocks at",
     "a landing on the Moon"
    ],
    [
     "Cost",
     {
      "stone": 200,
      "iron": 150
     }
    ],
    [
     "At home",
     "can't be built: only on other worlds"
    ],
    [
     "Uses",
     "2,400 MW"
    ],
    [
     "Works on",
     "helium"
    ],
    [
     "Stores",
     {
      "helium": 150
     }
    ]
   ],
   "define": "ITEMS.extractor",
   "looks": [
    {
     "label": "Everywhere",
     "name": "extractor",
     "file": "prototype/sprites/extractor.png",
     "size": 64,
     "madeBy": "tools/moon_town_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawKiln"
   ],
   "code": [
    "recomputeHarvest",
    "effortOf"
   ],
   "settings": [
    {
     "key": "prodPerTile",
     "value": "{ forest: 0.075, stone: 0.09, iron: 0.075, uranium: 0.02, helium: 0.005 }"
    },
    {
     "key": "WORLDS.moon.ores.helium",
     "value": "{ count: 4, size: [5, 9], on: { Basalt plains: 1, Highlands: 1 }, apart: 91, then: [{ upTo: 7, apart: 52 }, { upTo: 14, apart: 36.4 }] }"
    },
    {
     "key": "WORLDS.aries.ores.helium",
     "value": "{ count: 51, size: [5, 9], apart: 39, on: { Rust plains: 1, Dark basalt: 1, Cratered highlands: 1, Volcano: 1, Canyon: 1 } }"
    },
    {
     "key": "WORLDS.vulcan.ores.helium",
     "value": "{ count: 39, size: [5, 9], apart: 39, on: { Obsidian plains: 1, Ash wastes: 1, Sulfur flats: 1, Metal ridges: 1, Volcano: 1 } }"
    },
    {
     "key": "WORLDS.athena.ores.helium",
     "value": "{ count: 12, size: [5, 9], apart: 39, on: { Ice sheet: 1, Cracked ridges: 1 } }"
    },
    {
     "key": "WORLDS.hermes.ores.helium",
     "value": "{ count: 30, size: [5, 9], apart: 39, on: { Dark crust: 1, Bright craters: 1 } }"
    },
    {
     "key": "WORLDS.hephaestus.ores.helium",
     "value": "{ count: 16, size: [5, 9], apart: 39, on: { Sulfur plains: 1, Red sulfur: 1 } }"
    },
    {
     "key": "WORLDS.triton.ores.helium",
     "value": "{ count: 12, size: [5, 9], apart: 39, on: { Nitrogen ice: 1, Polar cap: 1, Geyser streaks: 1 } }"
    },
    {
     "key": "WORLDS.amphitrite.ores.helium",
     "value": "{ count: 7, size: [5, 9], apart: 39, on: { Ice plates: 1, Frozen cracks: 1 } }"
    }
   ],
   "table": null,
   "note": ""
  },
  {
   "id": "burner",
   "name": "Wood burner",
   "group": "Power",
   "about": "Burns wood for 8 MW of power, up to 0.25 wood/s. It only burns what your country needs.",
   "facts": [
    [
     "Unlocks at",
     "the start"
    ],
    [
     "Cost",
     {
      "wood": 50,
      "stone": 50
     }
    ],
    [
     "On the Moon",
     "can't be built: no air, no wood"
    ],
    [
     "On Aries",
     "can't be built: air too thin to burn wood"
    ],
    [
     "Makes",
     "8 MW"
    ]
   ],
   "define": "ITEMS.burner",
   "looks": [
    {
     "label": "Everywhere",
     "name": "burner",
     "file": "prototype/sprites/burner.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawBurnerSmoke"
   ],
   "code": [
    "newPower"
   ],
   "settings": [
    {
     "key": "power.burnerWood",
     "value": "0.25"
    }
   ],
   "table": null,
   "note": ""
  },
  {
   "id": "solar",
   "name": "Solar panel",
   "group": "Power",
   "about": "1.5 MW, free, forever. Each panel takes a tile you can't use for anything else. Cover land with them.",
   "facts": [
    [
     "Unlocks at",
     "700 people"
    ],
    [
     "Cost",
     {
      "stone": 10,
      "iron": 5
     }
    ],
    [
     "Makes",
     "1.5 MW"
    ]
   ],
   "define": "ITEMS.solar",
   "looks": [
    {
     "label": "Everywhere",
     "name": "solar",
     "file": "prototype/sprites/solar.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Moon: build menu",
     "name": "moonSolar",
     "file": "prototype/sprites/moonSolar.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Aries: build menu",
     "name": "ariesSolar",
     "file": "prototype/sprites/ariesSolar.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan: build menu",
     "name": "vulcanSolar",
     "file": "prototype/sprites/vulcanSolar.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena: build menu",
     "name": "athenaSolar",
     "file": "prototype/sprites/athenaSolar.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes: build menu",
     "name": "hermesSolar",
     "file": "prototype/sprites/hermesSolar.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus: build menu",
     "name": "hephaestusSolar",
     "file": "prototype/sprites/hephaestusSolar.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton: build menu",
     "name": "tritonSolar",
     "file": "prototype/sprites/tritonSolar.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite: build menu",
     "name": "amphitriteSolar",
     "file": "prototype/sprites/amphitriteSolar.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawDetail"
   ],
   "code": [
    "newPower"
   ],
   "settings": [],
   "table": null,
   "note": ""
  },
  {
   "id": "charcoal",
   "name": "Charcoal power plant",
   "group": "Power",
   "about": "A brick works that bakes wood into charcoal and burns it for 300 MW, enough for a Supercity (a Megacity takes 310), up to 6 wood/s, only as much as your country needs. A third less wood for its power than wood burners. It takes the tiles round it: nothing else can be built within 1 tile of it. Its smoke trails far downwind, and soot darkens the ground round it while it works.",
   "facts": [
    [
     "Unlocks at",
     "1,000 people"
    ],
    [
     "Cost",
     {
      "wood": 1000,
      "iron": 300
     }
    ],
    [
     "On the Moon",
     "can't be built: no air, no wood"
    ],
    [
     "On Aries",
     "can't be built: air too thin to burn wood"
    ],
    [
     "Makes",
     "300 MW"
    ]
   ],
   "define": "ITEMS.charcoal",
   "looks": [
    {
     "label": "Everywhere",
     "name": "charcoal",
     "file": "prototype/sprites/charcoal.png",
     "size": 112,
     "madeBy": "tools/charcoal_sprite.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawCharcoalSoot",
    "drawCharcoalSmoke",
    "drawCharcoalGlow"
   ],
   "code": [
    "newPower",
    "charcoalClear"
   ],
   "settings": [
    {
     "key": "power.charcoalWood",
     "value": "6"
    },
    {
     "key": "charcoalSmoke",
     "value": "{ length: 46, rise: 0.35, life: 8, soot: 120 }"
    }
   ],
   "table": null,
   "note": "The picture is drawn by tools/charcoal_sprite.py. The smoke trail, the soot and the kiln doors' glow are drawn live; the smoke's length is CFG.charcoalSmoke.length (try it live with ?smoke)."
  },
  {
   "id": "nuclear",
   "name": "Nuclear plant",
   "group": "Power",
   "about": "Makes 2,400 MW from uranium, enough for a Titanopolis (an Ecumenopolis takes four plants), up to 0.05 uranium/s, only as much as your country needs. Must be on the coast: sea water cools it (on other worlds it goes anywhere: radiators shed the heat). Mine uranium with a miner's camp or rig on its glowing green deposits, and ships and trains bring it to the plant. Danger: if it is destroyed (a missile, a nuclear bomb, shelling, a warship's laser) it blows up like a nuclear bomb, and sets off any nuclear or fusion plant or nuclear silo in the blast. Demolishing it yourself is safe.",
   "facts": [
    [
     "Unlocks at",
     "1,500 people"
    ],
    [
     "Cost",
     {
      "iron": 2000,
      "uranium": 100
     }
    ],
    [
     "Makes",
     "2,400 MW"
    ]
   ],
   "define": "ITEMS.nuclear",
   "looks": [
    {
     "label": "Build menu",
     "name": "nuclear",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><rect x=\"-12\" y=\"-4\" width=\"26\" height=\"17\" fill=\"#000\" opacity=\"0.2\"/>\n    <path d=\"M2 11 C3.5 4 3.5 -2 1.5 -9 L10.5 -9 C8.5 -2 8.5 4 10 11 Z\" fill=\"#d9dee3\" stroke=\"#59636d\" stroke-width=\"1\"/>\n    <path d=\"M1.8 -6 L10.2 -6\" stroke=\"#aab3bc\" stroke-width=\"1\"/>\n    <circle cx=\"4\" cy=\"-12\" r=\"2.6\" fill=\"#f2f4f6\" opacity=\"0.85\"/><circle cx=\"8\" cy=\"-13.5\" r=\"2.1\" fill=\"#f2f4f6\" opacity=\"0.7\"/>\n    <rect x=\"-12\" y=\"3\" width=\"14\" height=\"8\" fill=\"#b8c0c8\" stroke=\"#59636d\" stroke-width=\"1\"/>\n    <path d=\"M-11 3 A6 6 0 0 1 1 3 Z\" fill=\"#e7ebef\" stroke=\"#59636d\" stroke-width=\"1\"/>\n    <circle cx=\"-5\" cy=\"7\" r=\"1.6\" fill=\"#9dff7a\" stroke=\"#2f5a22\" stroke-width=\"0.6\"/></svg>"
    },
    {
     "label": "Moon: build menu",
     "name": "moonNuclear",
     "file": "prototype/sprites/moonNuclear.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Aries: build menu",
     "name": "ariesNuclear",
     "file": "prototype/sprites/ariesNuclear.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan: build menu",
     "name": "vulcanNuclear",
     "file": "prototype/sprites/vulcanNuclear.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena: build menu",
     "name": "athenaNuclear",
     "file": "prototype/sprites/athenaNuclear.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes: build menu",
     "name": "hermesNuclear",
     "file": "prototype/sprites/hermesNuclear.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus: build menu",
     "name": "hephaestusNuclear",
     "file": "prototype/sprites/hephaestusNuclear.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton: build menu",
     "name": "tritonNuclear",
     "file": "prototype/sprites/tritonNuclear.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite: build menu",
     "name": "amphitriteNuclear",
     "file": "prototype/sprites/amphitriteNuclear.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [
    [
     "On the map",
     "nuclear"
    ],
    [
     "Moon: on the map",
     "moonNuclear"
    ]
   ],
   "draw": [
    "drawNuclear",
    "paintNukeBody",
    "paintNukeCrate",
    "crateGlow",
    "drawMoonNuclear",
    "paintMoonNukeBody",
    "drawFarIcons"
   ],
   "code": [
    "nukeLoad",
    "meltdown"
   ],
   "settings": [
    {
     "key": "power.nukeUranium",
     "value": "0.05"
    },
    {
     "key": "weapons.meltdown",
     "value": "{ name: 'Nuclear plant or silo blast', radius: 16, wipe: true, noIntercept: true, shape: 1 }"
    },
    {
     "key": "supply.nuke",
     "value": "40"
    }
   ],
   "table": null,
   "note": "On the map it is painted by code, not from a PNG: change the paint functions. Steam, fans and glow are added live."
  },
  {
   "id": "fusion",
   "name": "Fusion plant",
   "group": "Power",
   "about": "Makes 24,000 MW from helium-3, ten nuclear plants' worth, up to 0.04 helium-3/s, only as much as your country needs. Goes anywhere. Takes 100 helium-3 to light it: mine it first with a helium-3 extractor on a nuclear plant's power. Helium-3 comes from the Moon and other worlds: shuttles bring it home.",
   "facts": [
    [
     "Unlocks at",
     "a landing on the Moon"
    ],
    [
     "Cost",
     {
      "iron": 2000,
      "helium": 100
     }
    ],
    [
     "Makes",
     "24,000 MW"
    ]
   ],
   "define": "ITEMS.fusion",
   "looks": [
    {
     "label": "Build menu",
     "name": "fusion",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><rect x=\"-13\" y=\"8\" width=\"26\" height=\"5\" rx=\"1\" fill=\"#7c838a\" stroke=\"#2b3038\" stroke-width=\"0.8\"/>\n    <circle cy=\"-3\" r=\"10\" fill=\"none\" stroke=\"#2b3038\" stroke-width=\"5\"/><circle cy=\"-3\" r=\"10\" fill=\"none\" stroke=\"#c9cfd5\" stroke-width=\"3\"/>\n    <path d=\"M0 -12 V-3 M-7.8 1.5 L0 -3 M7.8 1.5 L0 -3\" stroke=\"#ff4a3a\" stroke-width=\"1.6\"/>\n    <circle cy=\"-3\" r=\"4\" fill=\"#ffd27a\"/><circle cy=\"-3\" r=\"2\" fill=\"#ffffff\"/></svg>"
    },
    {
     "label": "Moon: build menu",
     "name": "moonFusion",
     "file": "prototype/sprites/moonFusion.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Aries: build menu",
     "name": "ariesFusion",
     "file": "prototype/sprites/ariesFusion.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan: build menu",
     "name": "vulcanFusion",
     "file": "prototype/sprites/vulcanFusion.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena: build menu",
     "name": "athenaFusion",
     "file": "prototype/sprites/athenaFusion.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes: build menu",
     "name": "hermesFusion",
     "file": "prototype/sprites/hermesFusion.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus: build menu",
     "name": "hephaestusFusion",
     "file": "prototype/sprites/hephaestusFusion.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton: build menu",
     "name": "tritonFusion",
     "file": "prototype/sprites/tritonFusion.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite: build menu",
     "name": "amphitriteFusion",
     "file": "prototype/sprites/amphitriteFusion.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [
    [
     "On the map",
     "fusion"
    ]
   ],
   "draw": [
    "drawFusion",
    "paintFusionBody",
    "drawFarIcons"
   ],
   "code": [
    "fusionLoad",
    "fusionBlast"
   ],
   "settings": [
    {
     "key": "power.fusionHelium",
     "value": "0.04"
    },
    {
     "key": "weapons.fusion",
     "value": "{ name: 'Fusion blast', radius: 90, wipe: true, noIntercept: true, noBlame: true, shape: 1 }"
    },
    {
     "key": "supply.fusion",
     "value": "10"
    }
   ],
   "table": null,
   "note": "On the map it is painted by code, not from a PNG. The little sun and the lasers are added live, so they are missing from the picture here."
  },
  {
   "id": "station",
   "name": "Station",
   "group": "Transport",
   "about": "Send trucks from its card. Where a truck settles, the colony gets its own station and rail back here: trains carry people and cargo along it.",
   "facts": [
    [
     "Unlocks at",
     "the start"
    ],
    [
     "Cost",
     {
      "wood": 50,
      "stone": 50
     }
    ],
    [
     "Cost on the Moon",
     {
      "stone": 50,
      "iron": 50
     }
    ]
   ],
   "define": "ITEMS.station",
   "looks": [
    {
     "label": "Build menu",
     "name": "station",
     "file": "prototype/sprites/station.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "On the map",
     "name": "stationHouse",
     "file": "prototype/sprites/stationHouse.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Moon: build menu",
     "name": "moonStation",
     "file": "prototype/sprites/moonStation.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Moon: on the map",
     "name": "moonStationHouse",
     "file": "prototype/sprites/moonStationHouse.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Aries: build menu",
     "name": "ariesStation",
     "file": "prototype/sprites/ariesStation.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Aries: on the map",
     "name": "ariesStationHouse",
     "file": "prototype/sprites/ariesStationHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan: build menu",
     "name": "vulcanStation",
     "file": "prototype/sprites/vulcanStation.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan: on the map",
     "name": "vulcanStationHouse",
     "file": "prototype/sprites/vulcanStationHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena: build menu",
     "name": "athenaStation",
     "file": "prototype/sprites/athenaStation.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena: on the map",
     "name": "athenaStationHouse",
     "file": "prototype/sprites/athenaStationHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes: build menu",
     "name": "hermesStation",
     "file": "prototype/sprites/hermesStation.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes: on the map",
     "name": "hermesStationHouse",
     "file": "prototype/sprites/hermesStationHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus: build menu",
     "name": "hephaestusStation",
     "file": "prototype/sprites/hephaestusStation.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus: on the map",
     "name": "hephaestusStationHouse",
     "file": "prototype/sprites/hephaestusStationHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton: build menu",
     "name": "tritonStation",
     "file": "prototype/sprites/tritonStation.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton: on the map",
     "name": "tritonStationHouse",
     "file": "prototype/sprites/tritonStationHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite: build menu",
     "name": "amphitriteStation",
     "file": "prototype/sprites/amphitriteStation.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite: on the map",
     "name": "amphitriteStationHouse",
     "file": "prototype/sprites/amphitriteStationHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawRailStation"
   ],
   "code": [
    "launchVehicle",
    "railHome"
   ],
   "settings": [
    {
     "key": "joinReach",
     "value": "8"
    },
    {
     "key": "routeReach",
     "value": "40"
    },
    {
     "key": "railReach",
     "value": "150"
    },
    {
     "key": "railPerTile",
     "value": "{ stone: 1 }"
    }
   ],
   "table": null,
   "note": ""
  },
  {
   "id": "port",
   "name": "Port",
   "group": "Transport",
   "about": "On the coast. Send boats from its card. Where a boat lands, the colony gets its own port and a shipping lane back here: ships carry people and cargo along it.",
   "facts": [
    [
     "Unlocks at",
     "the start"
    ],
    [
     "Cost",
     {
      "wood": 60,
      "stone": 60
     }
    ],
    [
     "On the Moon",
     "can't be built: no sea"
    ]
   ],
   "define": "ITEMS.port",
   "looks": [
    {
     "label": "Build menu",
     "name": "port",
     "file": "prototype/sprites/port.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "On the map",
     "name": "portHouse",
     "file": "prototype/sprites/portHouse.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawPort",
    "portPier"
   ],
   "code": [
    "launchVehicle"
   ],
   "settings": [
    {
     "key": "joinReach",
     "value": "8"
    },
    {
     "key": "routeReach",
     "value": "40"
    }
   ],
   "table": null,
   "note": ""
  },
  {
   "id": "bridge",
   "name": "Bridge",
   "group": "Transport",
   "about": "Click your own coast, then the land across the water. Costs stone for every tile of water it crosses, and each tile costs more than the last, so long bridges get expensive fast. Joins the land on both ends into one country; trucks drive over it and rail follows it. A bridge to free land claims the tile it lands on.",
   "facts": [
    [
     "Unlocks at",
     "the start"
    ],
    [
     "Cost",
     {
      "stone": 8
     }
    ],
    [
     "On the Moon",
     "can't be built: no sea"
    ]
   ],
   "define": "ITEMS.bridge",
   "looks": [
    {
     "label": "Build menu",
     "name": "bridge",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><rect x=\"-13\" y=\"2\" width=\"26\" height=\"11\" rx=\"2\" fill=\"#4a86ab\"/>\n    <path d=\"M-10 6 H10 M-7 10 H5\" stroke=\"#8fc0dd\" stroke-width=\"1\" stroke-linecap=\"round\"/>\n    <path d=\"M-14 -4 H14 V1 H10 A5 5 0 0 0 0 1 A5 5 0 0 0 -10 1 H-14 Z\" fill=\"#b3aa9b\" stroke=\"#4f4a44\" stroke-width=\"1\" stroke-linejoin=\"round\"/>\n    <path d=\"M-14 -4 H14\" stroke=\"#e2dccf\" stroke-width=\"1.4\"/>\n    <path d=\"M-7 -4 V-1 M0 -4 V-1 M7 -4 V-1\" stroke=\"#857d70\" stroke-width=\"0.8\"/></svg>"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawBridge"
   ],
   "code": [
    "bridgePlan",
    "bridgeCost",
    "buildBridge"
   ],
   "settings": [
    {
     "key": "bridge",
     "value": "{ stone: 8, grow: 1, maxLen: 50 }"
    }
   ],
   "table": null,
   "note": "On the map it is drawn by code, stretched to its length, so a new picture only changes the icon."
  },
  {
   "id": "pad",
   "name": "Launch pad",
   "group": "Transport",
   "about": "Has its own depot (100 stone, 150 iron; on another world 500 stone, 2,500 iron and 150 uranium, room for what the shuttles bring up). Builds a rocket at once, for 100 iron, whenever it has none and you have 120 iron (it keeps 20 back for you); else it waits for the iron. The pad holds the rocket's fuel: the ice drills on its pipe network pump it in, 0.5/s for each drill, so more drills fuel it faster (pads on one network share). Where there is no ice (Vulcan) it builds no rockets: it only takes in shuttles. Send a rocket from its card and pick a spot on Earth or another world: it flies and lands there by itself, with settlers and up to 1,000 stone and 1,000 iron for a new colony. A pad built within 8 tiles of one on a shuttle route, at either end, joins that route with one more shuttle.",
   "facts": [
    [
     "Unlocks at",
     "800 people"
    ],
    [
     "Cost",
     {
      "stone": 80,
      "iron": 60
     }
    ],
    [
     "Stores",
     {
      "stone": 100,
      "iron": 150
     }
    ],
    [
     "Stores on the Moon",
     {
      "stone": 500,
      "iron": 2500,
      "uranium": 150
     }
    ]
   ],
   "define": "ITEMS.pad",
   "looks": [
    {
     "label": "Build menu",
     "name": "pad",
     "file": "prototype/sprites/pad.png",
     "size": 64,
     "madeBy": "tools/rocket_sprites.py"
    },
    {
     "label": "On the map",
     "name": "padDeck",
     "file": "prototype/sprites/padDeck.png",
     "size": 64,
     "madeBy": "tools/rocket_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawRockets"
   ],
   "code": [
    "stepRockets",
    "launchRocket",
    "padJoins"
   ],
   "settings": [
    {
     "key": "joinReach",
     "value": "8"
    },
    {
     "key": "rocket.iron",
     "value": "100"
    },
    {
     "key": "rocket.ironReserve",
     "value": "20"
    },
    {
     "key": "rocket.tank",
     "value": "400"
    }
   ],
   "table": null,
   "note": "The rocket standing on it is a separate skin (see Rocket). The two gantry arms are drawn by code."
  },
  {
   "id": "mortar",
   "name": "Mortar",
   "group": "Weapons",
   "about": "Fires by itself at the weapons and defenses of any player you are at war with, up to 22 tiles away, and at its cities when none are in range: each shell does the same damage as a missile, in a smaller blast. It destroys any weapon or building it hits, and a city falls to more shells the bigger it is: a Village to 1, a Metropolis to 4, an Ecumenopolis to 10. Shells cost 5 iron and reload in under 3 seconds. Holds fire when the country is down to 20 iron.",
   "facts": [
    [
     "Unlocks at",
     "300 people"
    ],
    [
     "Cost",
     {
      "stone": 40,
      "iron": 500
     }
    ],
    [
     "Range",
     "22 tiles"
    ],
    [
     "Reload",
     "2.5 seconds"
    ],
    [
     "Blast",
     "1.5 tiles"
    ],
    [
     "Each shot",
     {
      "iron": 5
     }
    ]
   ],
   "define": "ITEMS.mortar",
   "looks": [
    {
     "label": "Build menu",
     "name": "mortar",
     "file": "prototype/sprites/mortar.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "On the map",
     "name": "mortarBase",
     "file": "prototype/sprites/mortarBase.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "On the map: turning top",
     "name": "mortarTube",
     "file": "prototype/sprites/mortarTube.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Moon: build menu",
     "name": "moonMortar",
     "file": "prototype/sprites/moonMortar.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Aries: build menu",
     "name": "ariesMortar",
     "file": "prototype/sprites/ariesMortar.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan: build menu",
     "name": "vulcanMortar",
     "file": "prototype/sprites/vulcanMortar.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena: build menu",
     "name": "athenaMortar",
     "file": "prototype/sprites/athenaMortar.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes: build menu",
     "name": "hermesMortar",
     "file": "prototype/sprites/hermesMortar.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus: build menu",
     "name": "hephaestusMortar",
     "file": "prototype/sprites/hephaestusMortar.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton: build menu",
     "name": "tritonMortar",
     "file": "prototype/sprites/tritonMortar.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite: build menu",
     "name": "amphitriteMortar",
     "file": "prototype/sprites/amphitriteMortar.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawDefence",
    "drawFarIcons"
   ],
   "code": [
    "yourMortars",
    "launchShot"
   ],
   "settings": [
    {
     "key": "weapons.shell",
     "value": "{ name: 'Mortar shell', range: 22, reload: 2.5, radius: 1.5, damage: 999, weaponHits: 1, kill: 0.05, perLevel: true, speed: 9, minDur: 1.4, arc: 0.6, cost: { base: { iron: 5 } } }"
    },
    {
     "key": "mortarReserve",
     "value": "20"
    }
   ],
   "table": null,
   "note": ""
  },
  {
   "id": "turret",
   "name": "Gun turret",
   "group": "Weapons",
   "about": "Guns down enemy soldiers pushing into your land near it, by itself: half of an attack every second, paying iron for every soldier, and while it fires the ground in its reach slows them to a crawl. Out of iron it falls silent and slows no one. Upgraded to a Heavy turret it reaches further and pays less iron per soldier; upgraded to a Fortress turret, no troops can take your land in its ring at all while you have iron. At every level it falls to 1 mortar shell or missile.",
   "facts": [
    [
     "Unlocks at",
     "400 people"
    ],
    [
     "Cost",
     {
      "stone": 20,
      "iron": 400
     }
    ]
   ],
   "define": "ITEMS.turret",
   "looks": [
    {
     "label": "Build menu",
     "name": "turret",
     "file": "prototype/sprites/turret.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Village",
     "name": "turretBase",
     "file": "prototype/sprites/turretBase.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Township",
     "name": "turretBase2",
     "file": "prototype/sprites/turretBase2.png",
     "size": 40,
     "madeBy": null
    },
    {
     "label": "Town and up",
     "name": "turretBase3",
     "file": "prototype/sprites/turretBase3.png",
     "size": 48,
     "madeBy": null
    },
    {
     "label": "Village",
     "name": "turretGun",
     "file": "prototype/sprites/turretGun.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Township",
     "name": "turretGun2",
     "file": "prototype/sprites/turretGun2.png",
     "size": 40,
     "madeBy": null
    },
    {
     "label": "Town and up",
     "name": "turretGun3",
     "file": "prototype/sprites/turretGun3.png",
     "size": 48,
     "madeBy": null
    },
    {
     "label": "Village",
     "name": "turret",
     "file": "prototype/sprites/turret.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Township",
     "name": "turret2",
     "file": "prototype/sprites/turret2.png",
     "size": 40,
     "madeBy": null
    },
    {
     "label": "Town and up",
     "name": "turret3",
     "file": "prototype/sprites/turret3.png",
     "size": 48,
     "madeBy": null
    },
    {
     "label": "Moon: build menu",
     "name": "moonTurret",
     "file": "prototype/sprites/moonTurret.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Aries: build menu",
     "name": "ariesTurret",
     "file": "prototype/sprites/ariesTurret.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan: build menu",
     "name": "vulcanTurret",
     "file": "prototype/sprites/vulcanTurret.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena: build menu",
     "name": "athenaTurret",
     "file": "prototype/sprites/athenaTurret.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes: build menu",
     "name": "hermesTurret",
     "file": "prototype/sprites/hermesTurret.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus: build menu",
     "name": "hephaestusTurret",
     "file": "prototype/sprites/hephaestusTurret.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton: build menu",
     "name": "tritonTurret",
     "file": "prototype/sprites/tritonTurret.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite: build menu",
     "name": "amphitriteTurret",
     "file": "prototype/sprites/amphitriteTurret.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawDefence",
    "drawFarIcons"
   ],
   "code": [
    "upgradeTurret",
    "turretsNow",
    "turretRange",
    "fortHolds",
    "dropFort"
   ],
   "settings": [
    {
     "key": "turret",
     "value": "{ iron: 0.15, hold: 0.5, mortarPast: 2, levels: [{ name: 'Gun turret', pct: 0.5, kills: 500, slow: 25, range: 14 }, { name: 'Heavy turret', pct: 0.65, kills: 1500, slow: 40, range: 20, iron: 0.05, size: 1.25, unlock: 800, cost: { iron: 750 } }, { name: 'Fortress turret', pct: 0.8, kills: 5000, slow: 60, range: 26, stops: true, ironSec: 10, size: 1.5, unlock: 1500, cost: { iron: 1000, uranium: 10 } }] }"
    }
   ],
   "table": {
    "key": "turret.levels",
    "rows": [
     {
      "name": "Gun turret",
      "pct": 0.5,
      "kills": 500,
      "slow": 25,
      "range": 14
     },
     {
      "name": "Heavy turret",
      "pct": 0.65,
      "kills": 1500,
      "slow": 40,
      "range": 20,
      "iron": 0.05,
      "size": 1.25,
      "unlock": 800,
      "cost": {
       "iron": 750
      }
     },
     {
      "name": "Fortress turret",
      "pct": 0.8,
      "kills": 5000,
      "slow": 60,
      "range": 26,
      "stops": true,
      "ironSec": 10,
      "size": 1.5,
      "unlock": 1500,
      "cost": {
       "iron": 1000,
       "uranium": 10
      }
     }
    ]
   },
   "note": "Each level has its own picture, dug in deeper: a sandbag pit, a steel ring with four blades (Steel Jaw), a star of blades round a furnace (Iron Maw), both by tools/turret_sprites.py. A soft glow breathes under the last two, by code. Its reach is a dashed ring of sandbags, a solid red line for the Fortress turret."
  },
  {
   "id": "wall",
   "name": "Wall",
   "group": "Weapons",
   "about": "Drag across your land between two clear spots. Walls bend around buildings. No other player's troops, trucks or bridges get through it, however many come, and mortars don't scratch it: only 5 missiles on one spot, or a nuclear bomb, open a gap. Damage doesn't mend. Your own troops, trucks, roads and rail go through. Troops walk round an open end, so run it from shore to shore. Rockets fly over it and boats can land behind it. 10 stone for every tile, at most 60 tiles at a time.",
   "facts": [
    [
     "Unlocks at",
     "800 people"
    ],
    [
     "Cost",
     {
      "stone": 10
     }
    ]
   ],
   "define": "ITEMS.wall",
   "looks": [
    {
     "label": "Build menu",
     "name": "wall",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><rect x=\"-14\" y=\"6\" width=\"28\" height=\"5\" fill=\"#000\" opacity=\"0.22\"/><path d=\"M-14 -3 h28 v11 h-28 z\" fill=\"#4d535c\" stroke=\"#2a2e35\"/>\n    <path d=\"M-14 -7 h4 v3 h3 v-3 h4 v3 h3 v-3 h4 v3 h3 v-3 h4 v3 h3 v6 h-28 z\" fill=\"#aeb5bd\" stroke=\"#2a2e35\" stroke-linejoin=\"round\"/>\n    <path d=\"M-10 4 h6 M0 4 h6 M-6 6.5 h5 M5 6.5 h6\" stroke=\"#2a2e35\" stroke-width=\"0.9\"/>\n    <path d=\"M0 -7 v-7 l6 2.5 -6 2.5\" fill=\"#2f7de1\" stroke=\"#2a2e35\" stroke-width=\"0.9\"/></svg>"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawWalls",
    "drawWallTower",
    "drawWallGate",
    "drawWallDamage"
   ],
   "code": [
    "wallPlan",
    "buildWall",
    "wallStops",
    "missileHitsWall",
    "stoppedByWall"
   ],
   "settings": [
    {
     "key": "wall",
     "value": "{ stone: 10, hits: 5, maxLen: 60 }"
    }
   ],
   "table": null,
   "note": "On the map it is drawn by code (walls.js), in each world's own stone (WALL_STONE), so a new picture only changes the icon."
  },
  {
   "id": "airdef",
   "name": "Air defense",
   "group": "Weapons",
   "about": "Shoots down shells and missiles aimed at anything within 14 tiles of it. Each interception costs 4 iron, then it reloads for 2 seconds. Falls to 1 mortar shell or missile. Uses 2 MW; short on power, it reloads slower.",
   "facts": [
    [
     "Unlocks at",
     "500 people"
    ],
    [
     "Cost",
     {
      "stone": 100,
      "iron": 400
     }
    ],
    [
     "Uses",
     "2 MW"
    ]
   ],
   "define": "ITEMS.airdef",
   "looks": [
    {
     "label": "Build menu",
     "name": "airdef",
     "file": "prototype/sprites/airdef.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "On the map",
     "name": "airdefBase",
     "file": "prototype/sprites/airdefBase.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "On the map: turning top",
     "name": "airdefTop",
     "file": "prototype/sprites/airdefTop.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Moon: build menu",
     "name": "moonAirdef",
     "file": "prototype/sprites/moonAirdef.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Aries: build menu",
     "name": "ariesAirdef",
     "file": "prototype/sprites/ariesAirdef.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan: build menu",
     "name": "vulcanAirdef",
     "file": "prototype/sprites/vulcanAirdef.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena: build menu",
     "name": "athenaAirdef",
     "file": "prototype/sprites/athenaAirdef.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes: build menu",
     "name": "hermesAirdef",
     "file": "prototype/sprites/hermesAirdef.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus: build menu",
     "name": "hephaestusAirdef",
     "file": "prototype/sprites/hephaestusAirdef.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton: build menu",
     "name": "tritonAirdef",
     "file": "prototype/sprites/tritonAirdef.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite: build menu",
     "name": "amphitriteAirdef",
     "file": "prototype/sprites/amphitriteAirdef.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawDefence",
    "drawFarIcons"
   ],
   "code": [
    "tryIntercept"
   ],
   "settings": [
    {
     "key": "airDefense",
     "value": "{ range: 14, reload: 2, cost: { iron: 4 } }"
    }
   ],
   "table": null,
   "note": ""
  },
  {
   "id": "silo",
   "name": "Missile silo",
   "group": "Weapons",
   "about": "Press F, then click a target up to 110 tiles away. Each missile costs 10 wood and 60 iron and destroys every weapon and building within 3.4 tiles of where it lands (the circle you aim with); a big plant, if the circle touches any part of it. Cities there are damaged: each missile takes one of a city's hits, so a Village falls to 1 missile, a Town to 2, a City to 3 and so on, up to 10 for an Ecumenopolis, and it stops growing for a while. Whoever captures the ruins salvages a quarter of the goods stored there. Uses 3 MW; short on power, it reloads slower.",
   "facts": [
    [
     "Unlocks at",
     "600 people"
    ],
    [
     "Cost",
     {
      "stone": 100,
      "iron": 400
     }
    ],
    [
     "Uses",
     "3 MW"
    ],
    [
     "Range",
     "110 tiles"
    ],
    [
     "Reload",
     "10 seconds"
    ],
    [
     "Blast",
     "3.4 tiles"
    ],
    [
     "Each shot",
     {
      "wood": 10,
      "iron": 60
     }
    ],
    [
     "Each shot on the Moon",
     {
      "iron": 70
     }
    ]
   ],
   "define": "ITEMS.silo",
   "looks": [
    {
     "label": "Everywhere",
     "name": "silo",
     "file": "prototype/sprites/silo.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Moon: build menu",
     "name": "moonSilo",
     "file": "prototype/sprites/moonSilo.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Aries: build menu",
     "name": "ariesSilo",
     "file": "prototype/sprites/ariesSilo.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan: build menu",
     "name": "vulcanSilo",
     "file": "prototype/sprites/vulcanSilo.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena: build menu",
     "name": "athenaSilo",
     "file": "prototype/sprites/athenaSilo.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes: build menu",
     "name": "hermesSilo",
     "file": "prototype/sprites/hermesSilo.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus: build menu",
     "name": "hephaestusSilo",
     "file": "prototype/sprites/hephaestusSilo.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton: build menu",
     "name": "tritonSilo",
     "file": "prototype/sprites/tritonSilo.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite: build menu",
     "name": "amphitriteSilo",
     "file": "prototype/sprites/amphitriteSilo.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawDetail",
    "drawFarIcons"
   ],
   "code": [
    "fireCmd",
    "fireMissile",
    "fireIntoSpace"
   ],
   "settings": [
    {
     "key": "weapons.missile",
     "value": "{ name: 'Missile', range: 110, reload: 10, radius: 3.4, damage: 999, kill: 0.05, perLevel: true, speed: 14, minDur: 3.5, arc: 0.35, cost: { base: { wood: 10, iron: 60 }, moon: { iron: 70 } } }"
    },
    {
     "key": "spaceShot",
     "value": "{ climb: 30, accel: 30, cruise: 90, burnForever: false, maxSpeed: 300, life: 1200, reach: { missile: 4, nuke: 9 } }"
    }
   ],
   "table": null,
   "note": ""
  },
  {
   "id": "nuke",
   "name": "Nuclear silo",
   "group": "Weapons",
   "about": "Press K, then click a target up to 220 tiles away. Each nuclear bomb costs 200 iron and 20 uranium and wipes out everything within 16 tiles: every building, every city and everyone living there, yours too, and each city's share of its country's goods burns with it. Air defense can't stop it. If the silo itself is destroyed, it goes up in the same blast, so build it away from your cities. Reloads for 45 seconds. Uses 15 MW; short on power, it reloads slower.",
   "facts": [
    [
     "Unlocks at",
     "2,500 people"
    ],
    [
     "Cost",
     {
      "iron": 400,
      "uranium": 60
     }
    ],
    [
     "Uses",
     "15 MW"
    ],
    [
     "Range",
     "220 tiles"
    ],
    [
     "Reload",
     "45 seconds"
    ],
    [
     "Blast",
     "16 tiles"
    ],
    [
     "Each shot",
     {
      "iron": 200,
      "uranium": 20
     }
    ]
   ],
   "define": "ITEMS.nuke",
   "looks": [
    {
     "label": "Everywhere",
     "name": "nuke",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><rect x=\"-11\" y=\"-10\" width=\"26\" height=\"25\" fill=\"#000\" opacity=\"0.25\"/>\n    <rect x=\"-13\" y=\"-13\" width=\"26\" height=\"26\" rx=\"2\" fill=\"#4f5a44\" stroke=\"#1d2318\" stroke-width=\"1\"/>\n    <rect x=\"-11.5\" y=\"-11.5\" width=\"23\" height=\"23\" rx=\"1.5\" fill=\"none\" stroke=\"#f2c14e\" stroke-width=\"2\" stroke-dasharray=\"3 2.5\"/>\n    <circle r=\"8.6\" fill=\"#1d2126\" stroke=\"#0e1013\" stroke-width=\"1.2\"/>\n    <circle r=\"6.6\" fill=\"#f2c14e\"/><circle r=\"1.4\" fill=\"#1d2126\"/>\n    <path d=\"M0 -1.8 L-2.9 -6.2 A6.6 6.6 0 0 1 2.9 -6.2 Z M1.6 0.9 L6.6 0.6 A6.6 6.6 0 0 1 3.7 5.6 Z M-1.6 0.9 L-3.7 5.6 A6.6 6.6 0 0 1 -6.6 0.6 Z\" fill=\"#1d2126\"/></svg>"
    },
    {
     "label": "Moon: build menu",
     "name": "moonNuke",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><rect x=\"-11\" y=\"-10\" width=\"26\" height=\"25\" fill=\"#000\" opacity=\"0.25\"/>\n    <rect x=\"-13\" y=\"-13\" width=\"26\" height=\"26\" rx=\"2\" fill=\"#8a857c\" stroke=\"#3f3c38\" stroke-width=\"1\"/>\n    <rect x=\"-11.5\" y=\"-11.5\" width=\"23\" height=\"23\" rx=\"1.5\" fill=\"none\" stroke=\"#f2c14e\" stroke-width=\"2\" stroke-dasharray=\"3 2.5\"/>\n    <circle r=\"8.6\" fill=\"#1d2126\" stroke=\"#0e1013\" stroke-width=\"1.2\"/>\n    <circle r=\"6.6\" fill=\"#f2c14e\"/><circle r=\"1.4\" fill=\"#1d2126\"/>\n    <path d=\"M0 -1.8 L-2.9 -6.2 A6.6 6.6 0 0 1 2.9 -6.2 Z M1.6 0.9 L6.6 0.6 A6.6 6.6 0 0 1 3.7 5.6 Z M-1.6 0.9 L-3.7 5.6 A6.6 6.6 0 0 1 -6.6 0.6 Z\" fill=\"#1d2126\"/></svg>"
    },
    {
     "label": "Aries: build menu",
     "name": "ariesNuke",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><rect x=\"-11\" y=\"-10\" width=\"26\" height=\"25\" fill=\"#000\" opacity=\"0.25\"/>\n    <rect x=\"-13\" y=\"-13\" width=\"26\" height=\"26\" rx=\"2\" fill=\"#a5684a\" stroke=\"#4a2a1e\" stroke-width=\"1\"/>\n    <rect x=\"-11.5\" y=\"-11.5\" width=\"23\" height=\"23\" rx=\"1.5\" fill=\"none\" stroke=\"#f2c14e\" stroke-width=\"2\" stroke-dasharray=\"3 2.5\"/>\n    <circle r=\"8.6\" fill=\"#1d2126\" stroke=\"#0e1013\" stroke-width=\"1.2\"/>\n    <circle r=\"6.6\" fill=\"#f2c14e\"/><circle r=\"1.4\" fill=\"#1d2126\"/>\n    <path d=\"M0 -1.8 L-2.9 -6.2 A6.6 6.6 0 0 1 2.9 -6.2 Z M1.6 0.9 L6.6 0.6 A6.6 6.6 0 0 1 3.7 5.6 Z M-1.6 0.9 L-3.7 5.6 A6.6 6.6 0 0 1 -6.6 0.6 Z\" fill=\"#1d2126\"/></svg>"
    },
    {
     "label": "Vulcan: build menu",
     "name": "vulcanNuke",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><rect x=\"-11\" y=\"-10\" width=\"26\" height=\"25\" fill=\"#000\" opacity=\"0.25\"/>\n    <rect x=\"-13\" y=\"-13\" width=\"26\" height=\"26\" rx=\"2\" fill=\"#72627f\" stroke=\"#2e2636\" stroke-width=\"1\"/>\n    <rect x=\"-11.5\" y=\"-11.5\" width=\"23\" height=\"23\" rx=\"1.5\" fill=\"none\" stroke=\"#f2c14e\" stroke-width=\"2\" stroke-dasharray=\"3 2.5\"/>\n    <circle r=\"8.6\" fill=\"#1d2126\" stroke=\"#0e1013\" stroke-width=\"1.2\"/>\n    <circle r=\"6.6\" fill=\"#f2c14e\"/><circle r=\"1.4\" fill=\"#1d2126\"/>\n    <path d=\"M0 -1.8 L-2.9 -6.2 A6.6 6.6 0 0 1 2.9 -6.2 Z M1.6 0.9 L6.6 0.6 A6.6 6.6 0 0 1 3.7 5.6 Z M-1.6 0.9 L-3.7 5.6 A6.6 6.6 0 0 1 -6.6 0.6 Z\" fill=\"#1d2126\"/></svg>"
    },
    {
     "label": "Athena: build menu",
     "name": "athenaNuke",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><rect x=\"-11\" y=\"-10\" width=\"26\" height=\"25\" fill=\"#000\" opacity=\"0.25\"/>\n    <rect x=\"-13\" y=\"-13\" width=\"26\" height=\"26\" rx=\"2\" fill=\"#5f9aa6\" stroke=\"#274a54\" stroke-width=\"1\"/>\n    <rect x=\"-11.5\" y=\"-11.5\" width=\"23\" height=\"23\" rx=\"1.5\" fill=\"none\" stroke=\"#f2c14e\" stroke-width=\"2\" stroke-dasharray=\"3 2.5\"/>\n    <circle r=\"8.6\" fill=\"#1d2126\" stroke=\"#0e1013\" stroke-width=\"1.2\"/>\n    <circle r=\"6.6\" fill=\"#f2c14e\"/><circle r=\"1.4\" fill=\"#1d2126\"/>\n    <path d=\"M0 -1.8 L-2.9 -6.2 A6.6 6.6 0 0 1 2.9 -6.2 Z M1.6 0.9 L6.6 0.6 A6.6 6.6 0 0 1 3.7 5.6 Z M-1.6 0.9 L-3.7 5.6 A6.6 6.6 0 0 1 -6.6 0.6 Z\" fill=\"#1d2126\"/></svg>"
    },
    {
     "label": "Hermes: build menu",
     "name": "hermesNuke",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><rect x=\"-11\" y=\"-10\" width=\"26\" height=\"25\" fill=\"#000\" opacity=\"0.25\"/>\n    <rect x=\"-13\" y=\"-13\" width=\"26\" height=\"26\" rx=\"2\" fill=\"#b8a06a\" stroke=\"#4f4226\" stroke-width=\"1\"/>\n    <rect x=\"-11.5\" y=\"-11.5\" width=\"23\" height=\"23\" rx=\"1.5\" fill=\"none\" stroke=\"#f2c14e\" stroke-width=\"2\" stroke-dasharray=\"3 2.5\"/>\n    <circle r=\"8.6\" fill=\"#1d2126\" stroke=\"#0e1013\" stroke-width=\"1.2\"/>\n    <circle r=\"6.6\" fill=\"#f2c14e\"/><circle r=\"1.4\" fill=\"#1d2126\"/>\n    <path d=\"M0 -1.8 L-2.9 -6.2 A6.6 6.6 0 0 1 2.9 -6.2 Z M1.6 0.9 L6.6 0.6 A6.6 6.6 0 0 1 3.7 5.6 Z M-1.6 0.9 L-3.7 5.6 A6.6 6.6 0 0 1 -6.6 0.6 Z\" fill=\"#1d2126\"/></svg>"
    },
    {
     "label": "Hephaestus: build menu",
     "name": "hephaestusNuke",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><rect x=\"-11\" y=\"-10\" width=\"26\" height=\"25\" fill=\"#000\" opacity=\"0.25\"/>\n    <rect x=\"-13\" y=\"-13\" width=\"26\" height=\"26\" rx=\"2\" fill=\"#4f8460\" stroke=\"#1f3d2a\" stroke-width=\"1\"/>\n    <rect x=\"-11.5\" y=\"-11.5\" width=\"23\" height=\"23\" rx=\"1.5\" fill=\"none\" stroke=\"#f2c14e\" stroke-width=\"2\" stroke-dasharray=\"3 2.5\"/>\n    <circle r=\"8.6\" fill=\"#1d2126\" stroke=\"#0e1013\" stroke-width=\"1.2\"/>\n    <circle r=\"6.6\" fill=\"#f2c14e\"/><circle r=\"1.4\" fill=\"#1d2126\"/>\n    <path d=\"M0 -1.8 L-2.9 -6.2 A6.6 6.6 0 0 1 2.9 -6.2 Z M1.6 0.9 L6.6 0.6 A6.6 6.6 0 0 1 3.7 5.6 Z M-1.6 0.9 L-3.7 5.6 A6.6 6.6 0 0 1 -6.6 0.6 Z\" fill=\"#1d2126\"/></svg>"
    },
    {
     "label": "Triton: build menu",
     "name": "tritonNuke",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><rect x=\"-11\" y=\"-10\" width=\"26\" height=\"25\" fill=\"#000\" opacity=\"0.25\"/>\n    <rect x=\"-13\" y=\"-13\" width=\"26\" height=\"26\" rx=\"2\" fill=\"#4a5eb0\" stroke=\"#1d2857\" stroke-width=\"1\"/>\n    <rect x=\"-11.5\" y=\"-11.5\" width=\"23\" height=\"23\" rx=\"1.5\" fill=\"none\" stroke=\"#f2c14e\" stroke-width=\"2\" stroke-dasharray=\"3 2.5\"/>\n    <circle r=\"8.6\" fill=\"#1d2126\" stroke=\"#0e1013\" stroke-width=\"1.2\"/>\n    <circle r=\"6.6\" fill=\"#f2c14e\"/><circle r=\"1.4\" fill=\"#1d2126\"/>\n    <path d=\"M0 -1.8 L-2.9 -6.2 A6.6 6.6 0 0 1 2.9 -6.2 Z M1.6 0.9 L6.6 0.6 A6.6 6.6 0 0 1 3.7 5.6 Z M-1.6 0.9 L-3.7 5.6 A6.6 6.6 0 0 1 -6.6 0.6 Z\" fill=\"#1d2126\"/></svg>"
    },
    {
     "label": "Amphitrite: build menu",
     "name": "amphitriteNuke",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><rect x=\"-11\" y=\"-10\" width=\"26\" height=\"25\" fill=\"#000\" opacity=\"0.25\"/>\n    <rect x=\"-13\" y=\"-13\" width=\"26\" height=\"26\" rx=\"2\" fill=\"#bf6f69\" stroke=\"#55272a\" stroke-width=\"1\"/>\n    <rect x=\"-11.5\" y=\"-11.5\" width=\"23\" height=\"23\" rx=\"1.5\" fill=\"none\" stroke=\"#f2c14e\" stroke-width=\"2\" stroke-dasharray=\"3 2.5\"/>\n    <circle r=\"8.6\" fill=\"#1d2126\" stroke=\"#0e1013\" stroke-width=\"1.2\"/>\n    <circle r=\"6.6\" fill=\"#f2c14e\"/><circle r=\"1.4\" fill=\"#1d2126\"/>\n    <path d=\"M0 -1.8 L-2.9 -6.2 A6.6 6.6 0 0 1 2.9 -6.2 Z M1.6 0.9 L6.6 0.6 A6.6 6.6 0 0 1 3.7 5.6 Z M-1.6 0.9 L-3.7 5.6 A6.6 6.6 0 0 1 -6.6 0.6 Z\" fill=\"#1d2126\"/></svg>"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawDetail",
    "drawFarIcons"
   ],
   "code": [
    "fireCmd",
    "fireMissile",
    "nukeBlast"
   ],
   "settings": [
    {
     "key": "weapons.nuke",
     "value": "{ name: 'Nuclear bomb', range: 220, reload: 45, radius: 16, shape: 1, wipe: true, noIntercept: true, speed: 16, minDur: 6, arc: 0.35, cost: { base: { iron: 200, uranium: 20 } } }"
    },
    {
     "key": "spaceShot",
     "value": "{ climb: 30, accel: 30, cruise: 90, burnForever: false, maxSpeed: 300, life: 1200, reach: { missile: 4, nuke: 9 } }"
    }
   ],
   "table": null,
   "note": "The code uses \"nuke\" for both the building and its bomb: the building is ITEMS.nuke, the bomb is WEAPONS.nuke. Its Moon card is this picture recoloured in pictures.js (SVG.moonNuke)."
  },
  {
   "id": "dock",
   "name": "Star dock",
   "group": "Weapons",
   "about": "The late-game goal. Goes on any world, Earth too, with nothing else built close by, and only once you have a fusion plant. Press Build a warship on its card: a fusion warship takes about a minute and a vast amount of iron, stone and uranium, paid a little at a time as it goes up (short of any of it, it goes on more slowly, using what comes in). As soon as it's built the dock fills the warship's tank with helium-3: the only place a warship can refuel. Send it somewhere: pick a world and a spot, and it flies there and lands by itself. Uses 4,000 MW. Its depot holds 6,000 iron, 3,000 stone, 300 uranium and 300 helium-3.",
   "facts": [
    [
     "Unlocks at",
     "a landing on the Moon, and 5,000 people"
    ],
    [
     "Cost",
     {
      "stone": 2500,
      "iron": 2400,
      "uranium": 100,
      "helium": 100
     }
    ],
    [
     "Uses",
     "4,000 MW"
    ],
    [
     "Stores",
     {
      "stone": 3000,
      "iron": 6000,
      "uranium": 300,
      "helium": 300
     }
    ]
   ],
   "define": "ITEMS.dock",
   "looks": [
    {
     "label": "Build menu",
     "name": "dock",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><rect x=\"-13\" y=\"-9\" width=\"28\" height=\"22\" rx=\"2\" fill=\"#000\" opacity=\"0.22\"/>\n    <rect x=\"-14\" y=\"-11\" width=\"28\" height=\"22\" rx=\"2.5\" fill=\"#2b2f38\" stroke=\"#14161b\" stroke-width=\"1\"/>\n    <path d=\"M-14 -6 H14 M-14 6 H14\" stroke=\"#3d434f\" stroke-width=\"1\"/>\n    <circle cx=\"-11\" cy=\"-9\" r=\"0.9\" fill=\"#ff8a2a\"/><circle cx=\"-5\" cy=\"-9\" r=\"0.9\" fill=\"#ff8a2a\"/><circle cx=\"1\" cy=\"-9\" r=\"0.9\" fill=\"#ff8a2a\"/><circle cx=\"7\" cy=\"-9\" r=\"0.9\" fill=\"#ff8a2a\"/>\n    <circle cx=\"-11\" cy=\"9\" r=\"0.9\" fill=\"#ff8a2a\"/><circle cx=\"-5\" cy=\"9\" r=\"0.9\" fill=\"#ff8a2a\"/><circle cx=\"1\" cy=\"9\" r=\"0.9\" fill=\"#ff8a2a\"/><circle cx=\"7\" cy=\"9\" r=\"0.9\" fill=\"#ff8a2a\"/>\n    <path d=\"M-12 -3 L-9 -5 H-3 V5 H-9 L-12 3 Z\" fill=\"#3d434f\" stroke=\"#14161b\" stroke-width=\"0.8\"/>\n    <path d=\"M6 -4 H10 L12 -2 V2 L10 4 H6 Z\" fill=\"#3d434f\" stroke=\"#14161b\" stroke-width=\"0.8\"/>\n    <path d=\"M10 0 L14 -2.5 M10 0 L14 2.5\" stroke=\"#3d434f\" stroke-width=\"1.4\"/>\n    <circle cx=\"1.5\" r=\"5.2\" fill=\"#14161b\"/><circle cx=\"1.5\" r=\"4.6\" fill=\"none\" stroke=\"#ff6a2a\" stroke-width=\"1.3\"/><circle cx=\"1.5\" r=\"4.6\" fill=\"none\" stroke=\"#3d434f\" stroke-width=\"1.3\" stroke-dasharray=\"2.4 1.2\"/>\n    <circle cx=\"1.5\" r=\"2\" fill=\"#ff5a1f\"/><circle cx=\"1.5\" r=\"0.9\" fill=\"#ffe0a0\"/></svg>"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [
    [
     "On the map",
     "dock"
    ]
   ],
   "draw": [
    "drawDock"
   ],
   "code": [
    "stepDocks",
    "startShip",
    "launchShip",
    "sendShip",
    "shipPlan",
    "landShip"
   ],
   "settings": [
    {
     "key": "warship.dockR",
     "value": "3"
    },
    {
     "key": "warship.build",
     "value": "60"
    },
    {
     "key": "warship.cost",
     "value": "{ iron: 15000, stone: 6000, uranium: 400 }"
    }
   ],
   "table": null,
   "note": "On the map it is painted by code, not from a PNG."
  },
  {
   "id": "truck",
   "name": "Truck",
   "group": "Vehicles",
   "about": "Press Transport, click where to go and pick the truck, or send it from a station. It finds its own way over land and bridges. It founds a colony there, takes enemy land, or joins your own. A colony gets its own station, with rail back along the road the truck took.",
   "facts": [
    [
     "Unlocks at",
     "the start"
    ],
    [
     "Cost",
     {
      "wood": 20,
      "stone": 10
     }
    ],
    [
     "Cost on the Moon",
     {
      "stone": 10,
      "iron": 20
     }
    ]
   ],
   "define": "ITEMS.truck",
   "looks": [
    {
     "label": "Build menu",
     "name": "truck",
     "file": "prototype/sprites/truck.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Moon: build menu",
     "name": "moonTruck",
     "file": "prototype/sprites/moonTruck.png",
     "size": 64,
     "madeBy": "tools/moon_town_sprites.py"
    }
   ],
   "angles": [
    {
     "label": "truck",
     "name": "truck",
     "file": "prototype/sprites/angles/truck.png",
     "size": 64,
     "frames": 24,
     "madeBy": "tools/vehicle_angles.py"
    },
    {
     "label": "crawler",
     "name": "crawler",
     "file": "prototype/sprites/angles/crawler.png",
     "size": 64,
     "frames": 24,
     "madeBy": "tools/vehicle_angles.py"
    }
   ],
   "fx": [],
   "live": [],
   "draw": [
    "drawVehicle",
    "drawAngled"
   ],
   "code": [
    "launchVehicle",
    "findWay",
    "reachEnd"
   ],
   "settings": [
    {
     "key": "drive.truck",
     "value": "{ accel: 26, drag: { grass: 2.4, desert: 3.4, mountain: 6.5, ice: 6.5 } }"
    },
    {
     "key": "truckSpeed",
     "value": "5"
    },
    {
     "key": "expeditionKit",
     "value": "{ wood: 40, stone: 40 }"
    }
   ],
   "table": null,
   "note": "On other worlds it is the crawler. Not in the build menu: it is launched from a station's card."
  },
  {
   "id": "boat",
   "name": "Boat",
   "group": "Vehicles",
   "about": "Press Transport, click a coast and pick the boat, or send it from a port. It finds its own way there. It founds a colony, takes enemy land, or joins your own. A colony gets its own port, with a shipping lane back along the way the boat sailed.",
   "facts": [
    [
     "Unlocks at",
     "the start"
    ],
    [
     "Cost",
     {
      "wood": 30
     }
    ],
    [
     "On the Moon",
     "can't be built: no sea"
    ]
   ],
   "define": "ITEMS.boat",
   "looks": [
    {
     "label": "Build menu",
     "name": "boat",
     "file": "prototype/sprites/boat.png",
     "size": 32,
     "madeBy": null
    }
   ],
   "angles": [
    {
     "label": "boat",
     "name": "boat",
     "file": "prototype/sprites/angles/boat.png",
     "size": 64,
     "frames": 24,
     "madeBy": "tools/vehicle_angles.py"
    }
   ],
   "fx": [],
   "live": [],
   "draw": [
    "drawVehicle",
    "drawAngled",
    "drawWake"
   ],
   "code": [
    "launchVehicle",
    "findWay",
    "reachEnd"
   ],
   "settings": [
    {
     "key": "drive.boat",
     "value": "{ accel: 9, drag: 0.9 }"
    },
    {
     "key": "expeditionKit",
     "value": "{ wood: 40, stone: 40 }"
    }
   ],
   "table": null,
   "note": "Not in the build menu: it is launched from a port's card."
  },
  {
   "id": "train",
   "name": "Train",
   "group": "Vehicles",
   "about": "Runs along a rail supply line by itself, carrying people and goods.",
   "facts": [],
   "define": "",
   "looks": [
    {
     "label": "Engine",
     "name": "engine",
     "file": "prototype/sprites/engine.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Wagon",
     "name": "wagon",
     "file": "prototype/sprites/wagon.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    }
   ],
   "angles": [
    {
     "label": "engine",
     "name": "engine",
     "file": "prototype/sprites/angles/engine.png",
     "size": 64,
     "frames": 24,
     "madeBy": "tools/vehicle_angles.py"
    },
    {
     "label": "wagon",
     "name": "wagon",
     "file": "prototype/sprites/angles/wagon.png",
     "size": 64,
     "frames": 24,
     "madeBy": "tools/vehicle_angles.py"
    },
    {
     "label": "wagonFull",
     "name": "wagonFull",
     "file": "prototype/sprites/angles/wagonFull.png",
     "size": 64,
     "frames": 24,
     "madeBy": "tools/vehicle_angles.py"
    }
   ],
   "fx": [],
   "live": [],
   "draw": [
    "drawVehicles",
    "drawAngled"
   ],
   "code": [
    "loadAt",
    "unloadAt"
   ],
   "settings": [
    {
     "key": "vehicles.rail",
     "value": "{ cargo: 30, people: 20 }"
    },
    {
     "key": "trainSpeed",
     "value": "12"
    }
   ],
   "table": null,
   "note": ""
  },
  {
   "id": "ship",
   "name": "Cargo ship",
   "group": "Vehicles",
   "about": "Runs along a shipping lane by itself, carrying people and goods.",
   "facts": [],
   "define": "",
   "looks": [
    {
     "label": "Everywhere",
     "name": "ship",
     "file": "prototype/sprites/ship.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    }
   ],
   "angles": [
    {
     "label": "ship",
     "name": "ship",
     "file": "prototype/sprites/angles/ship.png",
     "size": 64,
     "frames": 24,
     "madeBy": "tools/vehicle_angles.py"
    }
   ],
   "fx": [],
   "live": [],
   "draw": [
    "drawVehicles",
    "drawAngled",
    "drawWake"
   ],
   "code": [
    "loadAt",
    "unloadAt"
   ],
   "settings": [
    {
     "key": "vehicles.sea",
     "value": "{ cargo: 5000, people: 500 }"
    },
    {
     "key": "shipSpeed",
     "value": "9"
    }
   ],
   "table": null,
   "note": ""
  },
  {
   "id": "rocket",
   "name": "Rocket",
   "group": "Vehicles",
   "about": "Built by a launch pad. You fly it, or it flies itself between two linked pads as a supply shuttle.",
   "facts": [],
   "define": "",
   "looks": [
    {
     "label": "Everywhere",
     "name": "rocket",
     "file": "prototype/sprites/rocket.png",
     "size": 64,
     "madeBy": "tools/rocket_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawRocketImg",
    "drawFlights",
    "drawShuttle",
    "drawFire"
   ],
   "code": [
    "launchRocket",
    "stepRockets",
    "settleRocket"
   ],
   "settings": [
    {
     "key": "rocket",
     "value": "{ iron: 100, ironReserve: 20, tank: 400, load: { wood: 1000, stone: 1000, iron: 1000 }, landV: 5, glide: { h: 6, drag: { base: 0.05 } }, flight: { mu: 1080000, atm: 120, scaleH: 35, drag: 0.008, dry: 1, wet: 3, ve: 300, thrust: 24, turn: 1.8, throttleRate: 0.8, sphere: 12, entryH: 60, entrySink: 0.15, lift: 0.85, sink: 0.6, airBrake: 14, land: { v: 3, vh: 3, close: 2 } }, cruise: { hop: 30, near: 60, above: 40, out: 1.25 } }"
    },
    {
     "key": "vehicles.rocket",
     "value": "{ cargo: 2500, people: 15 }"
    }
   ],
   "table": null,
   "note": ""
  },
  {
   "id": "warship",
   "name": "Fusion warship",
   "group": "Vehicles",
   "about": "Built at a star dock, with a laser that burns whatever it sweeps over.",
   "facts": [],
   "define": "",
   "looks": [],
   "angles": [],
   "fx": [],
   "live": [
    [
     "Ready to fly",
     "warship"
    ],
    [
     "Half built",
     "warshipHalf"
    ]
   ],
   "draw": [
    "WARSHIP",
    "drawFlights",
    "drawLasers"
   ],
   "code": [
    "stepDocks",
    "sendShip",
    "shipPlan",
    "landShip",
    "stepLasers",
    "laserBurn",
    "shipHit",
    "shipDies"
   ],
   "settings": [
    {
     "key": "warship",
     "value": "{ dockR: 3, dockSnap: 12, heReserve: 0.5, intercept: { reach: { missile: 200, nuke: 300 }, speed: 40, min: { missile: 5, nuke: 7 }, max: 9 }, build: 60, cost: { iron: 15000, stone: 6000, uranium: 400 }, tank: 150, refuel: 2.5, size: 8.5, hit: { r: { missile: 25, nuke: 60 }, nukeBlast: 16, damage: { missile: 1, nuke: 1 } }, flight: { dry: 3, wet: 1, ve: 6500, thrust: 24, turn: 1.5, airBrake: 40, sink: 1.5, land: { v: 4, vh: 4 } }, auto: { helium: 0.3333333333333333, slowest: 3, least: 8 }, laser: { reserve: 0.05, sweep: 14, sweepBurns: 80, step: 2, every: 0.5, fuel: 1.2, heatUp: 12, cool: 7, reset: 0.35, flush: 0.5, beam: { focus: 300, R: 4, spread: 0.012, ground: 2000, ship: 0.25, rocket: 1, min: 0.12, strong: 0.6, max: 6000 } }, blastR: 90 }"
    }
   ],
   "table": null,
   "note": "Painted by code, not from a PNG: edit WARSHIP in warship.js."
  },
  {
   "id": "houses",
   "name": "Houses",
   "group": "Scenery",
   "about": "The homes that spread around a city as it fills. The game picks one look for each spot.",
   "facts": [],
   "define": "",
   "looks": [
    {
     "label": "Cottage 1",
     "name": "house",
     "file": "prototype/sprites/house.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Cottage 2",
     "name": "houseB",
     "file": "prototype/sprites/houseB.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Cottage 3",
     "name": "houseC",
     "file": "prototype/sprites/houseC.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Cottage 4",
     "name": "houseD",
     "file": "prototype/sprites/houseD.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Townhouse 1",
     "name": "house2",
     "file": "prototype/sprites/house2.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Townhouse 2",
     "name": "house2B",
     "file": "prototype/sprites/house2B.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Townhouse 3",
     "name": "house2C",
     "file": "prototype/sprites/house2C.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "City block 1",
     "name": "house3",
     "file": "prototype/sprites/house3.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "City block 2",
     "name": "house3B",
     "file": "prototype/sprites/house3B.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "City block 3",
     "name": "house3C",
     "file": "prototype/sprites/house3C.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Glass tower 1",
     "name": "house4",
     "file": "prototype/sprites/house4.png",
     "size": 36,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Glass tower 2",
     "name": "house4B",
     "file": "prototype/sprites/house4B.png",
     "size": 36,
     "madeBy": "tools/city-ladder/sprites.py"
    },
    {
     "label": "Moon home 1",
     "name": "moonHouse",
     "file": "prototype/sprites/moonHouse.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Moon home 2",
     "name": "moonHouseB",
     "file": "prototype/sprites/moonHouseB.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Moon home 3",
     "name": "moonHouseC",
     "file": "prototype/sprites/moonHouseC.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Moon townhouse 1",
     "name": "moonHouse2",
     "file": "prototype/sprites/moonHouse2.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Moon townhouse 2",
     "name": "moonHouse2B",
     "file": "prototype/sprites/moonHouse2B.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Moon city block 1",
     "name": "moonHouse3",
     "file": "prototype/sprites/moonHouse3.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Moon city block 2",
     "name": "moonHouse3B",
     "file": "prototype/sprites/moonHouse3B.png",
     "size": 32,
     "madeBy": "tools/moon_town_sprites.py"
    },
    {
     "label": "Ruined cottage",
     "name": "ruinHouse",
     "file": "prototype/sprites/ruinHouse.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Ruined townhouse",
     "name": "ruinHouse2",
     "file": "prototype/sprites/ruinHouse2.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Ruined city block",
     "name": "ruinHouse3",
     "file": "prototype/sprites/ruinHouse3.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Ruined Moon home",
     "name": "moonRuinHouse",
     "file": "prototype/sprites/moonRuinHouse.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Aries home 1",
     "name": "ariesHouse",
     "file": "prototype/sprites/ariesHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Aries home 2",
     "name": "ariesHouseB",
     "file": "prototype/sprites/ariesHouseB.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Aries home 3",
     "name": "ariesHouseC",
     "file": "prototype/sprites/ariesHouseC.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Aries townhouse 1",
     "name": "ariesHouse2",
     "file": "prototype/sprites/ariesHouse2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Aries townhouse 2",
     "name": "ariesHouse2B",
     "file": "prototype/sprites/ariesHouse2B.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Ruined Aries home",
     "name": "ariesRuinHouse",
     "file": "prototype/sprites/ariesRuinHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan home 1",
     "name": "vulcanHouse",
     "file": "prototype/sprites/vulcanHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan home 2",
     "name": "vulcanHouseB",
     "file": "prototype/sprites/vulcanHouseB.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan home 3",
     "name": "vulcanHouseC",
     "file": "prototype/sprites/vulcanHouseC.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan townhouse 1",
     "name": "vulcanHouse2",
     "file": "prototype/sprites/vulcanHouse2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Vulcan townhouse 2",
     "name": "vulcanHouse2B",
     "file": "prototype/sprites/vulcanHouse2B.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Ruined Vulcan home",
     "name": "vulcanRuinHouse",
     "file": "prototype/sprites/vulcanRuinHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena home 1",
     "name": "athenaHouse",
     "file": "prototype/sprites/athenaHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena home 2",
     "name": "athenaHouseB",
     "file": "prototype/sprites/athenaHouseB.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena home 3",
     "name": "athenaHouseC",
     "file": "prototype/sprites/athenaHouseC.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena townhouse 1",
     "name": "athenaHouse2",
     "file": "prototype/sprites/athenaHouse2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Athena townhouse 2",
     "name": "athenaHouse2B",
     "file": "prototype/sprites/athenaHouse2B.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Ruined Athena home",
     "name": "athenaRuinHouse",
     "file": "prototype/sprites/athenaRuinHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes home 1",
     "name": "hermesHouse",
     "file": "prototype/sprites/hermesHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes home 2",
     "name": "hermesHouseB",
     "file": "prototype/sprites/hermesHouseB.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes home 3",
     "name": "hermesHouseC",
     "file": "prototype/sprites/hermesHouseC.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes townhouse 1",
     "name": "hermesHouse2",
     "file": "prototype/sprites/hermesHouse2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hermes townhouse 2",
     "name": "hermesHouse2B",
     "file": "prototype/sprites/hermesHouse2B.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Ruined Hermes home",
     "name": "hermesRuinHouse",
     "file": "prototype/sprites/hermesRuinHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus home 1",
     "name": "hephaestusHouse",
     "file": "prototype/sprites/hephaestusHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus home 2",
     "name": "hephaestusHouseB",
     "file": "prototype/sprites/hephaestusHouseB.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus home 3",
     "name": "hephaestusHouseC",
     "file": "prototype/sprites/hephaestusHouseC.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus townhouse 1",
     "name": "hephaestusHouse2",
     "file": "prototype/sprites/hephaestusHouse2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Hephaestus townhouse 2",
     "name": "hephaestusHouse2B",
     "file": "prototype/sprites/hephaestusHouse2B.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Ruined Hephaestus home",
     "name": "hephaestusRuinHouse",
     "file": "prototype/sprites/hephaestusRuinHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton home 1",
     "name": "tritonHouse",
     "file": "prototype/sprites/tritonHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton home 2",
     "name": "tritonHouseB",
     "file": "prototype/sprites/tritonHouseB.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton home 3",
     "name": "tritonHouseC",
     "file": "prototype/sprites/tritonHouseC.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton townhouse 1",
     "name": "tritonHouse2",
     "file": "prototype/sprites/tritonHouse2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Triton townhouse 2",
     "name": "tritonHouse2B",
     "file": "prototype/sprites/tritonHouse2B.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Ruined Triton home",
     "name": "tritonRuinHouse",
     "file": "prototype/sprites/tritonRuinHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite home 1",
     "name": "amphitriteHouse",
     "file": "prototype/sprites/amphitriteHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite home 2",
     "name": "amphitriteHouseB",
     "file": "prototype/sprites/amphitriteHouseB.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite home 3",
     "name": "amphitriteHouseC",
     "file": "prototype/sprites/amphitriteHouseC.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite townhouse 1",
     "name": "amphitriteHouse2",
     "file": "prototype/sprites/amphitriteHouse2.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Amphitrite townhouse 2",
     "name": "amphitriteHouse2B",
     "file": "prototype/sprites/amphitriteHouse2B.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    },
    {
     "label": "Ruined Amphitrite home",
     "name": "amphitriteRuinHouse",
     "file": "prototype/sprites/amphitriteRuinHouse.png",
     "size": 32,
     "madeBy": "tools/world_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "lookOf",
    "ruinHouseLook",
    "drawSettlementDetail"
   ],
   "code": [],
   "settings": [],
   "table": null,
   "note": "To add another look: the PNG, a SHAPES entry, its name in sprites.json, and its name in HOUSE_SETS. Those of worlds beyond the Moon are recoloured from the Moon ones by tools/world_sprites.py."
  },
  {
   "id": "trees",
   "name": "Trees",
   "group": "Deposits",
   "about": "Forest, worked by logger's cabins for wood.",
   "facts": [],
   "define": "",
   "looks": [
    {
     "label": "Icon",
     "name": "tree",
     "file": "prototype/sprites/tree.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Tree 1",
     "name": "treeA",
     "file": "prototype/sprites/treeA.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Tree 2",
     "name": "treeB",
     "file": "prototype/sprites/treeB.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Tree 3",
     "name": "treeC",
     "file": "prototype/sprites/treeC.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Tree 4",
     "name": "treeD",
     "file": "prototype/sprites/treeD.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawDepositsDetail"
   ],
   "code": [],
   "settings": [
    {
     "key": "prodPerTile",
     "value": "{ forest: 0.075, stone: 0.09, iron: 0.075, uranium: 0.02, helium: 0.005 }"
    }
   ],
   "table": null,
   "note": "Drawn thousands of times on screen, so a new look here changes the whole map."
  },
  {
   "id": "stone",
   "name": "Stone",
   "group": "Deposits",
   "about": "Worked by miner's camps and mining rigs.",
   "facts": [],
   "define": "",
   "looks": [
    {
     "label": "Icon",
     "name": "rock",
     "file": "prototype/sprites/rock.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Rock 1",
     "name": "rockA",
     "file": "prototype/sprites/rockA.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Rock 2",
     "name": "rockB",
     "file": "prototype/sprites/rockB.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Rock 3",
     "name": "rockC",
     "file": "prototype/sprites/rockC.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawDepositsDetail"
   ],
   "code": [],
   "settings": [
    {
     "key": "prodPerTile",
     "value": "{ forest: 0.075, stone: 0.09, iron: 0.075, uranium: 0.02, helium: 0.005 }"
    },
    {
     "key": "WORLDS.moon.ores.stone",
     "value": "{ per: 1500, size: [8, 16], on: { Highlands: 1, Basalt plains: 0.25 } }"
    }
   ],
   "table": null,
   "note": ""
  },
  {
   "id": "iron",
   "name": "Iron ore",
   "group": "Deposits",
   "about": "Worked by miner's camps and mining rigs.",
   "facts": [],
   "define": "",
   "looks": [
    {
     "label": "Icon",
     "name": "ore",
     "file": "prototype/sprites/ore.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Ore 1",
     "name": "oreA",
     "file": "prototype/sprites/oreA.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Ore 2",
     "name": "oreB",
     "file": "prototype/sprites/oreB.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Ore 3",
     "name": "oreC",
     "file": "prototype/sprites/oreC.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawDepositsDetail"
   ],
   "code": [],
   "settings": [
    {
     "key": "prodPerTile",
     "value": "{ forest: 0.075, stone: 0.09, iron: 0.075, uranium: 0.02, helium: 0.005 }"
    },
    {
     "key": "WORLDS.moon.ores.iron",
     "value": "{ per: 1200, size: [8, 16], on: { Highlands: 1 } }"
    }
   ],
   "table": null,
   "note": ""
  },
  {
   "id": "uranium",
   "name": "Uranium",
   "group": "Deposits",
   "about": "Green crystals in dark rock. Fuel for nuclear plants and bombs.",
   "facts": [],
   "define": "",
   "looks": [
    {
     "label": "Icon",
     "name": "uranium",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><ellipse cx=\"1\" cy=\"4\" rx=\"8\" ry=\"3.5\" fill=\"#000\" opacity=\"0.2\"/>\n    <path d=\"M-8 2 L-5 -5 L1 -7 L6 -4 L8 2 L4 6 L-4 5 Z\" fill=\"#3f4a38\" stroke=\"#20281c\" stroke-width=\"1\"/>\n    <path d=\"M-5 -5 L1 -7 L6 -4 L2 0 L-4 -1 Z\" fill=\"#5b6b4c\"/>\n    <path d=\"M-4 3 L-2 -1 L0 3 Z M2 0 L4 -4 L5.5 0 Z\" fill=\"#9dff7a\"/>\n    <circle cx=\"-3\" cy=\"2\" r=\"1.8\" fill=\"#b8ff8a\"/><circle cx=\"3\" cy=\"-2.5\" r=\"1.5\" fill=\"#b8ff8a\"/><circle cx=\"4.5\" cy=\"2.5\" r=\"1.1\" fill=\"#f2ffe8\"/></svg>"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawDepositsDetail",
    "drawUraniumGlow"
   ],
   "code": [],
   "settings": [
    {
     "key": "prodPerTile",
     "value": "{ forest: 0.075, stone: 0.09, iron: 0.075, uranium: 0.02, helium: 0.005 }"
    },
    {
     "key": "WORLDS.moon.ores.uranium",
     "value": "{ per: 1000, size: [7, 14], on: { Basalt plains: 1 } }"
    }
   ],
   "table": null,
   "note": "The green glow on the map is drawn by code."
  },
  {
   "id": "helium",
   "name": "Helium-3",
   "group": "Deposits",
   "about": "Glittering dust on the Moon and every other world but home. Fuel for fusion plants and the warship.",
   "facts": [],
   "define": "",
   "looks": [
    {
     "label": "Icon",
     "name": "helium",
     "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-15 -15 30 30\" width=\"64\" height=\"64\"><circle r=\"8\" fill=\"#c9d0e0\" stroke=\"#3a4250\" stroke-width=\"1\"/><circle cx=\"-2.5\" cy=\"-2.5\" r=\"3\" fill=\"#eef2fa\"/>\n    <path d=\"M5 -9 V-3 M2 -6 H8 M-7 5 V9 M-9 7 H-5\" stroke=\"#ffffff\" stroke-width=\"1.4\"/></svg>"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "drawDepositsDetail",
    "heliumGlitter"
   ],
   "code": [],
   "settings": [
    {
     "key": "prodPerTile",
     "value": "{ forest: 0.075, stone: 0.09, iron: 0.075, uranium: 0.02, helium: 0.005 }"
    },
    {
     "key": "WORLDS.moon.ores.helium",
     "value": "{ count: 4, size: [5, 9], on: { Basalt plains: 1, Highlands: 1 }, apart: 91, then: [{ upTo: 7, apart: 52 }, { upTo: 14, apart: 36.4 }] }"
    }
   ],
   "table": null,
   "note": "The glitter on the map is drawn by code."
  },
  {
   "id": "blasts",
   "name": "Explosions",
   "group": "Effects",
   "about": "Shell and missile hits, shots brought down in the air, and the mark they leave.",
   "facts": [],
   "define": "",
   "looks": [],
   "angles": [],
   "fx": [
    {
     "label": "Shell hit",
     "name": "blastS",
     "file": "prototype/sprites/blastS.png",
     "size": 64,
     "frames": 14,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Missile hit",
     "name": "blastM",
     "file": "prototype/sprites/blastM.png",
     "size": 112,
     "frames": 20,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Shot down in the air",
     "name": "blastA",
     "file": "prototype/sprites/blastA.png",
     "size": 32,
     "frames": 10,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Scorch mark",
     "name": "scorch",
     "file": "prototype/sprites/scorch.png",
     "size": 32,
     "frames": 1,
     "madeBy": "tools/pixel_sprites.py"
    }
   ],
   "live": [],
   "draw": [
    "drawFx",
    "drawMissiles",
    "drawMushroom",
    "drawNovas"
   ],
   "code": [],
   "settings": [
    {
     "key": "weapons",
     "value": "{ shell: { name: 'Mortar shell', range: 22, reload: 2.5, radius: 1.5, damage: 999, weaponHits: 1, kill: 0.05, perLevel: true, speed: 9, minDur: 1.4, arc: 0.6, cost: { base: { iron: 5 } } }, missile: { name: 'Missile', range: 110, reload: 10, radius: 3.4, damage: 999, kill: 0.05, perLevel: true, speed: 14, minDur: 3.5, arc: 0.35, cost: { base: { wood: 10, iron: 60 }, moon: { iron: 70 } } }, nuke: { name: 'Nuclear bomb', range: 220, reload: 45, radius: 16, shape: 1, wipe: true, noIntercept: true, speed: 16, minDur: 6, arc: 0.35, cost: { base: { iron: 200, uranium: 20 } } }, fusion: { name: 'Fusion blast', radius: 90, wipe: true, noIntercept: true, noBlame: true, shape: 1 }, meltdown: { name: 'Nuclear plant or silo blast', radius: 16, wipe: true, noIntercept: true, shape: 1 } }"
    }
   ],
   "table": null,
   "note": "Mushroom clouds and fusion blasts have no picture here: code draws them (drawMushroom, drawNovas)."
  },
  {
   "id": "icons",
   "name": "Icons",
   "group": "Icons",
   "about": "Small pictures in the top bar, on cards and in prices.",
   "facts": [],
   "define": "",
   "looks": [
    {
     "label": "People",
     "name": "person",
     "file": "prototype/sprites/person.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Power",
     "name": "bolt",
     "file": "prototype/sprites/bolt.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Wood",
     "name": "log",
     "file": "prototype/sprites/log.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    },
    {
     "label": "Rocket fuel",
     "name": "fuel",
     "file": "prototype/sprites/fuel.png",
     "size": 32,
     "madeBy": "tools/pixel_sprites.py"
    }
   ],
   "angles": [],
   "fx": [],
   "live": [],
   "draw": [
    "iconFill"
   ],
   "code": [],
   "settings": [],
   "table": null,
   "note": "Stone, iron, uranium and helium-3 use the icon on their own page under Deposits."
  }
 ],
 "where": {
  "settleSprite": "pictures.js",
  "drawSettlementDetail": "pictures.js",
  "drawMoonopolisLights": "pictures.js",
  "drawCapitals": "drawing.js",
  "upgradeCity": "economy.js",
  "upgradeStep": "economy.js",
  "settlementCap": "economy.js",
  "stepCapitals": "economy.js",
  "fightCity": "economy.js",
  "occupyCity": "economy.js",
  "repairCity": "economy.js",
  "ruinSprite": "pictures.js",
  "drawRuinDetail": "pictures.js",
  "ruinCity": "economy.js",
  "stepRuins": "economy.js",
  "takeSpoils": "economy.js",
  "rebuildRuin": "economy.js",
  "drawRailStation": "pictures.js",
  "launchVehicle": "transport.js",
  "railHome": "transport.js",
  "drawPort": "pictures.js",
  "portPier": "pictures.js",
  "drawBridge": "transport.js",
  "bridgePlan": "transport.js",
  "bridgeCost": "transport.js",
  "buildBridge": "transport.js",
  "drawVehicle": "transport.js",
  "drawAngled": "pictures.js",
  "findWay": "travel.js",
  "reachEnd": "travel.js",
  "drawWake": "pictures.js",
  "drawBurnerSmoke": "pictures.js",
  "newPower": "countries.js",
  "skinOf": "pictures.js",
  "drawDrill": "pictures.js",
  "recomputeHarvest": "economy.js",
  "effortOf": "economy.js",
  "drawDetail": "drawing.js",
  "drawCharcoalSoot": "pictures.js",
  "drawCharcoalSmoke": "pictures.js",
  "drawCharcoalGlow": "pictures.js",
  "charcoalClear": "economy.js",
  "drawNuclear": "pictures.js",
  "paintNukeBody": "pictures.js",
  "paintNukeCrate": "pictures.js",
  "crateGlow": "pictures.js",
  "drawMoonNuclear": "pictures.js",
  "paintMoonNukeBody": "pictures.js",
  "drawFarIcons": "drawing.js",
  "nukeLoad": "pictures.js",
  "meltdown": "weapons.js",
  "drawFusion": "pictures.js",
  "paintFusionBody": "pictures.js",
  "fusionLoad": "pictures.js",
  "fusionBlast": "weapons.js",
  "drawWorkers": "drawing.js",
  "collectorNear": "economy.js",
  "runWorkshops": "workshop.js",
  "setWorkOrder": "workshop.js",
  "drawDefence": "pictures.js",
  "yourMortars": "weapons.js",
  "launchShot": "weapons.js",
  "upgradeTurret": "weapons.js",
  "turretsNow": "weapons.js",
  "turretRange": "weapons.js",
  "fortHolds": "weapons.js",
  "dropFort": "countries.js",
  "drawWalls": "walls.js",
  "drawWallTower": "walls.js",
  "drawWallGate": "walls.js",
  "drawWallDamage": "walls.js",
  "wallPlan": "walls.js",
  "buildWall": "walls.js",
  "wallStops": "walls.js",
  "missileHitsWall": "walls.js",
  "stoppedByWall": "walls.js",
  "tryIntercept": "weapons.js",
  "fireCmd": "weapons.js",
  "fireMissile": "weapons.js",
  "fireIntoSpace": "weapons.js",
  "nukeBlast": "weapons.js",
  "drawPipes": "transport.js",
  "buildPipes": "transport.js",
  "drillRate": "transport.js",
  "drawKiln": "pictures.js",
  "drawRockets": "flight.js",
  "stepRockets": "flight.js",
  "launchRocket": "flight.js",
  "padJoins": "travel.js",
  "drawDock": "warship.js",
  "stepDocks": "warship.js",
  "startShip": "warship.js",
  "launchShip": "warship.js",
  "sendShip": "travel.js",
  "shipPlan": "travel.js",
  "landShip": "travel.js",
  "lookOf": "pictures.js",
  "ruinHouseLook": "pictures.js",
  "drawVehicles": "transport.js",
  "loadAt": "economy.js",
  "unloadAt": "economy.js",
  "drawRocketImg": "flight.js",
  "drawFlights": "flight.js",
  "drawShuttle": "transport.js",
  "drawFire": "flight.js",
  "settleRocket": "flight.js",
  "WARSHIP": "warship.js",
  "drawLasers": "warship.js",
  "stepLasers": "warship.js",
  "laserBurn": "warship.js",
  "shipHit": "warship.js",
  "shipDies": "warship.js",
  "drawDepositsDetail": "ground.js",
  "drawUraniumGlow": "ground.js",
  "heliumGlitter": "ground.js",
  "iconFill": "interface.js",
  "drawFx": "pictures.js",
  "drawMissiles": "weapons.js",
  "drawMushroom": "weapons.js",
  "drawNovas": "weapons.js"
 },
 "settings": [
  {
   "key": "continentScale",
   "value": "115",
   "about": "The world is a disk floating in space, ringed by an ice wall. bigger = bigger continents (noise feature size, in tiles)"
  },
  {
   "key": "climateScale",
   "value": "150",
   "about": "bigger = larger desert regions"
  },
  {
   "key": "iceWall",
   "value": "{ min: 2.5, extra: 4 }",
   "about": "wall thickness in tiles: min + up to extra (wobbles around the rim)"
  },
  {
   "key": "poles",
   "value": "{ start: 0.83, wobble: 0.05, strait: 0.04 }",
   "about": "Polar ice: an ice continent at the north and south poles (the top and bottom of the disk). Land further than `start` x the radius from the middle (north or south) is ice; its edge wanders by `wobble`, and a strait about `strait` x the radius wide is sunk in front of each cap so the ice reads as its own continent."
  },
  {
   "key": "waterFraction",
   "value": "0.5",
   "about": "share of the disk (inside the wall) that is ocean"
  },
  {
   "key": "mountainShare",
   "value": "0.13",
   "about": "top X% of land by height becomes mountains"
  },
  {
   "key": "desertShare",
   "value": "0.24",
   "about": "driest X% of land becomes desert"
  },
  {
   "key": "startPeople",
   "value": "100",
   "about": ""
  },
  {
   "key": "startRadius",
   "value": "8",
   "about": ""
  },
  {
   "key": "landCap",
   "value": "{ grass: 0.5, desert: 0.2, mountain: 0.1, ice: 0.05 }",
   "about": "Land a settlement serves adds to its `base` (economy.js), but it houses nobody."
  },
  {
   "key": "settlement",
   "value": "{ reach: 12, perMW: 12.5, fuelSec: 120, shrink: 0.01, spacing: 10, shellFloor: 0.1, capitalLevel: 5, levels: [{ name: 'Village', hp: 60, base: 120, housing: 120, zone: 5, store: 1, hits: 1 }, { name: 'Township', hp: 80, base: 192, housing: 200, mw: 1, zone: 5, store: 1.5, hits: 1, cost: { base: { wood: 40, stone: 40 } } }, { name: 'Town', hp: 100, base: 305, housing: 330, mw: 2.9, zone: 6, store: 2, hits: 2, cost: { base: { wood: 60, stone: 60 } } }, { name: 'Borough', hp: 130, base: 475, housing: 550, mw: 7.9, zone: 7, store: 3, hits: 2, cost: { base: { wood: 90, stone: 90 } } }, { name: 'City', hp: 160, base: 710, housing: 920, mw: 20, zone: 8, store: 4, hits: 3, cost: { base: { wood: 120, stone: 135, iron: 25 } } }, { name: 'Grand City', hp: 200, base: 1025, housing: 1530, mw: 45, zone: 9, store: 6, hits: 3, cost: { base: { wood: 165, stone: 185, iron: 60 } } }, { name: 'Metropolis', hp: 240, base: 1425, housing: 2550, mw: 93, zone: 10, store: 8, hits: 4, cost: { base: { wood: 240, stone: 270, iron: 120 } } }, { name: 'Supercity', hp: 290, base: 1960, housing: 4250, mw: 176, zone: 11, store: 11, hits: 4, cost: { base: { wood: 350, stone: 395, iron: 200 } } }, { name: 'Megacity', hp: 340, base: 2700, housing: 7100, mw: 310, zone: 12, store: 16, hits: 5, cost: { base: { wood: 520, stone: 590, iron: 325 } } }, { name: 'Hypercity', hp: 390, base: 3750, housing: 11700, mw: 520, zone: 13, store: 20, hits: 5, cost: { base: { wood: 780, stone: 880, iron: 500 } } }, { name: 'Ultracity', hp: 440, base: 5700, housing: 19500, mw: 825, zone: 13, store: 26, hits: 6, cost: { base: { wood: 1170, stone: 1310, iron: 780 } } }, { name: 'Megalopolis', hp: 510, base: 9000, housing: 32500, mw: 1300, zone: 14, store: 32, hits: 6, cost: { base: { wood: 1750, stone: 1980, iron: 1200 } } }, { name: 'Titanopolis', hp: 600, base: 14400, housing: 54000, mw: 2000, zone: 15, store: 40, hits: 7, cost: { base: { wood: 2600, stone: 3000, iron: 1820 } } }, { name: 'Gigalopolis', hp: 700, base: 23500, housing: 90000, mw: 3100, zone: 16, store: 52, hits: 8, cost: { base: { wood: 3950, stone: 4500, iron: 2800 } } }, { name: 'Teralopolis', hp: 850, base: 38500, housing: 150000, mw: 4800, zone: 17, store: 72, hits: 9, cost: { base: { wood: 6000, stone: 6800, iron: 4200 } } }, { name: 'Ecumenopolis', hp: 1000, base: 63000, housing: 250000, mw: 7500, zone: 18, store: 90, hits: 10, cost: { base: { wood: 9450, stone: 10700, iron: 5500 } } }], awayLevels: [{ name: 'Village', like: 1, hp: 60, base: 120, housing: 120, zone: 5, store: 1, hits: 1 }, { name: 'Town', like: 3, hp: 100, base: 240, housing: 288, zone: 6, store: 2, hits: 2, cost: { base: { wood: 100, stone: 100 }, moon: { stone: 100, iron: 100 } } }, { name: 'City', like: 5, hp: 160, base: 480, housing: 960, zone: 8, store: 4, hits: 3, cost: { base: { stone: 300, iron: 80 } } }, { name: 'Metropolis', like: 7, hp: 240, base: 960, housing: 2400, zone: 10, store: 8, hits: 4, cost: { base: { stone: 450, iron: 150 } } }, { name: 'Megacity', like: 9, hp: 340, base: 1920, housing: 5760, zone: 12, store: 16, hits: 5, cost: { base: { stone: 850, iron: 350 } } }, { name: 'Megalopolis', like: 10.5, hp: 480, base: 3840, housing: 13440, zone: 14, store: 32, hits: 6, cost: { base: { stone: 1700, iron: 700 } } }, { name: 'Great city', like: 12.5, top: true, peak: 20000, hp: 800, base: 7680, housing: 40000, zone: 18, store: 64, hits: 7, perMW: 1.6541666666666666, cost: { base: { stone: 9000, iron: 4000, helium: 100 } } }] }",
   "about": "Cities. Every person lives in a city: a country's people are the sum of its cities' people (each settlement keeps its own count, b.pop). A city's level sets how many it houses: `base` homes that need no power, and up to `housing` with power. The homes past `base` fill with power: all of them on `mw` MW (on the other worlds at `perMW` people per MW), the spare power shared out evenly between the country's cities. Small cities run mostly without power, the biggest hold a quarter of their people without it. Losing power never downgrades a city: the people past its base homes leave over a few minutes (`shrink`). Every upgrade, on every world, also needs the power to run the bigger city, spare in its country (levelPower in economy.js); only a new Village needs none. `fuelSec`: a plant's fuel in stock counts spread over this many seconds. Bigger cities use power better: 8 people a MW in a Township, rising smoothly to 25 in an Ecumenopolis. Press Upgrade on a city's card to raise its level. A new city must be at least `spacing` tiles from every other city. Each city protects the land in its `zone`: while it has people, enemies can't claim that land. A healthy city gives defenders the full cityHp.defense bonus until none are left. Shells and missiles knock down a city's hit points, which shrinks its housing (down to at least `shellFloor` of it while it stands); at 0% it is destroyed, with everyone in it: see CFG.cityHp. `levels` are Earth's, `awayLevels` every other world's (levelsAt in economy.js picks). Earth's are one smooth curve: each holds about 66% more people than the one before and costs about 48% more goods, so goods per new home keep falling and the next upgrade is always the better deal than a second city, its power plants included. Change them together: `node tools/city-ladder/curve.js` checks them. Each city also stores goods: `store` x the per-city amounts in CFG.storage. `cost`: to upgrade to it, by world (see items.js). People above a country's housing die off slowly (`shrink` = share of the excess per second). `hp`: a city's hit points at that level when healthy. `hits`: how many missiles or mortar shells destroy it when healthy (weapons' perLevel). `capitalLevel`: a nation has a capital (a gold star on the map) only once one of its cities reaches this level on Earth (5: City), or one `like` it on another world."
  },
  {
   "key": "startResources",
   "value": "{ wood: 150, stone: 150, iron: 0 }",
   "about": "a cabin, a camp, a wood burner and the first upgrade (or one more settlement)"
  },
  {
   "key": "expeditionKit",
   "value": "{ wood: 40, stone: 40 }",
   "about": "An expedition takes the same share of its country's stockpile as of its people (the send %), and at least this much if home has it: enough for a cabin and a camp."
  },
  {
   "key": "vehicles",
   "value": "{ rail: { cargo: 30, people: 20 }, sea: { cargo: 5000, people: 500 }, rocket: { cargo: 2500, people: 15 } }",
   "about": "what one train / ship carries per trip. Goods and people ride the vehicle, so long routes deliver slower and later. a ship is slower than a train (9 vs 12 tiles/s) but holds far more: a whole boat's crew (500, as CFG.drive.maxCrew.boat) and goods in the same ratio, though it still brings only what the colonies down the line are short of or asked for. A supply shuttle (rocket) carries a whole nuclear plant's iron and uranium in one run, but only as often as its pad fuels it"
  },
  {
   "key": "supply",
   "value": "{ base: { wood: 100, stone: 100, iron: 30, uranium: 0, helium: 0 }, keep: 0.3, ice: { wood: 0, stone: 200, iron: 250, uranium: 0, helium: 0 }, nuke: 40, fusion: 10, crew: 40, iceCrew: 100, askPeople: 2, askPeopleMax: 2000, askTau: 150, usedTau: 90, busyMin: 40, orderKeep: 20 }",
   "about": "Smart shipments: each country wants `base` of each resource in stock (or `keep` x its storage, if that's more); an ice colony (polar ice, drills or a launch pad) wants `ice` on top. Trains and ships carry goods from countries with more than they want to the ones down the line that are short (see loadAt)."
  },
  {
   "key": "growthRate",
   "value": "0.06",
   "about": "people regrowth: growth/sec = rate * P * (1 - P/C) + base"
  },
  {
   "key": "growthBase",
   "value": "0.3",
   "about": "people regrowth: growth/sec = rate * P * (1 - P/C) + base"
  },
  {
   "key": "growthSupplies",
   "value": "{ homes: 550, reserve: 100, free: 0.4, cost: { wood: 0.45, stone: 0.22, iron: 0.1 } }",
   "about": "On Earth, new households in larger countries can draw on building supplies to settle faster."
  },
  {
   "key": "workshop",
   "value": "{ troops: 100, max: 100, rate: 0.25, toolRate: 0.1, bonus: 0.35, reserve: 100, cost: { wood: 12, stone: 6, iron: 5 } }",
   "about": ""
  },
  {
   "key": "industry",
   "value": "{ efficient: { peak: 800, yield: 1.5, cost: { wood: 120, stone: 100, iron: 80 } }, intensive: { peak: 3000, yield: 2.5, cost: { wood: 320, stone: 300, iron: 250 }, rigMW: 16, crew: 30 } }",
   "about": ""
  },
  {
   "key": "tileCost",
   "value": "{ grass: 0.5, desert: 1.5, mountain: 2.5, ice: 2.5 }",
   "about": "people spent per tile claimed, by biome ice is as hard to claim as mountains"
  },
  {
   "key": "pushWorkPerSec",
   "value": "budget => 4 + 3 * Math.sqrt(budget)",
   "about": "how fast a push claims land: \"work\" per second; a tile takes (cost / grass cost) work"
  },
  {
   "key": "fieldSupply",
   "value": "{ radius: 12, lossPerTile: 0.03, maxLoss: 1 }",
   "about": "On Earth, beyond the nearest occupied city's supply radius, an unsupported push loses extra troops."
  },
  {
   "key": "collectorReach",
   "value": "4",
   "about": "Collectors harvest the deposit tiles within `collectorReach` of them (their own country's land only). A tile is worked by its nearest collector, so two side by side share the same tiles: more of them on one deposit gives less each."
  },
  {
   "key": "roadMax",
   "value": "34",
   "about": "Roads: settlements in the same country join up by themselves, each to its nearest neighbours within `roadMax` tiles, along the grid with one or two right-angle turns, when such a route stays on that country's land. Trucks drive them. For show only."
  },
  {
   "key": "roadLinks",
   "value": "2",
   "about": "Roads: settlements in the same country join up by themselves, each to its nearest neighbours within `roadMax` tiles, along the grid with one or two right-angle turns, when such a route stays on that country's land. Trucks drive them. For show only."
  },
  {
   "key": "truckSpeed",
   "value": "5",
   "about": "Roads: settlements in the same country join up by themselves, each to its nearest neighbours within `roadMax` tiles, along the grid with one or two right-angle turns, when such a route stays on that country's land. Trucks drive them. For show only."
  },
  {
   "key": "storage",
   "value": "{ wood: { base: 100, city: 300 }, stone: { base: 100, city: 300 }, iron: { base: 1300, city: 100 }, uranium: { base: 20, city: 20 }, helium: { base: 10, city: 10 } }",
   "about": "Every resource can only be stockpiled so far, and cities hold the stock: a country stores `base` plus `city` x each of its cities' `store` (Village 1, Town 2, City 4 ... Ecumenopolis 80), plus what a launch pad's depot holds. Wood and stone are generous (enough for a long building spree); iron is tighter, because it is what war runs on, but its base is big, so even a small country can save the 2,000 iron of a nuclear plant by the time it unlocks (1,500 people: a City, two Towns and a Village store 1,300 + 100 x 9 = 2,200), while big empires' stores grow little faster than they did."
  },
  {
   "key": "prodPerTile",
   "value": "{ forest: 0.075, stone: 0.09, iron: 0.075, uranium: 0.02, helium: 0.005 }",
   "about": "stone a bit richer: it's in almost everything // per owned, connected deposit tile, per second"
  },
  {
   "key": "weapons",
   "value": "{ shell: { name: 'Mortar shell', range: 22, reload: 2.5, radius: 1.5, damage: 999, weaponHits: 1, kill: 0.05, perLevel: true, speed: 9, minDur: 1.4, arc: 0.6, cost: { base: { iron: 5 } } }, missile: { name: 'Missile', range: 110, reload: 10, radius: 3.4, damage: 999, kill: 0.05, perLevel: true, speed: 14, minDur: 3.5, arc: 0.35, cost: { base: { wood: 10, iron: 60 }, moon: { iron: 70 } } }, nuke: { name: 'Nuclear bomb', range: 220, reload: 45, radius: 16, shape: 1, wipe: true, noIntercept: true, speed: 16, minDur: 6, arc: 0.35, cost: { base: { iron: 200, uranium: 20 } } }, fusion: { name: 'Fusion blast', radius: 90, wipe: true, noIntercept: true, noBlame: true, shape: 1 }, meltdown: { name: 'Nuclear plant or silo blast', radius: 16, wipe: true, noIntercept: true, shape: 1 } }",
   "about": "what the weapons fire. One entry each, in items.js"
  },
  {
   "key": "rocket",
   "value": "{ iron: 100, ironReserve: 20, tank: 400, load: { wood: 1000, stone: 1000, iron: 1000 }, landV: 5, glide: { h: 6, drag: { base: 0.05 } }, flight: { mu: 1080000, atm: 120, scaleH: 35, drag: 0.008, dry: 1, wet: 3, ve: 300, thrust: 24, turn: 1.8, throttleRate: 0.8, sphere: 12, entryH: 60, entrySink: 0.15, lift: 0.85, sink: 0.6, airBrake: 14, land: { v: 3, vh: 3, close: 2 } }, cruise: { hop: 30, near: 60, above: 40, out: 1.25 } }",
   "about": "Rockets: a launch pad with no rocket builds one at once for `iron`, as soon as the country has that much on top of `ironReserve` (kept back so your mortars keep firing). Then the ice drills on the pad's pipe network pump fuel into its `tank`: drill.fuel a second each on full power, shared by the network's pads filling at once. Fuel is never a country stock: it's only ever in a rocket. With no rocket to fill on its network, a drill waits."
  },
  {
   "key": "warship",
   "value": "{ dockR: 3, dockSnap: 12, heReserve: 0.5, intercept: { reach: { missile: 200, nuke: 300 }, speed: 40, min: { missile: 5, nuke: 7 }, max: 9 }, build: 60, cost: { iron: 15000, stone: 6000, uranium: 400 }, tank: 150, refuel: 2.5, size: 8.5, hit: { r: { missile: 25, nuke: 60 }, nukeBlast: 16, damage: { missile: 1, nuke: 1 } }, flight: { dry: 3, wet: 1, ve: 6500, thrust: 24, turn: 1.5, airBrake: 40, sink: 1.5, land: { v: 4, vh: 4 } }, auto: { helium: 0.3333333333333333, slowest: 3, least: 8 }, laser: { reserve: 0.05, sweep: 14, sweepBurns: 80, step: 2, every: 0.5, fuel: 1.2, heatUp: 12, cool: 7, reset: 0.35, flush: 0.5, beam: { focus: 300, R: 4, spread: 0.012, ground: 2000, ship: 0.25, rocket: 1, min: 0.12, strong: 0.6, max: 6000 } }, blastR: 90 }",
   "about": "The fusion warship, built at a star dock (see stepDocks). `build`: seconds it takes on full power; `cost`: what it takes in all, paid a slice at a time as it goes up (it waits while the dock's country is short of any of it). `tank`: helium-3 it holds, filled from the country's stock at `refuel` a second, only while it sits on its dock (2.5 with a 150 tank: empty to full in a minute). `size`: how long it is, in tiles. `flight`: how it flies, over the rocket's (CFG.rocket.flight): heavier when empty, its fuel a smaller share of it, and a fusion drive that throws it out far faster, so a full tank lasts ve x wet / thrust = 270 s at full throttle and is worth ve x ln(4/3) = 1870 tiles/s: the Moon to low Earth orbit takes about half of it. Its hull takes a harder landing than a rocket's (`land`), and it can set down on water. heReserve: seconds of a fusion plant's full burn the dock leaves in its country for each plant there (0.5 s: just enough that the plants keep running while the tank fills; otherwise the ship starts fuelling as soon as it's built) intercept: a silo's shot at a warship in flight. It reaches a ship up to `reach` tiles from the silo (by weapon: far enough for low orbit over a silo near the rim, which is past 120 up), flies `speed` tiles a second and takes `min` to `max` seconds: time enough for its pilot, warned, to burn off course."
  },
  {
   "key": "power",
   "value": "{ burnerWood: 0.25, charcoalWood: 6, rigMult: 3, nukeUranium: 0.05, fusionHelium: 0.04 }",
   "about": "uranium a nuclear plant burns a second at full output"
  },
  {
   "key": "charcoalSmoke",
   "value": "{ length: 46, rise: 0.35, life: 8, soot: 120 }",
   "about": "A charcoal power plant's smoke (drawing only: change freely). `length`: how far downwind it runs, in tiles; it climbs `rise` of that before it levels off, and each puff takes `life` seconds per 10 tiles of it. `soot`: seconds of work until the ground round it is fully black (it clears as slowly when the plant stops). Try lengths live with ?smoke."
  },
  {
   "key": "hp",
   "value": "{ other: 2, turret: [8, 20, 40], airdef: 8, repairSec: 15 }",
   "about": "weapons: range in tiles, reload in seconds, blast radius in tiles, flight speed (tiles a second across the ground), the shortest flight in seconds, and how high the arc is (its top, as a share of the distance; see flight()). A blast damages the buildings in it (`damage` hits each). It doesn't kill people on open land. A hit on a settlement kills `kill` (a share) of the people living there, and takes 1 / the city's level of its health (`perLevel`), so a city falls to its level's `hits` missiles or mortar shells. A city at 60% houses 60% of its housing (and stores 60%, and draws power for 60%); everyone above that dies at once. The hit that takes it to 0% destroys it, and everyone still living there dies (a country left with no settlement then dies too: see checkEliminations). A nuclear bomb wipes a city out at once. A city hit in the last `underFire` seconds doesn't regrow its people or its hit points. hp: hits any other building can take before it is destroyed. Damage repairs itself, one hit every `repairSec`. hits a building takes before it falls (a turret by level). Shells count for more on weapons: WEAPONS.shell.weaponHits"
  },
  {
   "key": "underFire",
   "value": "25",
   "about": ""
  },
  {
   "key": "cityHp",
   "value": "{ regrow: 0.2, defense: 0.5, capture: 0.35, salvage: 0.25 }",
   "about": "city hit points: `regrow` = share of full health a city gets back per minute once it's no longer under fire, so a big city mends more hit points a minute than a small one, and any city takes the same time to mend (0 = never: a damaged city stays damaged; 0.2 = 5 minutes from 0% to 100%; 0.1 = 10 minutes) defense scales with remaining HP. Occupation caps HP at capture and only salvage of the stock survives."
  },
  {
   "key": "airDefense",
   "value": "{ range: 14, reload: 2, cost: { iron: 4 } }",
   "about": "air defense: shoots down an incoming shell or missile whose target is within `range` of it, if loaded and paid for"
  },
  {
   "key": "turret",
   "value": "{ iron: 0.15, hold: 0.5, mortarPast: 2, levels: [{ name: 'Gun turret', pct: 0.5, kills: 500, slow: 25, range: 14 }, { name: 'Heavy turret', pct: 0.65, kills: 1500, slow: 40, range: 20, iron: 0.05, size: 1.25, unlock: 800, cost: { iron: 750 } }, { name: 'Fortress turret', pct: 0.8, kills: 5000, slow: 60, range: 26, stops: true, ironSec: 10, size: 1.5, unlock: 1500, cost: { iron: 1000, uranium: 10 } }] }",
   "about": "gun turret: fires at the front of an enemy push (any ground it took in its last step, or its marker) within `range` tiles, one push at a time, killing `pct` of that push's soldiers a second, and at least `kills` a second (so it holds off a big push as well as a small one), paying `iron` per soldier. Ground within reach of an enemy turret takes attackers `slow` x as long to take (the strongest turret in reach counts), so they stay under fire. A turret is upgraded in place: levels 2 and 3 cost `cost` and need `unlock` people in your empire. A level's own `iron` (per soldier) goes before the one for all. `stops`: while its country has iron, no one takes its owner's land in reach at all, by a push of any size, by settling there or by cutting it off (see fortHolds); it pays `ironSec` a second while it fires, whatever it kills. `size`: how much bigger than a Gun turret it is drawn. Mortars reach a turret from `mortarPast` tiles outside its ring, however wide the ring is."
  },
  {
   "key": "mortarReserve",
   "value": "20",
   "about": "your mortars fire by themselves, but not below this much iron"
  },
  {
   "key": "spaceShot",
   "value": "{ climb: 30, accel: 30, cruise: 90, burnForever: false, maxSpeed: 300, life: 1200, reach: { missile: 4, nuke: 9 } }",
   "about": "Shots out of the world: a silo whose range ring crosses the rim of your world can fire through that stretch of rim (its launch window) out into space. Over the map it climbs at `climb` tiles a second; past the rim its engine burns at `accel` until it's going `cruise`, then it coasts in a straight line, forever (gone after `life` seconds). `burnForever`: the engine never stops; it keeps speeding up, to `maxSpeed`. It hits what it meets: the Moon (a Moon tile you aim at, it flies to where that spot will be), rockets, warships, other worlds. `reach`: how close it has to pass to something flying to hit it."
  },
  {
   "key": "bridge",
   "value": "{ stone: 8, grow: 1, maxLen: 50 }",
   "about": "Bridges: tile k of water a bridge crosses costs `stone` + `grow` x (k - 1) stone, so a bridge of L tiles costs stone x L + grow x L(L-1)/2: 10 tiles = 125, 20 = 350, 30 = 675, 50 = 1625. At most `maxLen` tiles of water."
  },
  {
   "key": "wall",
   "value": "{ stone: 10, hits: 5, maxLen: 60 }",
   "about": "Walls: `stone` for every tile, at most `maxLen` new tiles at a time. `hits` missiles on one spot open a gap (damage never mends); a nuclear bomb takes every wall in its blast; mortars do nothing."
  },
  {
   "key": "trainSpeed",
   "value": "12",
   "about": ""
  },
  {
   "key": "shipSpeed",
   "value": "9",
   "about": ""
  },
  {
   "key": "expeditionSpeed",
   "value": "18",
   "about": "tiles per second (autopilot only: the playtest bot's expeditions)"
  },
  {
   "key": "drive",
   "value": "{ truck: { accel: 26, drag: { grass: 2.4, desert: 3.4, mountain: 6.5, ice: 6.5 } }, boat: { accel: 9, drag: 0.9 }, minCrew: 10, maxCrew: { truck: 120, boat: 500, rocket: 1000 }, landReach: 2 }",
   "about": "Expeditions: a truck over land, a boat over water. They find their own way (travel.js). Speed = accel / drag of whatever is underneath (tiles per second)."
  },
  {
   "key": "outpostRadius",
   "value": "5",
   "about": "land claimed on arrival"
  },
  {
   "key": "settleGap",
   "value": "4",
   "about": "tiles between a new colony's station (or port), where the vehicle stopped, and its town"
  },
  {
   "key": "joinReach",
   "value": "8",
   "about": "a new station (port) this close to one of yours that's on a rail line (sea lane) joins that line; a launch pad, that shuttle route"
  },
  {
   "key": "orderMax",
   "value": "5000",
   "about": "the most of one good a country can have on order at once (see addOrder)"
  },
  {
   "key": "routeReach",
   "value": "40",
   "about": "a colony's first station or port joins its vehicle's route if it is within this many tiles of it"
  },
  {
   "key": "railReach",
   "value": "150",
   "about": "a colony with no line home and no truck road left: its new station lays track to your nearest station this close"
  },
  {
   "key": "railPerTile",
   "value": "{ stone: 1 }",
   "about": "what that new track costs, per tile"
  },
  {
   "key": "sun",
   "value": "{ radius: 12, distance: 18, year: 720 }",
   "about": "(the Moon's settings are its sheet, in world-sheets.js) the sun: the disk circles it once a \"year\". The game stays centred on the disk, so normally the sun appears to circle you; lock onto the sun to see your world going around it instead."
  },
  {
   "key": "planets",
   "value": "{ zeus: { name: 'Zeus', size: 5, orbit: 3.2, spin: 40, start: [31, 7] }, poseidon: { name: 'Poseidon', size: 3.8, orbit: 5, spin: 50, start: [32, 7] }, seedWorld: { orbit: 7.5 } }",
   "about": "the outer planets (size = x your world's radius, orbit = x your world's distance from the sun, spin = seconds per turn). Years follow Kepler's law: farther out = slower."
  },
  {
   "key": "tickHz",
   "value": "20",
   "about": ""
  },
  {
   "key": "zoomMin",
   "value": "0.0001",
   "about": "all the way in: close enough to watch the workers swing"
  },
  {
   "key": "zoomMax",
   "value": "160",
   "about": "all the way in: close enough to watch the workers swing"
  },
  {
   "key": "startZoom",
   "value": "14",
   "about": "all the way in: close enough to watch the workers swing"
  },
  {
   "key": "detailZoom",
   "value": "10",
   "about": ">= this: full sprites"
  },
  {
   "key": "cityZoom",
   "value": "5",
   "about": "< this: map view (city icons + deposit markers)"
  }
 ],
 "painting": "let ctx; const W = 1, owner = [], game = { time: 1 }, toScreen = () => [ctx.canvas.width / 2, ctx.canvas.height / 2 + 12];\nconst shipState = () => 'ready', shipUnit = () => 4;\nconst clamp = (v, a, b) => (v < a ? a : v > b ? b : v);\nfunction hash2(x, y, s) {\n  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 982451653);\n  h = Math.imul(h ^ (h >>> 13), 1274126177);\n  h ^= h >>> 16;\n  return (h >>> 0) / 4294967296;\n}\nconst NUKE = { W: 172, H: 90, ox: 86, oy: 80, px: 1.5 / 32, dry: 0.64 };   // body canvas, its ground centre in it, tiles per body pixel (dry: that much smaller on a world without a sea, so its pixels are as fine as the houses')\nfunction nukeSign(R, cx, cy, r, yellow = '#f5c93c', dark = '#23291b') {\n  for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {\n    const d = Math.hypot(x, y), a = (Math.atan2(y, x) * 180 / Math.PI + 360) % 120;\n    if (d > r + 1.3) continue;\n    R(cx + x, cy + y, 1, 1, d > r + 0.35 || d < r * 0.17 + 0.2 || d > r * 0.4 && d < r * 0.88 && Math.abs(a - 90) < 31 ? dark : yellow);\n  }\n}\nconst CRATE = { x: -67, y: -8, r: 6 };\nfunction paintNukeCrate(R) {\n  for (let y = -10; y <= 7; y++) R(-83 - (y + 10) * 0.15, y, 40, 1, y >= 5 ? '#454b52' : y === -10 ? '#a3aab1' : '#7c838a');\n  for (let x = -76; x <= -48; x += 9) R(x, 4, 4, 1, '#c9a43a');\n  const l = -80, w = 26, T = -17, B = 2, EDGE = '#2b3038';\n  R(l + 2, B, w + 2, 2, 'rgba(16,20,26,0.35)');\n  for (let k = 0; k <= 5; k++) { R(l + k * 0.7, T - k, w - k * 1.4, 1, EDGE); if (k < 5) R(l + k * 0.7 + 1, T - k, w - k * 1.4 - 2, 1, k === 4 ? '#dfe4e8' : '#aeb7bf'); }   // its lid, at a slant\n  R(l, T, w, B - T, EDGE); R(l + 1, T + 1, w - 2, B - T - 2, '#8d97a1');\n  for (let x = l + 6; x < l + w - 5; x += 3) R(x, T + 3, 1, B - T - 6, '#7a848e');                             // pressed ribs\n  R(l + 1, T + 1, w - 2, 2, '#c3cad1'); R(l + 1, B - 3, w - 2, 2, '#66707a');\n  R(l + 1, T + 1, 3, B - T - 2, '#c3cad1'); R(l + 4, T + 3, 1, B - T - 6, EDGE); R(l + w - 4, T + 1, 3, B - T - 2, '#66707a'); R(l + w - 5, T + 3, 1, B - T - 6, EDGE);\n  for (const x of [l + 2, l + w - 3]) for (const y of [T + 2, B - 3]) R(x, y, 1, 1, EDGE);                      // bolts\n  nukeSign(R, CRATE.x, CRATE.y, CRATE.r, '#1d242a', '#4c5a4a');\n}\nconst MOON_RTG = (() => {\n  const T = -72, B = -35, rC = 7, rF = 20, slant = 0.26;\n  const fins = [0, 180, 45, 135, 90].map(deg => {\n    const a = deg * Math.PI / 180, front = deg === 90, c = front ? 0 : Math.cos(a), n = Math.sin(a), x = front ? [-1, 1] : [rC * c, rF * c];\n    return { c, n: deg % 180 ? n : 0, x0: Math.round(Math.min(...x)), x1: Math.round(Math.max(...x)) };\n  });\n  const ends = (f, x) => {\n    const u = f.c ? clamp((x + 0.5 - rC * f.c) / ((rF - rC) * f.c), 0, 1) : 0.5, o = f.n * (f.c ? rC + (rF - rC) * u : rF) * slant, cut = f.c && u > 0.86 ? 1 : 0;\n    return [Math.round(T + 5 + o + cut), Math.round(B - 3 + o - cut), u];\n  };\n  const cells = [];\n  let run = null;\n  const flush = () => {\n    if (!run) return;\n    const n = Math.max(3, Math.round((run.b - run.t) / 5)), h = (run.b - run.t) / n;\n    for (let r = 0; r < n; r++) {\n      const y0 = Math.round(run.t + r * h), y1 = Math.round(run.t + (r + 1) * h);\n      cells.push([run.x, y0, run.w, y1 - y0, run.far + run.u * 0.72 + Math.abs(r - (n - 1) / 2) / n * 0.15, run.u * 2]);\n    }\n    run = null;\n  };\n  for (let x = -rF; x < rF; x++) {\n    const f = fins.filter(q => x >= q.x0 && x < q.x1).pop();\n    if (!f || !f.n && Math.abs(x + 0.5) < rC || f.c && x === (f.c > 0 ? f.x1 - 1 : f.x0)) { flush(); continue; }   // (the can, or a fin's rim: they stay cold)\n    const [t, b, u] = ends(f, x), key = [fins.indexOf(f), Math.floor(u * 5), t, b].join();\n    if (run && run.key === key) { run.w++; continue; }\n    flush();\n    run = { key, x, w: 1, t, b, u, far: !f.c ? -0.3 : !f.n ? 0.36 : f.c < 0 ? 0 : 0.14 };\n  }\n  flush();\n  return { T, B, rC, rF, slant, fins, ends, cells,\n    heat: ['#ffd873', '#ffc258', '#ffab42', '#ff9433', '#fb7f2b', '#f06d27', '#e25e25', '#d25324', '#c04a24', '#ac4224', '#983b24'] };   // the hottest first\n})();\nconst FUS = { cy: -40, rOut: 33, rIn: 25, tip: 20, emit: [-90, 30, 150] };   // tip: how near the middle the emitters' nozzles reach   // the ring's centre (body pixels), radii, laser spots (degrees)\nfunction paintNukeBody() {\n  const c = document.createElement('canvas'); c.width = NUKE.W; c.height = NUKE.H;\n  const g = c.getContext('2d');\n  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x) + NUKE.ox, Math.round(y) + NUKE.oy, Math.round(w), Math.round(h)); };\n  const span = (l, r, y, col) => { l = Math.round(l); r = Math.round(r); if (r > l) R(l, y, r - l, 1, col); };\n  // one scanline across a round shape: dark edges, lit on the left, shaded on the right\n  const row = (cx, y, hw, cols) => {\n    const l = Math.round(cx - hw), r = Math.round(cx + hw), w = r - l;\n    if (w <= 0) return;\n    R(l, y, w, 1, cols[3]);\n    if (w <= 2) return;\n    R(l + 1, y, w - 2, 1, cols[1]);\n    R(l + 1, y, Math.max(1, Math.round((w - 2) * 0.28)), 1, cols[0]);\n    const b = Math.max(1, Math.round((w - 2) * 0.3)); R(r - 1 - b, y, b, 1, cols[2]);\n  };\n  const oval = (cx, cy, rx, ry, col) => {\n    for (let dy = -ry; dy <= ry; dy++) { const hw = rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.5)) ** 2)); span(cx - hw, cx + hw, cy + dy, col); }\n  };\n  const SHADOW = 'rgba(16,20,26,0.32)';\n  paintNukeCrate(R);\n  // the concrete pad, seen at a slant: a lit back edge, a dark front edge, painted lines\n  for (let y = -16; y <= 7; y++) { const hw = 44 + (y + 16) * 0.35; span(-hw, hw, y, y >= 5 ? '#454b52' : y === -16 ? '#a3aab1' : '#7c838a'); }\n  for (let x = -40; x <= 36; x += 9) R(x, 2, 4, 1, '#c9a43a');\n  // a cooling tower: a waisted shell, open legs at its foot, weathered bands and a dark mouth up top\n  const tower = (cx, by, h, wb, wt, ww) => {\n    const hwAt = t => t < 0.72 ? ww + (wb - ww) * ((0.72 - t) / 0.72) ** 2 : ww + (wt - ww) * ((t - 0.72) / 0.28) ** 2;\n    oval(cx + 7, by, wb + 3, 3, SHADOW);\n    for (let r = 0; r <= h; r++) row(cx, by - r, hwAt(r / h), ['#f1f3f5', '#d5dade', '#9ba4ad', '#59626b']);\n    for (const t of [0.8, 0.86]) row(cx, by - Math.round(h * t), hwAt(t), ['#d3d8dd', '#b7bec5', '#868f98', '#59626b']);\n    span(cx - wb, cx + wb, by - 2, '#3a4047'); span(cx - wb, cx + wb, by - 1, '#3a4047'); span(cx - wb, cx + wb, by, '#3a4047');\n    for (let x = cx - wb + 2; x < cx + wb - 2; x += 4) R(x, by - 2, 2, 3, '#8a939c');\n    oval(cx, by - h, wt, 2, '#59626b'); oval(cx, by - h, wt - 1.5, 1, '#262b31');\n  };\n  tower(-8, -6, 50, 15, 10, 9);                    // the back tower\n  // the vent stack, red and white, behind the reactor\n  R(42, -3, 8, 3, '#5f666d');\n  for (let y = -66; y < -2; y++) { const red = Math.floor(-y / 6) % 2 === 0; R(44, y, 4, 1, red ? '#c8453a' : '#e9ecef'); R(47, y, 1, 1, red ? '#8e2c24' : '#a9b0b7'); }\n  R(43, -68, 6, 2, '#3b424a');\n  tower(-32, 2, 54, 16, 11, 10);                   // the front tower\n  // the turbine hall: a long shed with a row of lit windows and two big fans in its wall\n  oval(4, 5, 19, 2, SHADOW);\n  R(-16, -11, 30, 16, '#3a4450'); R(-15, -10, 28, 15, '#7d8b9a'); R(-15, -10, 28, 2, '#97a5b3'); R(9, -10, 4, 15, '#64717f');\n  for (let x = -13; x < 8; x += 4) R(x, -7, 2, 2, '#ffd977');\n  R(-17, -13, 32, 3, '#4c5664'); R(-17, -13, 32, 1, '#6a7584');\n  for (const fx of [-9, 1]) { oval(fx, 0, 4, 4, '#5a6573'); oval(fx, 0, 3, 3, '#1d232a'); }\n  R(13, -6, 3, 3, '#59626b');                      // the steam line from the reactor\n  // the reactor: a round building under a dome, a glowing band round it (lit in the animation), a door\n  oval(34, 5, 17, 3, SHADOW);\n  for (let y = 0; y <= 18; y++) row(28, 5 - y, 14, ['#eef1f4', '#c9cfd5', '#929ba4', '#545d66']);\n  for (let dy = 1; dy <= 12; dy++) row(28, -13 - dy, 14 * Math.sqrt(Math.max(0, 1 - (dy / 12.5) ** 2)), ['#ffffff', '#e2e7eb', '#aab3bb', '#545d66']);\n  R(15, -8, 27, 2, '#2c5b63');\n  R(25, 0, 6, 5, '#353c44'); R(26, 1, 4, 4, '#4a525b');\n  oval(28, -4, 1, 1, '#f2c14e');\n  return c;\n}\nfunction paintMoonNukeBody(tint = [1, 1, 1]) {\n  const c = document.createElement('canvas'); c.width = NUKE.W; c.height = NUKE.H;\n  const g = c.getContext('2d');\n  const dust = col => {                            // the warm greys are dust (as in tools/aries_sprites.py)\n    const q = col[0] === '#' && [1, 3, 5].map(k => parseInt(col.slice(k, k + 2), 16));\n    return q && q[0] >= q[1] && q[1] >= q[2] && q[0] - q[2] >= 4 && q[0] - q[2] <= 30 ? `rgb(${q.map((v, k) => v * tint[k])})` : col;\n  };\n  const R = (x, y, w, h, col) => { g.fillStyle = dust(col); g.fillRect(Math.round(x) + NUKE.ox, Math.round(y) + NUKE.oy, Math.round(w), Math.round(h)); };\n  const span = (l, r, y, col) => { l = Math.round(l); r = Math.round(r); if (r > l) R(l, y, r - l, 1, col); };\n  const oval = (cx, cy, rx, ry, col) => {\n    for (let dy = -ry; dy <= ry; dy++) { const hw = rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.5)) ** 2)); span(cx - hw, cx + hw, cy + dy, col); }\n  };\n  // the crate's army green, sun-bleached, and rubbed with this world's dust\n  const worn = (col, k = 0.62) => { const q = [1, 3, 5].map(j => parseInt(col.slice(j, j + 2), 16)), m = (q[0] + q[1] + q[2]) / 3; return `rgb(${q.map((v, j) => Math.round((v + (m - v) * 0.4) * (1 + (tint[j] - 1) * k)))})`; };\n  const LIT = worn('#a9b292'), MID = worn('#7f8a6a'), SHADE = worn('#59624a'), EDGE = '#262a22', LID = worn('#919c7a');\n  // the ground it stands on: a thin skirt of dust, thinning out into the plain with no edge to it\n  for (let k = 0; k < 900; k++) {\n    const a = hash2(k, 1, 7) * 6.283, d = Math.pow(hash2(k, 2, 7), 0.7), x = Math.cos(a) * d * 54, y = 2 + Math.sin(a) * d * 9;\n    g.globalAlpha = 0.6 * (1 - d) ** 0.8; R(x, y, hash2(k, 3, 7) < 0.3 ? 2 : 1, 1, ['#b3ada2', '#a8a297', '#8a857c'][k % 3]);\n  }\n  g.globalAlpha = 1;\n  // the crate, from x -29 to 29: its lid seen at a slant, its front of planks in a heavy frame with bolted corners\n  const x0 = -29, x1 = 29, top = -28, bot = 6, deep = 10, w = x1 - x0, h = bot - top;\n  oval(5, bot, w / 2 + 4, 3, 'rgba(16,20,26,0.32)');\n  for (let k = 0; k <= deep; k++) {\n    const s = k * 0.7;\n    span(x0 + s, x1 - s, top - k, EDGE);\n    if (k < deep) span(x0 + s + 1, x1 - s - 1, top - k, k === deep - 1 ? LIT : LID);\n  }\n  R(x0, top, w, h, EDGE); R(x0 + 1, top + 1, w - 2, h - 2, MID);\n  for (let x = x0 + 12; x < x1 - 4; x += 8) { R(x, top + 4, 1, h - 8, EDGE); R(x + 1, top + 4, 1, h - 8, LIT); }\n  for (const [y, col] of [[top + 1, LIT], [bot - 5, MID]]) { R(x0 + 1, y, w - 2, 4, col); R(x0 + 1, y + 3, w - 2, 1, SHADE); }\n  R(x0 + 1, top + 4, w - 2, 1, EDGE); R(x0 + 1, bot - 6, w - 2, 1, EDGE);\n  for (const left of [true, false]) {\n    const x = left ? x0 + 1 : x1 - 6;\n    R(x, top + 1, 5, h - 2, left ? LIT : SHADE); R(left ? x + 5 : x - 1, top + 5, 1, h - 10, EDGE);\n    for (const y of [top + 2, bot - 4]) R(x + 1, y, 2, 2, EDGE);\n  }\n  for (let k = 2; k < deep; k += 3) R(x0 + k * 0.7 + 2, top - k, w - 1.4 * k - 4, 1, SHADE);\n  // the hatch, and the RTG in it: the back fins, the can with its cap, then the fins towards you\n  oval(0, -33, 12, 3, EDGE); oval(0, -34, 10, 2, '#11151a');\n  const { T, B, rC, slant, fins, ends } = MOON_RTG, RIM = '#262b32';\n  const can = () => {\n    for (let x = -rC; x < rC; x++) {\n      const k = (x + 0.5) / rC, y = Math.sqrt(1 - k * k) * rC * slant;\n      R(x, T - y, 1, B - T + 2 * y + 1, RIM);\n      if (x > -rC && x < rC - 1) R(x, T - y + 1, 1, B - T + 2 * y - 1, k < -0.35 ? '#5b646e' : k > 0.4 ? '#2f363e' : '#454d57');\n    }\n    oval(0, T, rC - 1, 2, '#5b646e'); oval(0, T, rC / 2, 1, '#2f363e'); R(-1, T - 4, 2, 4, RIM); R(-2, T - 5, 4, 2, '#454d57');\n  };\n  for (const [j, f] of fins.entries()) {\n    if (j === 2) can();\n    const col = f.c < 0 ? (f.n ? '#f4f6f7' : '#d3d9dd') : f.n ? '#d3d9dd' : '#a4adb5';\n    for (let x = f.x0; x < f.x1; x++) {\n      const [t, b] = ends(f, x), rim = f.c && x === (f.c > 0 ? f.x1 - 1 : f.x0);\n      R(x, t - 1, 1, b - t + 2, RIM);\n      R(x, t, 1, b - t, rim ? (f.c < 0 ? '#f4f6f7' : '#a4adb5') : !f.c && x < 0 ? '#f4f6f7' : col);\n    }\n    const [t, b] = ends(f, f.c < 0 ? f.x0 : f.x1 - 1);\n    R(f.c < 0 ? f.x0 - 1 : f.x1, t + 1, 1, b - t - 2, RIM);\n    if (!f.c) R(f.x0 - 1, t + 1, 1, b - t - 2, RIM);\n  }\n  // the nuclear sign, a painted plate\n  nukeSign(R, 0, -14, 6, worn('#e8bf48', 0.35), EDGE);\n  // what gives its size away: a door in a lit frame, a ladder to the lid, rows of small windows\n  R(-22, -2, 5, 7, EDGE); R(-21, -1, 3, 6, '#ffd98a'); R(-21, 1, 3, 4, '#5b5136');\n  for (let y = top - 1; y < 4; y += 2) R(17, y, 3, 1, '#c9ccc8'); R(16, top - 2, 1, 32, EDGE); R(20, top - 2, 1, 32, EDGE);\n  for (const x of [-21, -17, -13, 10, 23]) for (const y of [-19, -13]) if (x < 20 || y > -19) R(x, y, 2, 1, hash2(x, y, 5) < 0.75 ? '#ffd98a' : '#4a4d3c');\n  for (let x = x0 + 9; x < x1 - 8; x += 4) if (Math.abs(x) > 12) R(x, top - 11, 1, 3, EDGE); R(x0 + 8, top - 11, 12, 1, EDGE); R(x1 - 20, top - 11, 12, 1, EDGE);   // a rail along the back of the lid\n  // the dust banked against its foot: low, fine, lit from the left, thinning to nothing at its ends\n  for (let x = -45; x < 45; x++) {\n    const far = Math.abs(x + 2), over = Math.max(0, far - 28) / 16, h = (far < 28 ? 2.5 + 3 * (far / 28) ** 3 : 5.5 * Math.max(0, 1 - over) ** 1.6) + hash2(x, 3, 5) * 1.2;\n    for (let j = 0; j < h; j++) {\n      g.globalAlpha = far < 28 ? 1 : clamp(1.1 - over, 0, 1);\n      R(x, 6 - j, 1, 1, j > h - 1.6 ? '#c9c4ba' : hash2(x, j, 9) < 0.2 ? '#8a857c' : x < 4 ? '#b3ada2' : '#a19b90');\n    }\n  }\n  g.globalAlpha = 1;\n  return c;\n}\nfunction paintFusionBody() {\n  const c = document.createElement('canvas'); c.width = NUKE.W; c.height = NUKE.H;\n  const g = c.getContext('2d');\n  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x) + NUKE.ox, Math.round(y) + NUKE.oy, Math.round(w), Math.round(h)); };\n  // the platform: a broad graphite base, a white plinth stepped up on it, cyan light strips along their fronts\n  g.fillStyle = 'rgba(16,20,26,0.32)'; g.beginPath(); g.ellipse(NUKE.ox + 3, NUKE.oy + 6, 52, 3, 0, 0, Math.PI * 2); g.fill();\n  for (let y = -14; y < 8; y++) { const hw = 54 + (y + 14) * 0.15; R(-hw, y, hw * 2, 1, y >= 5 ? '#262c35' : y === -14 ? '#6b7684' : '#3e4652'); }\n  R(-54, 4, 108, 1, '#2a6f96');\n  for (let y = -12; y < 3; y++) { const hw = 40 + (y + 12) * 0.1; R(-hw, y, hw * 2, 1, y >= 0 ? '#9aa4ad' : y === -12 ? '#ffffff' : '#d9dde2'); }\n  R(-40, 0, 80, 1, '#2a6f96');\n  for (let x = -36; x < 38; x += 12) R(x, -11, 1, 11, '#b3bac2');                 // plinth panel seams\n  // the wings: white modular halls either side, a dark glass band of windows, capacitor banks on their roofs\n  for (const side of [-1, 1]) {\n    const x0 = side < 0 ? -52 : 30, x1 = x0 + 22;\n    R(x0, -24, 22, 14, '#1d2228'); R(x0 + 1, -23, 20, 13, '#e2e7eb'); R(x0 + 1, -23, 20, 1, '#ffffff');\n    R(side < 0 ? x0 + 1 : x1 - 4, -23, 3, 13, '#aab3bb');                           // its shaded end\n    R(x0 + 2, -19, 18, 4, '#173848'); for (let x = x0 + 3; x < x1 - 2; x += 3) R(x, -19, 1, 4, '#2b4f63');\n    R(x0 + 2, -19, 18, 1, '#3f7f9c');\n    for (let k = 0; k < 3; k++) {                                                    // capacitor drums\n      const cx = x0 + 4 + k * 6;\n      R(cx - 1, -33, 5, 9, '#1d2228'); R(cx, -32, 3, 8, '#c9d0d6'); R(cx, -32, 1, 8, '#eef1f4');\n      R(cx, -30, 3, 1, '#2a6f96'); R(cx, -27, 3, 1, '#2a6f96');\n    }\n  }\n  // the cradle: two sleek graphite arms rising from the plinth to hold the ring's lower flanks, a cyan seam in each\n  for (const side of [-1, 1]) for (let i = 0; i <= 26; i++) {\n    const f = i / 26, x = side * (30 - f * 9 - Math.sin(f * Math.PI) * 3), y = -11 - f * 16, w = 5 - f * 1.5;\n    R(x - w / 2, y, w, 2, '#1d2228'); R(x - w / 2 + 1, y, w - 2, 2, side < 0 ? '#6b7684' : '#454e5b');\n    R(Math.round(x), y, 1, 2, '#2a6f96');\n  }\n  // the pedestal under the ring: a tapered column with the power conduit running up its face into the ring\n  for (let y = -12; y < 0; y++) { const hw = 7 - (y + 12) * -0.12; R(-hw, y, hw * 2 + 1, 1, '#1d2228'); R(-hw + 1, y, hw * 2 - 1, 1, y < -10 ? '#ffffff' : '#c9cfd5'); }\n  R(0, -12, 1, 12, '#2a6f96');\n  // the entrance: glass doors in the plinth's face, lit\n  R(-5, -6, 4, 6, '#1d2228'); R(-4, -5, 2, 5, '#7fd3ee'); R(2, -6, 4, 6, '#1d2228'); R(3, -5, 2, 5, '#7fd3ee');\n  // the ring: a magnet ring. A glowing containment track round its inner face (lit live), white armour panels\n  // lit from the top left with dark seams between them, twelve gold superconducting coils wrapped round it, and a\n  // graphite outer rim with vents\n  const { cy, rOut, rIn } = FUS;\n  for (let y = -rOut; y <= rOut; y++) for (let x = -rOut; x <= rOut; x++) {\n    const d = Math.hypot(x, y);\n    if (d < rIn || d > rOut) continue;\n    const a = Math.atan2(y, x), light = -(x + y) / (d * 1.414), k = light > 0.55 ? 0 : light > -0.1 ? 1 : light > -0.6 ? 2 : 3;\n    const u = ((a + Math.PI) / (Math.PI * 2) * 12) % 1;               // where it is between two coils, 0..1\n    const tu = ((a + Math.PI) / (Math.PI * 2) * 36) % 1;               // and between two armour seams\n    let col;\n    if (d > rOut - 1 || d < rIn + 0.6) col = '#1d2228';                                        // outline\n    else if (d < rIn + 1.8) col = '#173848';                                                    // the containment track\n    else if (d < rIn + 2.6 || (d > rOut - 3 && d < rOut - 2.2)) col = '#2b3038';               // trim lines\n    else if (d >= rOut - 2.2) col = tu < 0.12 ? '#1d2228' : ['#6b7684', '#4c5560', '#3a4250', '#2b3038'][k];   // graphite rim, vents\n    else if (u < 0.22) col = ['#f7dd8a', '#f2c14e', '#c98f2a', '#8a6420'][k];                // a coil\n    else if (u < 0.26 || u > 0.97) col = '#2b3038';                                              // the coil's edges\n    else if (tu < 0.08) col = ['#a9b3bf', '#8a95a3', '#6b7684', '#4c5560'][k];                // armour seams\n    else col = ['#ffffff', '#e2e7eb', '#aab3bb', '#7f8892'][k];                                 // armour\n    R(x, cy + y, 1, 1, col);\n  }\n  // the three laser emitters: sleek graphite pods set through the ring, pointing at the middle. Finned heat sinks out\n  // the back, a gold clamp collar where they pass the ring, panel seams, and a dark focusing nozzle at the tip\n  // (its lens, charge ring and status light are drawn live in drawFusion)\n  for (const deg of FUS.emit) {\n    const a = deg * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);\n    const lightSide = Math.sign(dy - dx) || 1;     // which flank faces the light (top left)\n    const r0 = FUS.tip, r1 = rOut + 9;\n    for (let py = -rOut - 12; py <= rOut + 12; py++) for (let px = -rOut - 12; px <= rOut + 12; px++) {\n      const r = px * dx + py * dy, w = -px * dy + py * dx;   // along the pod (out from the middle) and across it\n      if (r < r0 || r > r1) continue;\n      const hw = r < rIn + 1 ? 1.1 + (r - r0) * 0.45 : r <= rOut + 4 ? 3.3 : 4.4;\n      if (Math.abs(w) > hw) continue;\n      let col;\n      if (Math.abs(w) > hw - 0.9) col = '#1d2228';                                   // its outline\n      else if (r < rIn - 1) col = '#2b3038';                                           // the nozzle\n      else if (r > rOut + 4) col = Math.floor(r) % 2 ? '#3a4450' : '#7c8796';         // heat-sink fins\n      else if (r >= rOut - 0.5 && r <= rOut + 1.5) col = w * lightSide < 0 ? '#f2c14e' : '#c98f2a';   // clamp collar\n      else if (Math.abs(w) < 0.6) col = '#6a1c1c';                                     // the energy channel down its spine\n      else if (Math.abs(r - (rIn + 5)) < 0.5 || Math.abs(r - (rOut - 3)) < 0.5) col = '#8a95a3';      // panel seams\n      else col = w * lightSide < -1 ? '#6b7684' : w * lightSide > 1 ? '#2a3039' : '#454e5b';       // graphite armour\n      R(px, cy + py, 1, 1, col);\n    }\n  }\n  return c;\n}\nconst WARSHIP = (() => {\n  const O = '#2a1f1a', NOZ = '#8b93a3', CY = '#5adcff', TAU = Math.PI * 2;\n  const LW = 124, LH = 64, OX = 62, OY = 32;      // the low-res canvas, and where the ship's middle (the reactor) sits in it\n  const GUN = { hull: '#2b2f38', hi: '#3d434f', seam: '#14161b' }, TRIM = '#ff8a2a', EMIT = ['#d8261e', '#ff7a60'];\n  const RCS = [[-33, -13, -1], [-33, 13, 1], [28, -11, -1], [28, 11, 1]];   // the four steering jets: x, y, which way they blow\n  let cv = null, g = null;\n  const st = w => { g.lineWidth = w || 2; g.strokeStyle = O; g.lineJoin = 'round'; g.lineCap = 'round'; };\n  const pg = (p, f, noOut) => {\n    g.beginPath(); g.moveTo(p[0], p[1]);\n    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);\n    g.closePath(); if (!noOut) { st(); g.stroke(); } g.fillStyle = f; g.fill();\n  };\n  const ln = (x1, y1, x2, y2, c, w) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineWidth = w || 1.4; g.strokeStyle = c; g.lineCap = 'round'; g.stroke(); };\n  const circ = (x, y, r, f, out) => { g.beginPath(); g.arc(x, y, r, 0, TAU); if (out) { st(); g.stroke(); } g.fillStyle = f; g.fill(); };\n  const loop = (x, y, r, c, w) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.lineWidth = w; g.strokeStyle = c; g.stroke(); };\n  const box = (x, y, w, h, f) => { g.beginPath(); g.rect(x, y, w, h); st(); g.stroke(); g.fillStyle = f; g.fill(); };\n  const glow = (x, y, r, c0, c1) => { const gr = g.createRadialGradient(x, y, 0.5, x, y, r); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };\n  const mirror = p => p.map((v, i) => (i % 2 ? -v : v));\n  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };\n  function flame(x, y, len, t, k, thick) {\n    const f = len * (0.8 + 0.25 * Math.sin(t * 28 + k * 2.3) + 0.15 * Math.random());\n    g.fillStyle = 'rgba(90,220,255,.35)'; g.beginPath(); g.ellipse(x - f / 2, y, f / 2 + 1, thick + 1, 0, 0, TAU); g.fill();\n    g.fillStyle = CY; g.beginPath(); g.ellipse(x - f * 0.4, y, f * 0.4, thick * 0.65, 0, 0, TAU); g.fill();\n    g.fillStyle = '#e6fbff'; g.beginPath(); g.ellipse(x - f * 0.18, y, f * 0.2, thick * 0.35, 0, 0, TAU); g.fill();\n  }\n  function thruster(x, y, t, k, thr) {\n    if (thr > 0) flame(x - 5, y, 12 * (0.45 + 0.55 * thr), t, k, 3);\n    pg([x, y - 2, x - 5, y - 4, x - 5, y + 4, x, y + 2], NOZ);\n  }\n  function rcs(x, y, dir, on, t) {\n    if (on) {\n      const L = 4 + 2 * Math.sin(t * 40) + Math.random();\n      g.fillStyle = 'rgba(90,220,255,.45)'; g.beginPath(); g.ellipse(x, y + dir * (2 + L / 2), 1.8, L / 2 + 1, 0, 0, TAU); g.fill();\n      g.fillStyle = '#dff9ff'; g.beginPath(); g.ellipse(x, y + dir * (1.5 + L / 3), 0.9, L / 3, 0, 0, TAU); g.fill();\n    }\n    g.fillStyle = O; g.fillRect(x - 1.6, y - 1.6 + dir * 0.6, 3.2, 3.2); g.fillStyle = '#7f8aa0'; g.fillRect(x - 1, y - 1 + dir * 0.6, 2, 2);\n  }\n  // the Armoured Ring: thick gunmetal plates with molten orange showing through the gaps, three blades turning round\n  // a little sun. Cold (not yet lit) it is dark.\n  function reactor(cx, cy, R, t, f, h, lit) {\n    circ(cx, cy, R + 0.6, O);\n    loop(cx, cy, R - 1.8, lit ? `rgba(255,${(120 + 60 * h) | 0},40,${0.75 + 0.25 * h})` : '#3a2a22', 3.6);\n    for (let i = 0; i < 8; i++) {\n      const a0 = i * TAU / 8 + 0.09, a1 = (i + 1) * TAU / 8 - 0.09;\n      g.beginPath(); g.arc(cx, cy, R, a0, a1); g.arc(cx, cy, R - 3.6, a1, a0, true); g.closePath();\n      g.fillStyle = i % 2 ? '#3d434f' : '#343a45'; g.fill();\n      const am = (a0 + a1) / 2; circ(cx + Math.cos(am) * (R - 1.8), cy + Math.sin(am) * (R - 1.8), 0.55, '#6b7382');\n    }\n    circ(cx, cy, R - 3.6, '#120c0a');\n    if (lit) glow(cx, cy, R - 3.6, `rgba(255,110,40,${0.5 + 0.4 * h})`, 'rgba(255,60,20,0)');\n    const sp = lit ? 0.6 * t * (1 + h * 2) : 0.4;\n    for (let i = 0; i < 3; i++) {\n      const a = sp + i * TAU / 3;\n      pg([cx + Math.cos(a - 0.3) * 3, cy + Math.sin(a - 0.3) * 3, cx + Math.cos(a) * (R - 4.4), cy + Math.sin(a) * (R - 4.4),\n        cx + Math.cos(a + 0.3) * 3, cy + Math.sin(a + 0.3) * 3], lit ? '#ff6a2a' : '#4a3a30', true);\n    }\n    const p = lit ? 1 + 0.15 * Math.sin(t * 9) + (f ? 0.25 : 0) : 0.8;\n    circ(cx, cy, 4 * p, lit ? '#ff5a1f' : '#3a302a'); circ(cx, cy, 2 * p, lit ? '#ffe0a0' : '#4a4038');\n  }\n  // the laser head: a ball joint, an arm, and two prongs round the red emitter. It swivels to aim (a: radians).\n  function head(px, py, a, t, fire, s) {\n    g.save(); g.translate(px, py); g.rotate(a);\n    circ(0, 0, 4.2 * s / 1.8, '#2f3440', true); circ(0, 0, 1.6 * s / 1.8, '#4a5672');\n    box(0, -2 * s / 1.8, 7 * s, 4 * s / 1.8, '#2f3440');\n    for (const k of [-1, 1]) {\n      pg([1 * s, 0, 4.5 * s, 5.2 * s * k, 10.5 * s, 4 * s * k, 11 * s, 2.6 * s * k, 5.5 * s, 3.4 * s * k, 3 * s, 0.8 * s * k], '#2f3440');\n      ln(5 * s, 4.4 * s * k, 10 * s, 3.4 * s * k, TRIM, 0.9);\n    }\n    if (fire) { g.fillStyle = rgba(EMIT[0], 0.45); g.beginPath(); g.arc(7.5 * s, 0, 4 * s, 0, TAU); g.fill(); }\n    circ(7.5 * s, 0, 2.1 * s, fire ? EMIT[1] : EMIT[0], true);\n    circ(7.1 * s, -0.6 * s, 0.7 * s, '#ffffff');\n    if (fire) for (let i = 0; i < 6; i++) {\n      const aa = (i - 2.5) * 0.5;\n      if (Math.random() < 0.7) ln(7.5 * s + Math.cos(aa) * 3.6 * s, Math.sin(aa) * 3.6 * s, 7.5 * s + Math.cos(aa) * 5.2 * s, Math.sin(aa) * 5.2 * s, EMIT[0], 1.4);\n    }\n    g.restore();\n  }\n  function hull(o) {\n    const t = o.t || 0, f = !!o.fire, h = o.heat || 0, lit = o.lit !== false, thr = o.thrust || 0;\n    thruster(-40, -5, t, 0, thr); thruster(-40, 5, t, 1, thr);\n    for (const p of [[-28, -12, -36, -24, -22, -24, -14, -12], [19, -10, 26, -18, 31, -17, 29, -10]]) { pg(p, GUN.hull); pg(mirror(p), GUN.hull); }\n    ln(-35, -23, -23, -23, TRIM, 1); ln(-35, 23, -23, 23, TRIM, 1);\n    ln(26, -17, 30, -16.4, TRIM, 0.9); ln(26, 17, 30, 16.4, TRIM, 0.9);\n    pg([-40, -8, -36, -13, -16, -13, -13, -8, -13, 8, -16, 13, -36, 13, -40, 8], GUN.hull);\n    pg([-36, -13, -16, -13, -14, -9, -38, -9], GUN.hi, true);\n    ln(-30, -13, -30, 13, GUN.seam, 0.9); ln(-22, -13, -22, 13, GUN.seam, 0.9);\n    ln(-36, 4, -18, 4, rgba(TRIM, lit ? 0.6 + 0.3 * Math.sin(t * 5) : 0.25), 1.2);\n    ln(-13, 0, -3, 0, O, 3.5); ln(15, 0, 17, 0, O, 3.5);\n    reactor(0, 0, 15, t, f, h, lit);\n    pg([16, -7, 19, -11, 30, -11, 33, -6, 33, 6, 30, 11, 19, 11, 16, 7], GUN.hull);\n    pg([19, -11, 30, -11, 32, -7, 17, -7], GUN.hi, true);\n    ln(24, -11, 24, 11, GUN.seam, 0.9);\n    circ(28.5, 0, 1.1, rgba(TRIM, lit ? 0.5 + 0.4 * h : 0.2));\n    for (const [x, y, dir] of RCS) rcs(x, y, dir, !!o.turn && ((o.turn > 0) === ((x > 0) === (dir < 0))), t);\n    head(35, 0, o.aim || 0, t, f, 1.9);\n  }\n  function paint(o) {\n    if (!cv) { cv = document.createElement('canvas'); cv.width = LW; cv.height = LH; g = cv.getContext('2d'); }\n    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, LW, LH); g.translate(OX, OY);\n    const built = o.built ?? 1;\n    if (built >= 1) { hull(o); return cv; }\n    const cut = -46 + 104 * built;               // it goes up from the engines forward\n    g.save(); g.beginPath(); g.rect(-OX, -OY, cut + OX, LH); g.clip(); hull({ ...o, lit: false, thrust: 0, turn: 0 }); g.restore();\n    g.save(); g.globalAlpha = 0.2; g.beginPath(); g.rect(cut, -OY, LW, LH); g.clip(); hull({ ...o, lit: false, thrust: 0, turn: 0 }); g.restore();\n    if (o.working) {                               // the welding line, sparking\n      g.fillStyle = 'rgba(255,230,170,0.85)'; g.fillRect(cut - 0.5, -15, 1, 30);\n      for (let i = 0; i < 5; i++) {\n        const y = -14 + Math.random() * 28, a = Math.random() * TAU, l = 1 + Math.random() * 3;\n        ln(cut, y, cut + Math.cos(a) * l, y + Math.sin(a) * l, Math.random() < 0.5 ? '#ffd23f' : '#fff4d0', 0.8);\n      }\n    }\n    return cv;\n  }\n  // put a painted ship on the screen: its middle at (sx, sy), turned to ang, `u` screen pixels a unit\n  function stamp(c, sx, sy, ang, u) {\n    ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang); ctx.scale(u, u);\n    ctx.imageSmoothingEnabled = false; ctx.drawImage(c, -OX, -OY); ctx.restore();\n  }\n  return { paint, stamp, LEN: 101, PIV: [35, 0], TIP: 35 + 7.5 * 1.9 };\n})();\nfunction drawDock(b, z) {\n  const S = CFG.warship, [sx, sy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5), t = game.time, k = b.ship, st = shipState(b);\n  const u = shipUnit(z), dw = 112 * u, dh = 50 * u, lw = Math.max(1, 1.2 * u);\n  const rect = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };\n  ctx.save(); ctx.translate(sx, sy);\n  ctx.fillStyle = 'rgba(0,0,0,0.3)'; rect(-dw / 2 + 4 * u, -dh / 2 + 5 * u, dw, dh, 5 * u); ctx.fill();   // its shadow\n  ctx.fillStyle = '#767c87'; ctx.strokeStyle = '#2a2e36'; ctx.lineWidth = lw; rect(-dw / 2, -dh / 2, dw, dh, 5 * u); ctx.fill(); ctx.stroke();\n  ctx.fillStyle = '#5c626d'; rect(-dw / 2 + 6 * u, -dh / 2 + 8 * u, dw - 12 * u, dh - 16 * u, 3 * u); ctx.fill();   // the bay\n  ctx.strokeStyle = '#686e79'; ctx.lineWidth = Math.max(1, 0.8 * u);\n  for (let x = -dw / 2 + 14 * u; x < dw / 2 - 8 * u; x += 12 * u) { ctx.beginPath(); ctx.moveTo(x, -dh / 2 + 8 * u); ctx.lineTo(x, dh / 2 - 8 * u); ctx.stroke(); }\n  // hazard stripes at both ends of the bay\n  ctx.save(); rect(-dw / 2 + 6 * u, -dh / 2 + 8 * u, dw - 12 * u, dh - 16 * u, 3 * u); ctx.clip();\n  ctx.fillStyle = 'rgba(255,138,42,0.55)';\n  for (const end of [-1, 1]) for (let j = -6; j < 6; j++) {\n    const bx = end * (dw / 2 - 9 * u), by = j * 6 * u;\n    ctx.beginPath(); ctx.moveTo(bx - 3 * u, by); ctx.lineTo(bx + 3 * u, by + 3 * u); ctx.lineTo(bx + 3 * u, by + 6 * u); ctx.lineTo(bx - 3 * u, by + 3 * u); ctx.fill();\n  }\n  ctx.restore();\n  // chasing orange lights down both long edges (faster while it builds or fuels)\n  const n = 14, run = st === 'building' || st === 'fuelling' ? 9 : 3;\n  for (let j = 0; j < n; j++) {\n    const on = ((j - t * run) % n + n) % n < 2.2, lx = -dw / 2 + (j + 0.5) * dw / n;\n    for (const ly of [-dh / 2 + 4 * u, dh / 2 - 4 * u]) {\n      ctx.fillStyle = on ? '#ffb347' : 'rgba(255,138,42,0.35)';\n      ctx.beginPath(); ctx.arc(lx, ly, (on ? 1.6 : 1.1) * u, 0, Math.PI * 2); ctx.fill();\n      if (on) { ctx.fillStyle = 'rgba(255,160,60,0.25)'; ctx.beginPath(); ctx.arc(lx, ly, 3.6 * u, 0, Math.PI * 2); ctx.fill(); }\n    }\n  }\n  // the cradle clamps: out from both long edges to the hull\n  ctx.fillStyle = '#4a505c'; ctx.strokeStyle = '#2a2e36'; ctx.lineWidth = lw;\n  for (const cx of [-26, 24]) for (const side of [-1, 1]) {\n    const y0 = side * (dh / 2 - 7 * u), y1 = side * (cx < 0 ? 13 : 11) * u;\n    ctx.beginPath(); ctx.rect(cx * u - 2.5 * u, Math.min(y0, y1), 5 * u, Math.abs(y1 - y0)); ctx.fill(); ctx.stroke();\n  }\n  // the control tower, at the back corner\n  ctx.fillStyle = '#3d434f'; rect(-dw / 2 - 2 * u, -dh / 2 - 9 * u, 16 * u, 14 * u, 2 * u); ctx.fill(); ctx.stroke();\n  ctx.fillStyle = `rgba(90,220,255,${0.6 + 0.3 * Math.sin(t * 2)})`; ctx.fillRect(-dw / 2 + 1 * u, -dh / 2 - 6 * u, 10 * u, 3 * u);\n  if (k) {                                         // the warship on its cradle\n    const img = WARSHIP.paint({ t, built: k.built, working: st === 'building' && !b.paused && !b.stall, lit: k.built >= 1,\n      heat: st === 'fuelling' && b.useHe > 0 ? 0.35 : 0.1, aim: k.built >= 1 ? 0.3 * Math.sin(t * 0.45) : 0 });\n    ctx.fillStyle = 'rgba(10,12,18,0.4)'; ctx.beginPath(); ctx.ellipse(3 * u, 4 * u, 44 * u, 17 * u, 0, 0, Math.PI * 2); ctx.fill();   // its shadow on the bay\n    WARSHIP.stamp(img, 0, 0, 0, u);\n  }\n  ctx.restore();\n  // under the deck: what it's doing\n  if (!owner[b.i]) return;\n  const by = sy + dh / 2 + 4, w = dw * 0.55, h = Math.max(3, z * 0.16);\n  const txt = b.paused ? 'Paused' : st === 'none' ? 'No warship' : st === 'building' ? (b.stall ? `Waiting for ${b.stall === 'power' ? 'power' : b.stall}` : `Building ${Math.floor(k.built * 100)}%`)\n    : st === 'fuelling' ? (b.stall === 'helium' ? 'Waiting for helium-3' : b.stall === 'reserve' ? 'Saving helium-3 for power' : `Helium-3 ${Math.floor(k.fuel / S.tank * 100)}%`) : 'Warship ready';\n  if (z < CFG.detailZoom) return;                  // (further out, the base's name sits here: the card says what it's doing)\n  if (k && st !== 'ready') {\n    const f = st === 'building' ? k.built : k.fuel / S.tank;\n    ctx.fillStyle = 'rgba(20,26,37,0.85)'; ctx.fillRect(sx - w / 2 - 1, by - 1, w + 2, h + 2);\n    ctx.fillStyle = b.paused ? '#8a9198' : st === 'building' ? '#ff8a2a' : '#c9d0e0'; ctx.fillRect(sx - w / 2, by, w * f, h);\n  }\n  ctx.font = `700 ${Math.round(clamp(z * 0.5, 10, 14))}px 'Segoe UI', Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';\n  const ty = k && st !== 'ready' ? by + h + 3 : by;\n  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,6,12,0.85)'; ctx.strokeText(txt, sx, ty);\n  ctx.fillStyle = b.paused || b.stall ? '#e8a77f' : st === 'ready' ? '#ffb347' : '#e8edf2'; ctx.fillText(txt, sx, ty);\n}\nreturn {\n  nuclear: paintNukeBody, moonNuclear: paintMoonNukeBody, fusion: paintFusionBody,\n  warship: () => WARSHIP.paint({ t: 1, lit: true, thrust: 0.6, heat: 0.3 }),\n  warshipHalf: () => WARSHIP.paint({ t: 1, built: 0.5, working: true }),\n  dock: () => { const c = document.createElement('canvas'); c.width = 500; c.height = 270; ctx = c.getContext('2d'); drawDock({ i: 0, ship: { built: 1 } }, 1); return c; },\n};",
 "paintCfg": {
  "warship": {
   "dockR": 3,
   "dockSnap": 12,
   "heReserve": 0.5,
   "intercept": {
    "reach": {
     "missile": 200,
     "nuke": 300
    },
    "speed": 40,
    "min": {
     "missile": 5,
     "nuke": 7
    },
    "max": 9
   },
   "build": 60,
   "cost": {
    "iron": 15000,
    "stone": 6000,
    "uranium": 400
   },
   "tank": 150,
   "refuel": 2.5,
   "size": 8.5,
   "hit": {
    "r": {
     "missile": 25,
     "nuke": 60
    },
    "nukeBlast": 16,
    "damage": {
     "missile": 1,
     "nuke": 1
    }
   },
   "flight": {
    "dry": 3,
    "wet": 1,
    "ve": 6500,
    "thrust": 24,
    "turn": 1.5,
    "airBrake": 40,
    "sink": 1.5,
    "land": {
     "v": 4,
     "vh": 4
    }
   },
   "auto": {
    "helium": 0.3333333333333333,
    "slowest": 3,
    "least": 8
   },
   "laser": {
    "reserve": 0.05,
    "sweep": 14,
    "sweepBurns": 80,
    "step": 2,
    "every": 0.5,
    "fuel": 1.2,
    "heatUp": 12,
    "cool": 7,
    "reset": 0.35,
    "flush": 0.5,
    "beam": {
     "focus": 300,
     "R": 4,
     "spread": 0.012,
     "ground": 2000,
     "ship": 0.25,
     "rocket": 1,
     "min": 0.12,
     "strong": 0.6,
     "max": 6000
    }
   },
   "blastR": 90
  }
 }
};
