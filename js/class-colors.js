// The classifier's serialized grid is P(class 1). Class 0 is vermillion;
// class 1 is blue, in both the opening and the interactive model.
export const classColors = [[213, 94, 0], [0, 114, 178]];

export function classTint(probability) {
  return classColors[probability >= 128 ? 1 : 0].map(channel => Math.round(255 + (channel - 255) * .15));
}

export const classInk = classColors.map(channels => 'rgb(' + channels.join(',') + ')');
