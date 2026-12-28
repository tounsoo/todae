type Weight = 400 | 500 | 700;

export type OgFont = { name: string; data: ArrayBuffer; weight: Weight; style: 'normal' };

async function googleFont(family: string, weight: Weight, text: string): Promise<OgFont> {
  const css = await fetch(
    `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@${weight}&text=${encodeURIComponent(text)}`,
  ).then((response) => {
    if (!response.ok) throw new Error(`Google Fonts answered ${response.status} for ${family} ${weight}`);
    return response.text();
  });
  const url = /src: url\((.+?)\) format\('(?:opentype|truetype)'\)/.exec(css)?.[1];
  if (!url) throw new Error(`No TrueType file for ${family} ${weight}`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Google Fonts answered ${response.status} for the ${family} ${weight} file`);
  return { name: family, data: await response.arrayBuffer(), weight, style: 'normal' };
}

export async function ogFonts(text: string): Promise<OgFont[]> {
  const unique = [...new Set(text)].join('');
  return Promise.all([
    googleFont('Geist', 500, unique),
    googleFont('Geist', 700, unique),
    googleFont('Noto Sans KR', 500, unique),
    googleFont('Noto Sans KR', 700, unique),
    googleFont('Geist Mono', 400, unique),
  ]);
}
