// The classifier's serialized grid is P(class 1). Class 0 is vermillion;
// class 1 is blue, in both the opening and the interactive model.
// Dark tabs use lighter versions of the same two hues so they stay readable.
const palettes = {
  light: { classes: [[213, 94, 0], [0, 114, 178]], base: [255, 255, 255], tint: .15 },
  dark: { classes: [[255, 138, 76], [86, 172, 235]], base: [17, 22, 30], tint: .24 },
  board: { classes: [[246, 160, 107], [124, 192, 238]], base: [30, 43, 37], tint: .22 },
};

export const classColors = palettes.light.classes.map(channels => [...channels]);
export const classInk = classColors.map(channels => 'rgb(' + channels.join(',') + ')');
let current = palettes.light;

export function setClassTheme(name) {
  current = palettes[name] ?? palettes.light;
  current.classes.forEach((channels, index) => {
    classColors[index].splice(0, 3, ...channels);
    classInk[index] = 'rgb(' + channels.join(',') + ')';
  });
}

export function plotBase() {
  return 'rgb(' + current.base.join(',') + ')';
}

export function classTint(probability) {
  const channels = classColors[probability >= 128 ? 1 : 0];
  return channels.map((channel, index) => Math.round(current.base[index] + (channel - current.base[index]) * current.tint));
}
