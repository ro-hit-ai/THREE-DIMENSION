// What is drawn in draw and guess (docs/GAMES.md): things nearly everyone knows and can draw.
export const WORDS = `apple, airplane, passport, anchor, backpack, balloon, banana, bicycle, bird, boat, book, bridge, bus, butterfly, cactus, cake, camel, camera, candle, car, carrot, castle, cat, chair, cloud, clock, coconut, computer, cow, crab, crown, cricket bat, cup, diamond, laptop, dog, dolphin, door, suitcase, drum, duck, ear, egg, elephant, envelope, eye, feather, fire, fish, flag, flower, football, fork, frog, skyscraper, giraffe, glasses, grapes, guitar, hammer, hand, hat, headphones, heart, helicopter, horse, house, ice cream, sunset, island, jellyfish, key, kite, ladder, lamp, leaf, lemon, lighthouse, lightning, lion, mango, map, medal, monkey, moon, mountain, mouse, mushroom, nose, octopus, owl, paintbrush, panda, parrot, pencil, penguin, phone, piano, pineapple, pizza, pumpkin, rabbit, rainbow, ring, robot, rocket, sandwich, scissors, shark, sheep, shoe, skateboard, wine glass, snake, high heels, motorbike, spider, spoon, star, strawberry, sun, sunflower, swing, sword, table, taxi, sunglasses, telescope, tent, tiger, credit card, train, treasure, tree, trophy, turtle, umbrella, violin, volcano, watch, watermelon, whale, wheel, window, zebra`.split(', ');

const plain = (t) => String(t ?? '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N} ]/gu, '').replace(/^\s*(an?|the|its|it is|is it)\s+(an?\s+|the\s+)?/, '').replace(/\s+/g, '');
const one = (t) => (t.length > 3 ? t.replace(/(?<=[^s])s$/, '') : t); // more than one of it is as good
function apart(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; }
  return row[b.length];
}
/** 'right', 'close' (a letter wrong) or 'no'. */
export function judge(guess, word) {
  const g = one(plain(guess)), w = one(plain(word)); if (!g) return 'no';
  return g === w ? 'right' : w.length > 3 && apart(g, w) === 1 ? 'close' : 'no';
}
/** Three words that have not been drawn yet. */
export function pickThree(used = new Set(), random = Math.random) {
  const left = WORDS.filter((w) => !used.has(w)), from = left.length >= 3 ? left : [...WORDS], out = [];
  while (out.length < 3) out.push(from.splice(Math.floor(random() * from.length), 1)[0]);
  return out;
}
