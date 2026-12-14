// Render cv/resume.html and cv/cv.html to PDFs in files/. Needs Playwright with Chromium:
//   node tools/build_cv.cjs
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');

const root = resolve(__dirname, '..');
const name = 'Mirla Irías Carbajal';
const footer = `<div style="width:100%;font:8pt Arial,sans-serif;color:#444;text-align:right;padding:0 0.6in">${name} | Page <span class="pageNumber"></span></div>`;
(async () => {
const browser = await chromium.launch();
for (const [source, output, numbered] of [
  ['cv/resume.html', 'files/Mirla_Irias_Carbajal_Resume.pdf', false],
  ['cv/cv.html', 'files/Mirla_Irias_Carbajal_CV.pdf', true],
]) {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(resolve(root, source)).href);
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({
    path: resolve(root, output), format: 'Letter', preferCSSPageSize: true,
    displayHeaderFooter: numbered, headerTemplate: '<span></span>', footerTemplate: numbered ? footer : '<span></span>',
  });
  console.log('wrote', output);
}
await browser.close();
})();
