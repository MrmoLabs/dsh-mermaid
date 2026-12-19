// Build first, then run with Playwright's Chromium or a supplied executable.
// npm run check:browser -- [--smoke] [playwright-module] [browser-executable]
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { apply, RUNTIME_PREFIX, runtimeUrl } from '../lib/index.js';
import { normalizeRenderConfig } from '../src/render-config.js';

const args = process.argv.slice(2);
const smokeCases = args[0] === '--smoke' ? new Set([
  'issue1InvalidSource', 'issues4And7Titlebar', 'issue6TooltipOverflow', 'issues8And10ExportAndDraft',
  'issue9Original', 'issue12Original', 'issue13ResponsiveToolbar', 'issue13ExportMenuFallback', 'codeRetryExport',
  'palette-base-typography', 'palette-base-node-fill',
  'diamondAndZenUml', 'touchCanvas', 'runtimeChunkRetry',
  'disposingStalledCardReleasesQueue', 'legacyReplacementReleasesStalledDraw', 'renderingUsesOriginalPositionsAndTypes', 'recoversComplexLabelsWithoutChangingSource',
  'offCenterZoomKeepsSvgCoordinate', 'draftSurvivesRemountAndSettingsApply', 'fullscreenRetainsZoomAndBoundsAtResize',
  'draftRetentionAcrossSourceChanges',
  'keyboardExportAndOptionalDiagnosticSource', 'zenUmlDarkPaletteAndExport',
  'rejectsInvalidSvgGeometry', 'preservesQuotesInPureSvgLabels', 'reportsMissingSeriesAndParserLocations',
  'recoversAdditionalFlowchartShapesAndEdges',
  'recoversLiteralRectangleLabels',
  'reportsInvalidGanttTaskEnds', 'emptyPieAndJourney', 'untaggedDiagramLeavesOrdinaryCodeAlone', 'diagramLayoutOverrides',
  'diagramHeaderAliasesAndC4Case',
  'flowchartSizingCompatibility', 'scopedThemeBackgrounds',
]) : null;
const [playwrightModule, executablePath] = smokeCases ? args.slice(1) : args;
const { chromium } = await import(playwrightModule ? pathToFileURL(resolve(playwrightModule)).href : 'playwright-core');
const routes = new Map();
const cleanups = [];
apply({
  effect(callback) { cleanups.push(callback()); },
  webServer: { register(route) { routes.set(route.path, route); return () => routes.delete(route.path); } },
}, {});

const basic = 'flowchart LR\nA-->B';
const legacyElk = 'flowchart-elk LR\nA-->B';
const unfinished = 'flowchart LR\nA-->';
const mixed = 'flowchart LR\nA[选中"节点"]-->B[Select(node)]';
const complexLabels = [
  'flowchart LR',
  'A[Wait (5s); then retry] -->|f(g(x))| B{Target "ready" (x(y))?}',
  'B --> C{{Check(input)?}} --> D(Review (confirm(x)))',
].join('\n');
const quoteLabel = 'flowchart LR\nA[He said "hello"] --> B["Make &quot; literal"]';
const quoteSources = [
  '---\nconfig:\n  htmlLabels: false\n---\n' + quoteLabel,
  '%%{init: {"htmlLabels": false}}%% ' + quoteLabel,
];
const invalidSankey = 'sankey-beta\nSource,Target,4\nSource,Other,invalid';
const invalidGantt = '---\ntitle: Schedule\n---\ngantt\n%% Task below\ndateFormat YYYY-MM-DD\nTask :a, 2026-11-20, qwerty';
const validGantt = [
  'gantt',
  'dateFormat DD/MM/YYYY',
  'Same day :a, 20/11/2026, 20/11/2026',
  'Deadline :milestone, b, after a, 0d',
  'Marker :vert, c, 20/11/2026,',
  'Wait :d, 19/11/2026, until b',
  'Finish :1.5h',
].join('\n');
const extendedLabelPairs = [
  ['subgraph Group[Review (Phase [1])]', 'subgraph Group["Review (Phase [1])"]'],
  ['A[(Store (nested [1]))]', 'A[("Store (nested [1])")]'],
  ['B[/Read (job)/]', 'B[/"Read (job)"/]'],
  ['C[\\Write (job)\\]', 'C[\\"Write (job)"\\]'],
  ['D[[Call (sub [2])]]', 'D[["Call (sub [2])"]]'],
  ['E>Hint (look)]', 'E>"Hint (look)"]'],
  ['end', 'end'],
  ['A --x|f(g(x))| B', 'A --x|"f(g(x))"| B'],
  ['B --o|Next (x)| C', 'B --o|"Next (x)"| C'],
  ['C o--o|Round (y)| D', 'C o--o|"Round (y)"| D'],
  ['D -..->|Dash (z)| E', 'D -..->|"Dash (z)"| E'],
  ['E e1@o--o|Tracked (z)| A', 'E e1@o--o|"Tracked (z)"| A'],
  ['F[He said "hello] --> A', 'F["He said #quot;hello"] --> A'],
  ['classDef styleGroup fill:#abc,stroke:#234', 'classDef styleGroup fill:#abc,stroke:#234'],
];
const extendedLabelSources = [0, 1].map((column) => ['flowchart LR', ...extendedLabelPairs.map((pair) => pair[column])].join('\n'));
const literalLabels = [
  'Run (RPC', 'Run RPC)', '(RPC) handler', 'Run (x) | fallback', 'Cost (x < 2)',
  'Wait (5s)\nthen retry', 'Wait (5s) %% done', 'Load C:\\work (local)', 'Run \x60cmd\x60 (local)',
];
const literalLabelSources = literalLabels.map((label) => 'flowchart LR\nA[' + label + '] --> B');
literalLabelSources.push('---\nconfig:\n  htmlLabels: false\n---\nflowchart LR\nA[Cost (x < 2) | Compare] --> B');
const issueFixture = async (number) => (await readFile(new URL(`./fixtures/issue-${number}.mmd`, import.meta.url), 'utf8')).replaceAll('\r\n', '\n');
const [issue8, issue9, issue12] = await Promise.all([8, 9, 12].map(issueFixture));
const issue1 = 'this is not a diagram';
const wide = `flowchart LR\n${Array.from({ length: 18 }, (_, n) => `N${n}[Node ${n + 1}]`).join(' --> ')}`;
const journey = 'journey\n title A long project title\n section Plan\n First step: 5: Alex\n Second step: 3: Alex';
const codeBlock = (source) => `<pre><code class="language-mermaid">${source.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</code></pre>`;
const flowchartSizingSources = [
  'flowchart LR\nA[接收] --> B[检查] --> C[完成]',
  'flowchart LR\nA[分析任务输入和用户配置，并把需要人工确认的结果写入待处理清单] --> B[完成]',
];
const scopedThemeSamples = {
  light: [
    ['---\nconfig:\n  flowchart:\n    theme: dark\n---\n' + basic, '#000'],
    ['%%{init: {"flowchart":{"theme":"base"},"themeVariables":{"darkMode":true}}}%%\n' + basic, '#000'],
    ['---\nconfig:\n  class:\n    theme: neo-dark\n---\nclassDiagram\nAnimal <|-- Dog', '#000'],
    [basic, '#fff'],
  ],
  dark: [
    ['---\nconfig:\n  theme: dark\n  flowchart:\n    theme: default\n---\n' + basic, '#fff'],
    ['---\nconfig:\n  usecase:\n    theme: default\n---\nusecase-beta\nactor Reader\nReader --> Borrow', '#fff'],
    [basic, '#000'],
  ],
};
const fixtures = {
  '/retry': codeBlock(basic),
  '/layout-elk': codeBlock('---\nconfig:\n  layout: elk\n---\n' + basic),
  '/layout-legacy-elk': codeBlock(legacyElk),
  '/layout-legacy-override': codeBlock('---\nconfig:\n  layout: grid\n---\n' + legacyElk),
  '/layout-legacy-mixed': codeBlock(legacyElk) + codeBlock(basic),
  '/layout-grid': codeBlock('---\nconfig:\n  flowchart:\n    layout: grid\n---\n' + basic),
  '/layout-layered': codeBlock('%%{init: {"layout":"layered"}}%%\n' + basic),
  '/layout-state': codeBlock('stateDiagram-v2\n[*] --> Ready\nReady --> Done'),
  '/layout-class': codeBlock('classDiagram\nAnimal <|-- Dog'),
  '/layout-er': codeBlock('erDiagram\nCUSTOMER ||--o{ ORDER : places'),
  '/layout-requirement': codeBlock('requirementDiagram\nrequirement test_req {\n id: 1\n text: Check\n risk: low\n verifymethod: test\n}'),
  '/layout-mindmap': codeBlock('mindmap\n  Root\n    Child'),
  '/flowchart-sizing': flowchartSizingSources.flatMap((source) => [
    source,
    '---\nconfig:\n  flowchart:\n    minNodeWidth: 0\n    wrappingWidth: 200\n---\n' + source,
    '---\nconfig:\n  flowchart:\n    minNodeWidth: 120\n    wrappingWidth: 120\n---\n' + source,
  ]).map((source) => '<div style="width:360px">' + codeBlock(source) + '</div>').join(''),
  '/draft-navigation': '<section data-conversation-session="session-one"><div data-chat-flow-key="message-1">'
    + ('<div data-slot="conversation.chat.markdown.fence">' + codeBlock(basic) + '</div>').repeat(2) + '</div></section>',
  '/dark-zenuml': codeBlock('zenuml\nAlice->Bob: Message'),
  '/edge-budget': codeBlock('flowchart LR\n' + Array.from({ length: 2002 }, (_, i) => 'N' + i).join('-->')),
  '/issue-1': codeBlock(issue1),
  '/issue-6': '<style>html,body{height:100%;margin:0}article{height:100%;overflow:auto}</style>' + codeBlock(basic),
  '/issue-8': codeBlock(issue8),
  '/issue-9': codeBlock(issue9),
  '/issue-12': codeBlock(issue12),
  '/code-retry-export': codeBlock(journey.replace('A long project title', 'A very long title '.repeat(10).trimEnd())),
  '/stream': codeBlock(unfinished),
  '/canvas': codeBlock(mixed) + codeBlock(basic),
  '/complex-labels': codeBlock(complexLabels),
  '/additional-labels': extendedLabelSources.map(codeBlock).join(''),
  '/literal-labels': literalLabelSources.map(codeBlock).join(''),
  '/pure-svg-quotes': quoteSources.map(codeBlock).join(''),
  '/invalid-svg-geometry': [invalidSankey, 'gantt\ntitle Schedule', 'flowchart LR\nA["NaN and Infinity"]', 'sankey-beta\nSource,Target,4']
    .map(codeBlock).join(''),
  '/gantt-ends': [invalidGantt, validGantt, invalidGantt.replace('qwerty', '2026-02-31'), invalidGantt.replace(' qwerty', '')]
    .map(codeBlock).join(''),
  '/empty-pie-and-journey': ['pie', 'journey', 'journey\nsection Plan', 'pie title Sample', 'journey\ntitle Sample',
    'pie\n"First": 1\n"Zero": 0', journey].map(codeBlock).join(''),
  '/data-diagnostics': [
    'xychart-beta',
    'xychart-beta\n x-axis [A,B]\n y-axis 0 --> 10',
    'sequenceDiagram\nAlice->>\nBob->>Alice: hello',
    'classDiagram\nclass Box {\n +run()',
    'quadrantChart\n Sample: [2, 3]',
    'packet-beta\n7-0: "Invalid"',
    '%% Packet fixture\npacket-beta\n0-7: "A"\n4-9: "B"',
    'mindmap\n  root1\n  root2',
    'packet-beta\n0-7: "A"\n0-7: "B"',
  ].map(codeBlock).join(''),
  '/anchored-zoom': '<div style="width:667px">' + codeBlock('flowchart LR\nA[One] --> B[Two] --> C[Three] --> D[Four]') + '</div>',
  '/render-diagnostics': [
    '---\ntitle: Example\nconfig:\n  theme: neutral\n---\nflowchart LR\nA --> B\nC[Broken (f(x)] --> D',
    '%%{init: {"theme":"neutral"}}%%\nflowchart LR\n%% Comment\nA --> B\nC[Broken (f(x)] --> D',
    'flowchart LR\nA[failed to fetch (bad(x)] --> B',
  ].map(codeBlock).join(''),
  '/treemap-contents': ['treemap-beta', 'treemap-beta\n"Category"\n    "Item": 0', 'treemap-beta\n"Category"\n    "Item": 15'].map(codeBlock).join(''),
  '/untagged-diagrams': '<pre><code>treemap-beta\n"Category"\n    "Item": 15</code></pre>'
    + '<pre><code>%%{init: {"theme":"neutral"}}%% flowchart LR\nDirectiveFixture --> Done</code></pre>'
    + '<pre><code>usecase-beta\nactor Customer\nsystemBoundary Store\n  Checkout("Place order")\nend\nCustomer --&gt; Checkout</code></pre>'
    + '<pre><code>agentflow TB\nrequest["Read request"] --&gt; review["Review request"]</code></pre>'
    + '<pre><code>info</code></pre>'
    + '<pre><code class="language-text">treemap-beta\n"Category"\n    "Item": 15</code></pre>',
  '/diagram-header-aliases': [
    ['flowchart-elk', ' LR\nStart --&gt; Finish'],
    ['xychart', '\nbar [10, 20]'],
    ['sankey', '\nInbound,Outbound,5'],
    ['treemap', '\n"Item": 15'],
    ['C4Context', '\nPerson(reader, "Reader")'],
    ['c4Context', '\nPerson(reader, "Reader")'],
    ['classDiagram-v2', '\nAnimal &lt;|-- Dog'],
    ['Ishikawa', '\n  Effect\n    Cause'],
    ['cynefin-beta', ': clear "Task"'],
  ].map(([header, body]) => `<section id="${header}"><pre><code>${header}${body}</code></pre></section>`).join('')
    + '<section id="text-alias"><pre><code class="language-text">sankey\nInbound,Outbound,5</code></pre></section>'
    + '<section id="ordinary-header-code"><pre><code>sankey = buildFlows(data)</code></pre>'
    + '<pre><code>treemap(items)</code></pre><pre><code>xychart.width = 700</code></pre>'
    + '<pre><code>graph.add_edge("A", "B")</code></pre></section>'
    + '<section id="changing-untagged"><pre><code>sankey</code></pre></section>'
    + '<section id="tagged-lowercase">' + codeBlock('c4Context\nPerson(reader, "Reader")') + '</section>',
  '/queue': codeBlock('flowchart LR\nA[STALL]-->B') + codeBlock(basic),
  '/offscreen': Array.from({ length: 15 }, (_, index) => codeBlock(`flowchart LR\nA[Node ${index}]-->B`) + '<div style="height:450px"></div>').join(''),
  '/geometry': `<div style="width:480px">${[wide, journey, '---\ntitle: Only a title\n---\nflowchart LR', 'xychart-beta\n x-axis [a,b,c]\n y-axis 0 --> 10\n bar [1,3,5]'].map(codeBlock).join('')}${codeBlock('flowchart LR\nInvisible --> B')}<div hidden>${codeBlock('flowchart LR\nWasHidden --> B')}</div></div>`,
  '/palette': codeBlock('sequenceDiagram\n Alice->>Bob: Message') + codeBlock(basic),
  '/scoped-theme-light': scopedThemeSamples.light.map(([source]) => codeBlock(source)).join(''),
  '/scoped-theme-dark': scopedThemeSamples.dark.map(([source]) => codeBlock(source)).join(''),
  '/palette-node-text-override': codeBlock('---\nconfig:\n  theme: base\n  themeVariables:\n    primaryTextColor: "#0055aa"\n---\n' + basic) + codeBlock(basic),
  '/math': codeBlock('flowchart LR\nA["$$x^2+1$$"]-->B'),
  '/expanded-compat': codeBlock('flowchart LR\nA{Check(input)?} --> B') + '<div style="height:1600px"></div>'
    + codeBlock('zenuml\nAlice->Bob: Hello'),
};
const client = await readFile('lib/client.js');
const referenceRuntime = `export * from '${runtimeUrl(999)}';export {default} from '${runtimeUrl(999)}';`;
const server = createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  const route = routes.get(pathname) || (pathname.startsWith(`${RUNTIME_PREFIX}/`) && routes.get(RUNTIME_PREFIX));
  if (route) return void route.handler(request, response);
  if (pathname === '/client.js' || pathname === '/engine.js') {
    response.writeHead(200, { 'content-type': 'text/javascript' });
    response.end(pathname === '/client.js' ? client : referenceRuntime);
    return;
  }
  if (Object.hasOwn(fixtures, pathname)) {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
      <style>article{max-width:790px;margin:auto}</style><article>${fixtures[pathname]}</article>
      <script>window.__ModuleLoader__={load({factory}){factory(()=>{}).apply({effect(fn){fn()}})}};</script>
      <script src="/client.js"></script>`);
    return;
  }
  response.writeHead(404);
  response.end();
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const origin = `http://127.0.0.1:${server.address().port}`;
const moduleRoutes = /\/dsh-mermaid\/runtime\/[^/]+\/\d{1,2}\/mermaid-runtime\.js$/;
const readyCard = '.dsh-mmd[data-state="ok"]';
const report = {};
let browser;

async function run(name, test) {
  if (smokeCases && !smokeCases.has(name)) return;
  const page = await browser.newPage({ viewport: { width: 1000, height: 760 }, acceptDownloads: true });
  try { report[name] = await test(page); }
  catch (error) { throw new Error(`Browser check failed for ${name}`, { cause: error }); }
  finally { await page.close(); }
}

function readDiagramLabel(locator) {
  return locator.evaluate((label) => {
    const rows = label.querySelectorAll(':scope > .text-outer-tspan');
    if (rows.length) return Array.from(rows, (row) => row.textContent.trim()).join(' ');
    const copy = label.cloneNode(true);
    copy.querySelectorAll('br').forEach((lineBreak) => lineBreak.replaceWith(' '));
    return copy.textContent.trim();
  });
}

async function pauseRuntimeRequests(page) {
  let release;
  const paused = new Promise((resolve) => { release = resolve; });
  await page.route(moduleRoutes, async (route) => {
    await paused;
    await route.continue();
  });
  return release;
}

async function download(page, card, label) {
  await card.getByRole('button', { name: /^导出/ }).click();
  const pending = page.waitForEvent('download');
  await card.getByRole('button', { name: label, exact: true }).click();
  const file = await pending;
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

function pngCorner(page, file) {
  return page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const color = [...context.getImageData(0, 0, 1, 1).data];
    image.close();
    return color;
  }, file.bytes.toString('base64'));
}

function contrastRatio(first, second) {
  const luminance = (value) => {
    const [r, g, b] = value.match(/\d+(?:\.\d+)?/g).slice(0, 3).map((channel) => Number(channel) / 255)
      .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const levels = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (levels[1] + 0.05) / (levels[0] + 0.05);
}

try {
  browser = await chromium.launch({ headless: true, executablePath });
  await run('issue1InvalidSource', async (page) => {
    await page.goto(`${origin}/issue-1`);
    const card = page.locator('.dsh-mmd[data-state="error"]');
    await card.waitFor();
    assert.equal(await page.locator('svg').count(), 0);
    await card.getByRole('button', { name: '代码', exact: true }).click();
    assert.equal(await card.locator('.dsh-mmd-code').textContent(), issue1);
    return true;
  });

  await run('issues4And7Titlebar', async (page) => {
    await page.goto(`${origin}/retry`);
    const card = page.locator(readyCard);
    await card.waitFor();
    await page.evaluate(() => {
      document.documentElement.dataset.windowsTitlebar = '';
      document.documentElement.style.setProperty('--dsh-windows-titlebar-height', '40px');
    });
    await card.getByRole('button', { name: '全屏', exact: true }).click();
    const viewer = page.locator('.dsh-mmd-viewer');
    const controls = await viewer.locator('.dsh-mmd-viewer-bar button').all();
    assert.equal(controls.length, 5);
    for (const control of controls) {
      assert.ok((await control.boundingBox()).y >= 40);
      await control.click();
    }
    await viewer.waitFor({ state: 'hidden' });
    return { minimumTitlebarClearance: 40, controlsClicked: controls.length };
  });

  await run('issue13ResponsiveToolbar', async (page) => {
    const releaseRuntime = await pauseRuntimeRequests(page);
    const card = page.locator('.dsh-mmd');
    const pane = card.locator('.dsh-mmd-pane');
    const bar = card.locator('.dsh-mmd-bar');
    const previewControls = card.locator('.dsh-mmd-preview-controls');
    const buttons = bar.locator('button:visible');
    try {
      await page.goto(`${origin}/retry`, { waitUntil: 'domcontentloaded' });
      await bar.waitFor();
      assert.equal(await previewControls.isVisible(), false);
      assert.equal(await bar.locator('.dsh-mmd-source-action:visible').isEnabled(), true);
      assert.equal(await bar.locator('.dsh-mmd-export').isEnabled(), true);
    } finally {
      releaseRuntime();
    }
    await pane.locator('svg').waitFor();
    await page.waitForFunction(() => document.querySelector('link[href^="/dsh-mermaid/card.css"]')?.sheet);
    const heights = {};
    for (const [locale, label, narrowWidth] of [['zh-CN', '全屏', 320], ['en-US', 'Fullscreen', 360]]) {
      await page.evaluate((value) => { document.documentElement.lang = value; }, locale);
      await previewControls.getByRole('button', { name: label, exact: true }).waitFor();
      for (const [width, rows] of [[790, 1], [narrowWidth, 2]]) {
        await page.locator('article').evaluate((element, value) => { element.style.width = `${value}px`; }, width);
        const layout = await bar.evaluate((element) => {
          const bounds = element.getBoundingClientRect();
          const groups = [...element.children].map((group) => group.getBoundingClientRect());
          const controls = [...element.querySelectorAll('button')].filter((button) => button.getClientRects().length)
            .map((button) => button.getBoundingClientRect());
          return {
            rows: new Set(groups.map((group) => Math.round(group.top + group.height / 2))).size,
            withinBar: controls.every((button) => button.left >= bounds.left && button.right <= bounds.right),
            ordered: controls.every((button, index) => index === 0 || controls[index - 1].right <= button.left
              || controls[index - 1].bottom <= button.top),
          };
        });
        assert.deepEqual(layout, { rows, withinBar: true, ordered: true }, `${locale} at ${width}px`);
        assert.equal(await buttons.count(), 9);
        await buttons.first().focus();
        for (const button of (await buttons.all()).slice(1)) {
          await page.keyboard.press('Tab');
          assert.ok(await button.evaluate((node) => node === document.activeElement));
        }
        heights[`${locale}-${width}`] = (await card.boundingBox()).height;
      }
      assert.equal(heights[`${locale}-${narrowWidth}`] - heights[`${locale}-790`], 36);
    }

    const code = bar.locator('[data-view="code"]');
    await code.click();
    assert.equal(await pane.locator('svg').count(), 1);
    assert.equal(await previewControls.isVisible(), false);
    assert.equal(await bar.locator('.dsh-mmd-export').isEnabled(), true);
    await bar.locator('[data-view="edit"]').click();
    assert.ok(await card.locator('.dsh-mmd-preview .dsh-mmd-panel-head .dsh-mmd-preview-controls').isVisible());
    assert.ok(await card.locator('.dsh-mmd-editor .dsh-mmd-panel-head').isVisible());
    await bar.locator('[data-view="diagram"]').click();
    assert.ok(await bar.locator('.dsh-mmd-preview-controls').isVisible());

    const exportButton = bar.locator('.dsh-mmd-export');
    await exportButton.click();
    const menu = bar.locator('.dsh-mmd-export-list');
    await menu.waitFor();
    const anchor = await exportButton.boundingBox();
    const popover = await menu.boundingBox();
    assert.ok(popover.y >= anchor.y + anchor.height || popover.y + popover.height <= anchor.y);
    assert.ok(Math.abs(popover.x + popover.width - anchor.x - anchor.width) <= 1);
    await page.keyboard.press('Escape');
    assert.ok(await exportButton.evaluate((node) => node === document.activeElement));
    return heights;
  });

  await run('issue13ExportMenuFallback', async (page) => {
    await page.addInitScript(() => {
      const supports = CSS.supports.bind(CSS);
      CSS.supports = (...args) => args[0] === 'position-area: block-end span-inline-start' ? false : supports(...args);
    });
    const releaseRuntime = await pauseRuntimeRequests(page);
    const article = page.locator('article');
    const trigger = page.locator('.dsh-mmd-export');
    const menu = page.locator('.dsh-mmd-export-list:popover-open');
    const waitForFrames = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const checkAlignment = async (stage) => {
      await waitForFrames();
      const anchor = await trigger.boundingBox();
      const popover = await menu.boundingBox();
      const right = anchor.x + anchor.width;
      const offset = popover.x + popover.width - right;
      const gap = Math.max(popover.y - anchor.y - anchor.height, anchor.y - popover.y - popover.height);
      assert.ok(Math.abs(offset) <= 1, `${stage}: open export menu was horizontally offset by ${offset}px`);
      assert.ok(Math.abs(gap - 4) <= 1, `${stage}: export menu gap was ${gap}px`);
      return { right, top: anchor.y, menuWidth: popover.width, offset };
    };
    let before;
    try {
      await page.goto(`${origin}/retry`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.querySelector('link[href^="/dsh-mermaid/card.css"]')?.sheet);
      // Neutralize native anchoring so only the JavaScript fallback positions the menu.
      await page.addStyleTag({ content: `
        article { width: 790px; margin-inline-start: auto; margin-inline-end: 0; }
        .dsh-mmd-export-list {
          position-area: none; position-visibility: always; justify-self: auto; margin-block: 0;
        }
      ` });
      await trigger.click();
      await page.waitForFunction(() => document.querySelector('.dsh-mmd-export-list:popover-open')?.style.left);
      before = await checkAlignment('during loading');
    } finally {
      releaseRuntime();
    }
    await page.locator(readyCard).waitFor();
    const after = await checkAlignment('after rendering');
    assert.ok(after.right < before.right - 1, 'preview controls should move the export trigger');

    await article.evaluate((node) => { node.style.width = '360px'; });
    const narrow = await checkAlignment('after narrowing the card');
    assert.ok(narrow.right > after.right + 1, 'the preview controls should wrap onto the next row');
    await article.evaluate((node) => { node.style.removeProperty('width'); });
    await checkAlignment('after widening the card');

    await page.evaluate(() => { document.documentElement.lang = 'en-US'; });
    await page.getByRole('button', { name: 'Export', exact: true }).waitFor();
    const english = await checkAlignment('after switching language');
    assert.ok(Math.abs(english.menuWidth - after.menuWidth) > 1, 'the translation should change the menu width');

    await article.evaluate((node) => { node.style.marginTop = '72px'; });
    const shifted = await checkAlignment('after shifting the card vertically');
    assert.ok(shifted.top > english.top + 1);

    await trigger.evaluate((node) => {
      const getRect = node.getBoundingClientRect.bind(node);
      node.exportGeometryReads = 0;
      node.getBoundingClientRect = () => {
        node.exportGeometryReads += 1;
        return getRect();
      };
    });
    const geometryReads = () => trigger.evaluate((node) => node.exportGeometryReads);
    await waitForFrames();
    assert.ok(await geometryReads() > 0, 'the open menu should track the trigger');
    await page.keyboard.press('Escape');
    await menu.waitFor({ state: 'detached' });
    assert.ok(await trigger.evaluate((node) => node === document.activeElement));
    const readsAfterClose = await geometryReads();
    await waitForFrames();
    assert.equal(await geometryReads(), readsAfterClose, 'tracking should stop when the menu closes');
    return { rendering: after.offset, narrowing: narrow.offset, language: english.offset, verticalShift: shifted.offset };
  });

  await run('issue6TooltipOverflow', async (page) => {
    await page.goto(`${origin}/issue-6`);
    await page.locator(readyCard).waitFor();
    const tooltip = page.locator('body > .mermaidTooltip');
    await tooltip.waitFor({ state: 'attached' });
    const measure = () => tooltip.evaluate((node) => ({
      position: getComputedStyle(node).position,
      overflow: document.documentElement.scrollHeight - document.documentElement.clientHeight,
    }));
    assert.deepEqual(await measure(), { position: 'fixed', overflow: 0 });
    await page.locator('article').evaluate((article) => article.replaceChildren('Next conversation'));
    await page.locator('.dsh-mmd').waitFor({ state: 'detached' });
    assert.deepEqual(await measure(), { position: 'fixed', overflow: 0 });
    return { rootOverflow: 0, tooltipRetained: true };
  });

  await run('issues8And10ExportAndDraft', async (page) => {
    await page.goto(`${origin}/issue-8`);
    const card = page.locator('.dsh-mmd');
    const svg = card.locator('.dsh-mmd-pane svg');
    await page.locator(readyCard).waitFor();
    const baseline = await svg.textContent();
    const file = await download(page, card, '下载 SVG');
    assert.equal(await page.evaluate((xml) => {
      const doc = new DOMParser().parseFromString(xml, 'image/svg+xml');
      return !doc.querySelector('parsererror') &&
        doc.getElementsByTagNameNS('http://www.w3.org/1999/xhtml', 'br').length === 1;
    }, file.bytes.toString('utf8')), true);
    await card.getByRole('button', { name: '编辑', exact: true }).click();
    const editor = card.locator('textarea');
    const draft = `${issue8}\nC -->`;
    await editor.fill(draft);
    await page.locator('.dsh-mmd[data-state="error"]').waitFor();
    assert.equal(await svg.textContent(), baseline);
    assert.equal(await card.getByRole('button', { name: '全屏', exact: true }).isEnabled(), false);
    await card.getByRole('button', { name: /^导出/ }).click();
    for (const name of ['下载 SVG', '下载 PNG', '下载 PNG（主题背景）']) {
      assert.equal(await card.getByRole('button', { name, exact: true }).isEnabled(), false);
    }
    await page.keyboard.press('Escape');
    const exported = await download(page, card, '下载 .mmd');
    assert.equal(exported.bytes.toString('utf8'), draft);
    assert.equal(await page.locator('article > pre code').textContent(), issue8);
    await card.getByRole('button', { name: '恢复原文', exact: true }).click();
    await page.locator(readyCard).waitFor();
    assert.equal(await editor.inputValue(), issue8);
    return { validXhtmlSvg: true, stalePreviewRetained: true, rawDraftExport: true, reset: true };
  });

  await run('issue9Original', async (page) => {
    await page.goto(`${origin}/issue-9`);
    const card = page.locator(readyCard);
    const svg = card.locator('.dsh-mmd-pane svg');
    await svg.waitFor();
    assert.equal(await svg.locator('g.node').count(), 9);
    const labels = await svg.textContent();
    assert.match(labels, /UsbPresence\(true\/false\)/);
    assert.match(labels, /SetFlag\(false\)/);
    const exported = await download(page, card, '下载 .mmd');
    assert.equal(exported.bytes.toString('utf8'), issue9);
    return { nodes: 9, sourceExportUnchanged: true };
  });

  await run('issue12Original', async (page) => {
    await page.goto(`${origin}/issue-12`);
    const card = page.locator('.dsh-mmd');
    await page.waitForFunction(() => ['ok', 'error'].includes(document.querySelector('.dsh-mmd')?.dataset.state));
    assert.equal(await card.getAttribute('data-state'), 'ok', await card.locator('.dsh-mmd-error').textContent());
    const svg = card.locator('.dsh-mmd-pane svg');
    assert.equal(await svg.locator('g.node').count(), 6);
    assert.match(await svg.textContent(), /"关联在\+拒连\/超时"/);
    assert.ok(await svg.locator('br').count() > 0, 'label line breaks must remain visible');
    await card.getByRole('button', { name: '编辑', exact: true }).click();
    const original = await card.locator('textarea').inputValue();
    assert.equal(original, issue12);
    const exported = await download(page, card, '下载 .mmd');
    assert.equal(exported.bytes.toString('utf8'), issue12);
    return { nodes: 6, quotesAndBreaksPreserved: true, sourceExportUnchanged: true };
  });

  for (const [scenario, fail, message] of [
    ['runtimeModuleRetry', (route) => route.fulfill({ contentType: 'text/javascript', body: 'throw new Error("module evaluation failed");' }), /模块无法启动/],
    ['runtimeDownloadRetry', (route) => route.abort('failed'), /无法下载 Mermaid 渲染器文件/],
  ]) {
    await run(scenario, async (page) => {
      const urls = [];
      await page.route(moduleRoutes, (route) => {
        urls.push(route.request().url());
        return urls.length === 1 ? fail(route) : route.continue();
      });
      await page.goto(`${origin}/retry`);
      const card = page.locator('.dsh-mmd[data-state="error"]');
      await card.waitFor();
      assert.match(await card.textContent(), message);
      await page.getByRole('button', { name: '重试渲染' }).click();
      await page.locator(readyCard).waitFor();
      assert.equal(urls.length, 2);
      assert.match(urls[1], /\/1\/mermaid-runtime\.js$/);
      return true;
    });
  }

  await run('codeRetryExport', async (page) => {
    let attempts = 0;
    await page.route(moduleRoutes, (route) => ++attempts === 1 ? route.abort() : route.continue());
    await page.goto(`${origin}/code-retry-export`);
    const card = page.locator('.dsh-mmd');
    await card.locator('.dsh-mmd-error').waitFor();
    await card.getByRole('button', { name: '代码', exact: true }).click();
    await card.getByRole('button', { name: '重试渲染' }).click();
    await page.locator(readyCard).waitFor();
    assert.equal(await card.getAttribute('data-view'), 'code');
    const exported = await download(page, card, '下载 SVG');
    const viewBox = await page.evaluate((xml) => new DOMParser().parseFromString(xml, 'image/svg+xml')
      .documentElement.getAttribute('viewBox'), exported.bytes.toString('utf8'));
    const [, , width] = viewBox.split(/\s+/).map(Number);
    assert.ok(width > 2000, `the export clipped the title to ${width} units`);
    const png = await download(page, card, '下载 PNG');
    assert.ok(png.bytes.readUInt32BE(16) > 2000);
    await card.getByRole('button', { name: '图形', exact: true }).click();
    assert.equal(await card.locator('svg').getAttribute('viewBox'), viewBox);
    return { width, pngWidth: png.bytes.readUInt32BE(16) };
  });

  await run('mathWithPatchedKaTeX', async (page) => {
    await page.goto(`${origin}/math`);
    const card = page.locator(readyCard);
    const exponent = card.locator('svg .katex msup');
    await exponent.waitFor({ state: 'attached' });
    assert.equal(await exponent.textContent(), 'x2');
    assert.match(await card.locator('svg .katex').textContent(), /x2\+1/);
    return true;
  });

  await run('diamondAndZenUml', async (page) => {
    const chunkRequests = [];
    page.on('request', (request) => {
      if (request.url().includes('/mermaid-chunks/')) chunkRequests.push(request.url());
    });
    await page.goto(`${origin}/expanded-compat`);
    const [diamond, zen] = [0, 1].map((index) => page.locator('.dsh-mmd').nth(index));
    await diamond.locator('svg .node polygon').waitFor();
    assert.match(await diamond.locator('svg').textContent(), /Check\(input\)\?/);
    const original = await download(page, diamond, '下载 .mmd');
    assert.equal(original.bytes.toString('utf8'), 'flowchart LR\nA{Check(input)?} --> B');
    assert.ok(!chunkRequests.some((url) => url.includes('/zenuml-definition-')));
    const firstDiagramChunks = chunkRequests.length;
    await zen.scrollIntoViewIfNeeded();
    const zenSvg = zen.locator('.dsh-mmd-pane > svg');
    await zenSvg.waitFor();
    assert.match(await zenSvg.textContent(), /Hello/);
    assert.ok(chunkRequests.some((url) => url.includes('/zenuml-definition-')));
    const png = await download(page, zen, '下载 PNG');
    assert.ok(png.bytes.readUInt32BE(16) > 0);
    return { firstDiagramChunks, zenUmlLoadedOnDemand: true };
  });

  await run('runtimeChunkRetry', async (page) => {
    const urls = [];
    await page.route(/\/mermaid-chunks\/flowDiagram-[^/]+\.js$/, (route) => {
      urls.push(route.request().url());
      return urls.length === 1 ? route.abort() : route.continue();
    });
    await page.goto(`${origin}/retry`);
    const card = page.locator('.dsh-mmd[data-state="error"]');
    await card.waitFor();
    assert.match(await card.textContent(), /无法下载 Mermaid 渲染器文件/);
    await card.getByRole('button', { name: '重试渲染' }).click();
    await page.locator(readyCard).waitFor();
    assert.equal(urls.length, 2);
    assert.match(urls[0], /\/0\/mermaid-chunks\//);
    assert.match(urls[1], /\/1\/mermaid-chunks\//);
    return true;
  });

  await run('touchCanvas', async (page) => {
    await page.goto(`${origin}/geometry`);
    const card = page.locator(readyCard).first();
    await card.waitFor();
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
    const touch = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    const center = async (locator) => {
      const bounds = await locator.boundingBox();
      return { x: Math.round(bounds.x + bounds.width / 2), y: Math.round(bounds.y + bounds.height / 2) };
    };
    async function pinch(locator) {
      const { x, y } = await center(locator);
      const pair = (offset) => [{ x: x - offset, y, id: 0 }, { x: x + offset, y, id: 1 }];
      await touch('touchStart', ...pair(20));
      await touch('touchMove', ...pair(60));
      await touch('touchEnd');
    }
    const pane = card.locator('.dsh-mmd-pane');
    const inlineScale = () => pane.evaluate((node) => Number(node.style.getPropertyValue('--dsh-mmd-inline-scale')));
    const height = (await card.boundingBox()).height;
    await pinch(pane);
    assert.equal(await inlineScale(), 3);
    assert.equal((await card.boundingBox()).height, height);
    const point = await center(pane);
    for (let tap = 0; tap < 2; tap += 1) {
      await touch('touchStart', { ...point, id: 0 });
      await touch('touchEnd');
    }
    assert.equal(await inlineScale(), 1);
    await card.getByRole('button', { name: '编辑', exact: true }).click();
    await pane.scrollIntoViewIfNeeded();
    const editorHeight = (await card.boundingBox()).height;
    await pinch(pane);
    assert.equal(await inlineScale(), 3);
    assert.equal((await card.boundingBox()).height, editorHeight);
    await card.getByRole('button', { name: '全屏', exact: true }).click();
    const viewport = page.locator('.dsh-mmd-viewer-viewport');
    const fullscreenScale = () => viewport.evaluate((node) => {
      const transform = getComputedStyle(node.querySelector('.dsh-mmd-viewer-stage')).transform;
      return new DOMMatrix(transform).a;
    });
    const before = await fullscreenScale();
    await pinch(viewport);
    assert.ok(await fullscreenScale() > before);
    return { fixedCardHeight: height, doubleTapReset: true, editorPinch: true, fullscreenPinch: true };
  });

  await run('runtimeRequestTimeout', async (page) => {
    await page.addInitScript(() => {
      const schedule = window.setTimeout;
      window.setTimeout = (callback, delay, ...args) => schedule(callback, delay === 12_000 ? 300 : delay, ...args);
    });
    let pending;
    const requests = [];
    await page.route(moduleRoutes, (route) => {
      requests.push(route.request().url());
      if (requests.length === 1) {
        pending = route;
        return;
      }
      return route.continue();
    });
    await page.goto(`${origin}/retry`);
    const error = page.locator('.dsh-mmd[data-state="error"] .dsh-mmd-error');
    await error.waitFor();
    assert.match(await error.textContent(), /加载超时/);
    await page.getByRole('button', { name: '重试渲染' }).click();
    await page.locator(readyCard).waitFor();
    assert.match(requests[1], /\/1\/mermaid-runtime\.js$/);
    await pending.abort();
    assert.equal(await page.locator(readyCard).count(), 1);
    return true;
  });

  await run('legacyStreamAndErrorDetails', async (page) => {
    await page.goto(`${origin}/stream`);
    const card = page.locator('.dsh-mmd');
    await page.getByText(/源码可能尚未写完/).first().waitFor({ state: 'attached' });
    assert.equal(await card.getAttribute('data-view'), 'diagram');
    assert.equal(await card.getAttribute('data-state'), 'pending');
    await page.locator('pre > code').evaluate((code) => { code.textContent += 'B'; });
    await page.locator(readyCard).waitFor();
    assert.equal(await card.getAttribute('data-view'), 'diagram');
    await card.getByRole('button', { name: '编辑', exact: true }).click();
    await card.locator('textarea').fill(`\n${unfinished}`);
    await page.locator('.dsh-mmd[data-state="error"]').waitFor();
    assert.match(await card.locator('.dsh-mmd-notice').textContent(), /第 3 行/);
    const details = card.locator('.dsh-mmd-error-details');
    assert.equal(await details.getAttribute('open'), null);
    await details.locator('summary').click();
    assert.equal(await details.locator('pre').isVisible(), true);
    assert.match(await details.locator('pre').textContent(), /Parse error/);
    return true;
  });

  await run('legacyIncompleteSettlesAndRecovers', async (page) => {
    await page.goto(origin + '/stream');
    const card = page.locator('.dsh-mmd');
    await page.locator('.dsh-mmd[data-state="error"]').waitFor({ timeout: 7000 });
    assert.match(await card.locator('.dsh-mmd-error').textContent(), /第 2 行/);
    await page.locator('pre > code').evaluate((code) => { code.textContent += 'B'; });
    await card.locator('svg').waitFor();
    assert.equal(await card.getAttribute('data-state'), 'ok');
    return true;
  });

  await run('nearViewportScheduling', async (page) => {
    await page.goto(`${origin}/offscreen`);
    const cards = page.locator('.dsh-mmd');
    await page.locator(readyCard).first().waitFor();
    await page.waitForFunction(() => document.querySelectorAll('.dsh-mmd[data-state="pending"]').length >= 10);
    const initial = await page.locator(readyCard).count();
    const distant = cards.nth(9);
    assert.equal(await distant.getAttribute('data-state'), 'pending');
    await distant.scrollIntoViewIfNeeded();
    await distant.locator('svg').waitFor();
    assert.ok((await page.locator(readyCard).count()) < 15);
    return { initiallyRendered: initial, total: 15 };
  });

  await run('stalledQueueRecovery', async (page) => {
    await page.addInitScript(() => {
      const schedule = window.setTimeout;
      window.setTimeout = (callback, delay, ...args) => schedule(callback, delay === 15_000 ? 250 : delay, ...args);
    });
    const requests = [];
    await page.route(moduleRoutes, (route) => {
      requests.push(route.request().url());
      if (requests.length > 1) return route.continue();
      return route.fulfill({ contentType: 'text/javascript', body: `
        export { default, isMermaidSourceError } from '/engine.js';
        export function renderMermaid(id, source, signal) {
          signal.addEventListener('abort', () => { window.stalledRenderAborted = true; });
          return new Promise(() => {});
        }` });
    });
    await page.goto(`${origin}/queue`);
    const cards = page.locator('.dsh-mmd');
    await cards.nth(1).locator('svg').waitFor();
    assert.equal(await cards.nth(0).getAttribute('data-state'), 'error');
    assert.match(await cards.nth(0).locator('.dsh-mmd-error').textContent(), /渲染超时/);
    assert.equal(await page.evaluate(() => window.stalledRenderAborted), true);
    assert.equal(requests.length, 2);
    assert.match(requests[1], /\/1\/mermaid-runtime\.js$/);
    await cards.nth(0).getByRole('button', { name: '重试渲染' }).click();
    await cards.nth(0).locator('svg').waitFor();
    return true;
  });

  await run('disposingStalledCardReleasesQueue', async (page) => {
    const requests = [];
    await page.route(moduleRoutes, (route) => {
      requests.push(route.request().url());
      if (requests.length > 1) return route.continue();
      return route.fulfill({ contentType: 'text/javascript', body: `
        export { default } from '/engine.js';
        export async function renderMermaid(id, source, signal) {
          window.stalledCardStarted = true;
          signal.addEventListener('abort', () => { window.stalledCardDisposed = true; });
          return new Promise(() => {});
        }` });
    });
    await page.goto(origin + '/queue');
    await page.waitForFunction(() => window.stalledCardStarted);
    await page.locator('pre > code.language-mermaid').first().evaluate((code) => code.parentElement.remove());
    await page.locator(readyCard).locator('svg').waitFor({ timeout: 4000 });
    assert.equal(await page.evaluate(() => window.stalledCardDisposed), true);
    assert.equal(requests.length, 2);
    assert.match(requests[1], /\/1\/mermaid-runtime\.js$/);
    return true;
  });

  for (const scenario of ['stableEditReplacesStalledDraw', 'legacyReplacementReleasesStalledDraw']) {
    await run(scenario, async (page) => {
      await page.route(moduleRoutes, (route) => /\/0\/mermaid-runtime\.js$/.test(route.request().url())
        ? route.fulfill({ contentType: 'text/javascript', body: `
          export { default } from '/engine.js';
          export function renderMermaid(id, source, signal) {
            window.stalledEditStarted = true;
            signal.addEventListener('abort', () => { window.stalledEditAborted = true; });
            return new Promise(() => {});
          }` })
        : route.continue());
      await page.goto(origin + '/retry');
      await page.waitForFunction(() => window.stalledEditStarted);
      const card = page.locator('.dsh-mmd');
      const replacement = 'flowchart LR\nA[Replacement]-->B';
      if (scenario === 'stableEditReplacesStalledDraw') {
        await card.getByRole('button', { name: '编辑', exact: true }).click();
        await card.locator('textarea').fill(replacement);
      } else {
        await page.locator('pre > code.language-mermaid').evaluate((code, value) => { code.textContent = value; }, replacement);
      }
      await card.locator('svg').filter({ hasText: 'Replacement' }).waitFor({ timeout: 4000 });
      assert.equal(await page.evaluate(() => window.stalledEditAborted), true);
      return true;
    });
  }

  await run('renderingUsesOriginalPositionsAndTypes', async (page) => {
    await page.goto(origin + '/render-diagnostics');
    const cards = page.locator('.dsh-mmd[data-state="error"]');
    await cards.nth(2).waitFor();
    assert.match(await cards.nth(0).locator('.dsh-mmd-error').textContent(), /第 8 行/);
    assert.match(await cards.nth(1).locator('.dsh-mmd-error').textContent(), /第 5 行/);
    assert.match(await cards.nth(2).locator('.dsh-mmd-error').textContent(), /第 2 行/);
    assert.equal(await cards.nth(2).getByRole('button', { name: '重试渲染' }).count(), 0);
    return true;
  });

  await run('recoversComplexLabelsWithoutChangingSource', async (page) => {
    await page.goto(origin + '/complex-labels');
    const card = page.locator(readyCard);
    const svg = card.locator('svg');
    await svg.waitFor();
    const labels = await svg.textContent();
    for (const label of ['Wait (5s); then retry', 'f(g(x))', 'Target "ready" (x(y))?', 'Check(input)?', 'Review (confirm(x))']) {
      assert.ok(labels.includes(label), label);
    }
    const shapes = await svg.locator('.node').evaluateAll((nodes) => nodes.map((node) => [...node.children].find((child) => child.matches('rect, polygon, path'))?.localName));
    assert.deepEqual(shapes, ['rect', 'polygon', 'polygon', 'rect']);
    assert.equal(await svg.locator('.flowchart-link').count(), 3);
    assert.equal((await download(page, card, '下载 .mmd')).bytes.toString('utf8'), complexLabels);
    return true;
  });

  await run('recoversAdditionalFlowchartShapesAndEdges', async (page) => {
    await page.goto(origin + '/additional-labels');
    const cards = page.locator('.dsh-mmd');
    const diagrams = [];
    for (const index of [0, 1]) {
      const card = cards.nth(index);
      await card.scrollIntoViewIfNeeded();
      const svg = card.locator('.dsh-mmd-pane svg');
      await svg.waitFor();
      diagrams.push(await svg.evaluate((root) => ({
        nodes: [...root.querySelectorAll('.node')].map((node) => [
          node.querySelector('.nodeLabel')?.textContent,
          [...node.children].filter((child) => child.matches('rect, polygon, path, circle'))
            .map((child) => [child.localName, child.getAttribute('class')]),
        ]),
        labels: [...root.querySelectorAll('span.edgeLabel, .cluster-label')].map((label) => label.textContent),
        endpoints: [...root.querySelectorAll('.flowchart-link')].map((path) =>
          ['marker-start', 'marker-end'].map((attribute) =>
            path.getAttribute(attribute)?.match(/-([A-Za-z]+(?:Start|End))\)$/)?.[1] ?? null)),
      })));
    }
    assert.deepEqual(diagrams[0], diagrams[1]);
    assert.ok(diagrams[0].labels.includes('Review (Phase [1])'));
    assert.ok(diagrams[0].labels.includes('Tracked (z)'));
    assert.ok(diagrams[0].nodes.some(([label]) => label === 'He said "hello'));
    assert.ok(diagrams[0].endpoints.some((pair) => pair[1] === 'crossEnd'));
    assert.ok(diagrams[0].endpoints.some((pair) => pair[0] === 'circleStart' && pair[1] === 'circleEnd'));
    assert.equal((await download(page, cards.nth(0), '下载 .mmd')).bytes.toString('utf8'), extendedLabelSources[0]);
    return true;
  });

  await run('recoversLiteralRectangleLabels', async (page) => {
    await page.goto(origin + '/literal-labels');
    const cards = page.locator('.dsh-mmd');
    const labels = [...literalLabels, 'Cost (x < 2) | Compare'];
    for (const [index, source] of literalLabelSources.entries()) {
      const card = cards.nth(index);
      await card.scrollIntoViewIfNeeded();
      const svg = card.locator('.dsh-mmd-pane svg');
      await svg.waitFor();
      const nodes = svg.locator('.node');
      assert.equal(await nodes.count(), 2);
      assert.equal(await nodes.first().locator(':scope > rect').count(), 1);
      assert.equal(await svg.locator('.flowchart-link').count(), 1);
      const displayed = await readDiagramLabel(nodes.first().locator('.nodeLabel, text'));
      assert.equal(displayed, labels[index].replace('\n', ' '));
      assert.equal(await page.locator('article > pre code').nth(index).textContent(), source);
    }
    for (const index of [2, 5, 9]) {
      assert.equal((await download(page, cards.nth(index), '下载 .mmd')).bytes.toString('utf8'), literalLabelSources[index]);
    }
    return true;
  });

  await run('preservesQuotesInPureSvgLabels', async (page) => {
    await page.goto(origin + '/pure-svg-quotes');
    const cards = page.locator('.dsh-mmd');
    for (const [index, source] of quoteSources.entries()) {
      const card = cards.nth(index);
      await card.scrollIntoViewIfNeeded();
      const svg = card.locator('.dsh-mmd-pane svg');
      await svg.waitFor();
      assert.equal(await svg.locator('foreignObject').count(), 0);
      const label = await readDiagramLabel(svg.locator('.node').first().locator('text'));
      assert.equal(label, 'He said "hello"');
      assert.equal(await readDiagramLabel(svg.locator('.node').nth(1).locator('text')), 'Make &quot; literal');
      const exported = await download(page, card, '下载 SVG');
      assert.equal(await page.evaluate((xml) => {
        const document = new DOMParser().parseFromString(xml, 'image/svg+xml');
        return document.querySelector('.node text')?.textContent;
      }, exported.bytes.toString('utf8')), label);
      assert.equal((await download(page, card, '下载 .mmd')).bytes.toString('utf8'), source);
    }
    return true;
  });

  await run('rejectsInvalidSvgGeometry', async (page) => {
    await page.goto(origin + '/invalid-svg-geometry');
    const cards = page.locator('.dsh-mmd');
    for (const index of [0, 1]) {
      const card = cards.nth(index);
      await card.scrollIntoViewIfNeeded();
      await card.locator('[role="status"]').filter({ hasText: /无效坐标/ }).waitFor({ state: 'attached' });
      assert.equal(await card.getAttribute('data-state'), 'error');
      assert.equal(await card.locator('.dsh-mmd-pane svg').count(), 0);
      assert.equal(await card.locator('.dsh-mmd-export-list button').first().isEnabled(), false);
    }
    const textCard = cards.nth(2);
    await textCard.scrollIntoViewIfNeeded();
    assert.match(await textCard.locator('.dsh-mmd-pane svg').textContent(), /NaN and Infinity/);
    const valid = cards.nth(3);
    await valid.scrollIntoViewIfNeeded();
    const svg = valid.locator('.dsh-mmd-pane svg');
    const baseline = await svg.textContent();
    await valid.getByRole('button', { name: '编辑', exact: true }).click();
    await valid.locator('textarea').fill(invalidSankey);
    await valid.locator('[role="status"]').filter({ hasText: /无效坐标/ }).waitFor({ state: 'attached' });
    assert.equal(await svg.textContent(), baseline);
    assert.equal(await valid.locator('.dsh-mmd-export-list button').first().isEnabled(), false);
    return true;
  });

  await run('reportsMissingSeriesAndParserLocations', async (page) => {
    await page.goto(origin + '/data-diagnostics');
    const cards = page.locator('.dsh-mmd');
    const locations = [/bar 或 line 数据系列/, /bar 或 line 数据系列/, /第 2 行/, /第 3 行/,
      /第 2 行/, /第 2 行/, /第 4 行/, /第 3 行/];
    for (const [index, expected] of locations.entries()) {
      const card = cards.nth(index);
      await card.scrollIntoViewIfNeeded();
      await card.locator('.dsh-mmd-error').filter({ hasText: expected }).waitFor({ state: 'attached' });
      assert.equal(await card.getAttribute('data-state'), 'error');
      assert.equal(await card.locator('.dsh-mmd-retry').isVisible(), false);
    }
    const duplicate = cards.nth(locations.length);
    await duplicate.scrollIntoViewIfNeeded();
    const error = duplicate.locator('.dsh-mmd-error').filter({ hasText: /图表渲染失败/ });
    await error.waitFor({ state: 'attached' });
    assert.doesNotMatch(await error.textContent(), /第 \d+ 行/);
    return true;
  });

  await run('reportsInvalidGanttTaskEnds', async (page) => {
    await page.goto(origin + '/gantt-ends');
    const cards = page.locator('.dsh-mmd');
    for (const index of [0, 2, 3]) {
      const card = cards.nth(index);
      await card.scrollIntoViewIfNeeded();
      await card.locator('.dsh-mmd-error').filter({ hasText: /第 7 行.*结束日期或工期/ }).waitFor({ state: 'attached' });
      assert.equal(await card.getAttribute('data-state'), 'error');
      assert.equal(await card.locator('.dsh-mmd-pane svg').count(), 0);
      assert.equal(await card.locator('.dsh-mmd-retry').isVisible(), false);
      const buttons = card.locator('.dsh-mmd-export-list button');
      for (const index of [0, 1, 2]) assert.equal(await buttons.nth(index).isEnabled(), false);
    }
    assert.equal((await download(page, cards.first(), '下载 .mmd')).bytes.toString('utf8'), invalidGantt);

    const valid = cards.nth(1);
    await valid.scrollIntoViewIfNeeded();
    const svg = valid.locator('.dsh-mmd-pane svg');
    await svg.waitFor();
    assert.match(await svg.textContent(), /Deadline/);
    assert.ok((await download(page, valid, '下载 SVG')).bytes.length > 0);
    return true;
  });

  await run('emptyPieAndJourney', async (page) => {
    await page.goto(origin + '/empty-pie-and-journey');
    const cards = page.locator('.dsh-mmd');
    for (const index of [0, 1, 2]) {
      const card = cards.nth(index);
      await card.scrollIntoViewIfNeeded();
      await card.locator('.dsh-mmd-pane').filter({ hasText: '图表为空。' }).waitFor();
      assert.equal(await card.getAttribute('data-state'), 'empty');
      assert.equal(await card.locator('svg').count(), 0);
      const buttons = card.locator('.dsh-mmd-export-list button');
      for (const index of [0, 1, 2]) assert.equal(await buttons.nth(index).isEnabled(), false);
      assert.equal(await buttons.nth(3).isEnabled(), true);
    }
    for (const [index, content] of ['Sample', 'Sample', 'First', 'First step'].entries()) {
      const card = cards.nth(index + 3);
      await card.scrollIntoViewIfNeeded();
      assert.ok((await card.locator('.dsh-mmd-pane svg').textContent()).includes(content));
      assert.equal(await card.getAttribute('data-state'), 'ok');
      assert.equal(await card.locator('.dsh-mmd-export-list button').first().isEnabled(), true);
    }
    return true;
  });

  await run('emptyTreemapAndZeroValue', async (page) => {
    await page.goto(origin + '/treemap-contents');
    const cards = page.locator('.dsh-mmd');
    await cards.nth(1).locator('svg').waitFor();
    assert.equal(await cards.nth(0).getAttribute('data-state'), 'empty');
    assert.equal(await cards.nth(0).locator('svg').count(), 0);
    assert.match(await cards.nth(1).locator('svg').textContent(), /Category/);
    await cards.nth(2).scrollIntoViewIfNeeded();
    await cards.nth(2).locator('svg').waitFor();
    assert.match(await cards.nth(2).locator('svg').textContent(), /Item/);
    return true;
  });

  await run('untaggedDiagramLeavesOrdinaryCodeAlone', async (page) => {
    await page.goto(origin + '/untagged-diagrams');
    const cards = page.locator('.dsh-mmd');
    assert.match(await cards.nth(0).locator('svg').textContent(), /Item/);
    assert.match(await cards.nth(1).locator('svg').textContent(), /DirectiveFixture/);
    await cards.nth(2).scrollIntoViewIfNeeded();
    assert.match(await cards.nth(2).locator('svg').textContent(), /Place order/);
    await cards.nth(3).scrollIntoViewIfNeeded();
    assert.match(await cards.nth(3).locator('svg').textContent(), /Review request/);
    assert.equal(await cards.count(), 4);
    assert.equal(await page.locator('pre > code', { hasText: /^info$/ }).isVisible(), true);
    assert.equal(await page.locator('pre > code.language-text').isVisible(), true);
    return true;
  });

  await run('diagramHeaderAliasesAndC4Case', async (page) => {
    await page.goto(origin + '/diagram-header-aliases');
    for (const header of ['flowchart-elk', 'xychart', 'sankey', 'treemap', 'C4Context', 'classDiagram-v2', 'Ishikawa', 'cynefin-beta']) {
      const card = page.locator(`#${header} .dsh-mmd`);
      await card.scrollIntoViewIfNeeded();
      await card.locator('svg').waitFor();
      assert.equal(await card.getAttribute('data-state'), 'ok', header);
    }
    const tagged = page.locator('#tagged-lowercase .dsh-mmd[data-state="error"]');
    await page.locator('#tagged-lowercase').scrollIntoViewIfNeeded();
    await tagged.waitFor();
    for (const [id, count] of [['c4Context', 1], ['text-alias', 1], ['ordinary-header-code', 4]]) {
      assert.equal(await page.locator(`#${id} pre > code:visible`).count(), count, id);
      assert.equal(await page.locator(`#${id} .dsh-mmd`).count(), 0, id);
    }
    const changing = page.locator('#changing-untagged');
    const source = changing.locator('pre > code');
    const card = changing.locator('.dsh-mmd');
    await card.waitFor();
    await source.evaluate((code) => { code.textContent += ' = buildFlows(data)'; });
    await card.waitFor({ state: 'detached' });
    assert.equal(await source.isVisible(), true);
    await source.evaluate((code) => { code.textContent = 'sankey\nInbound,Outbound,5'; });
    await changing.locator(readyCard).locator('svg').waitFor();
    await source.evaluate((code) => { code.textContent += '\n%%' + 'x'.repeat(50_000); });
    await changing.locator('.dsh-mmd[data-state="error"]').waitFor();
    assert.equal(await card.locator('svg').count(), 1);
    return true;
  });

  await run('diagramLayoutOverrides', async (page) => {
    const layouts = [
      ['/retry', 'dagre'], ['/layout-elk', 'elk'], ['/layout-grid', 'grid'],
      ['/layout-legacy-elk', 'elk'], ['/layout-legacy-override', 'grid'],
      ['/layout-layered', 'render'], ['/layout-state', 'dagre'], ['/layout-class', 'dagre'],
      ['/layout-er', 'dagre'], ['/layout-requirement', 'dagre'], ['/layout-mindmap', 'cose-bilkent'],
    ];
    for (const [path, chunk] of layouts) {
      await page.goto(origin + path);
      await page.locator(readyCard).locator('svg').waitFor();
      const loadedLayouts = await page.evaluate(() => performance.getEntriesByType('resource')
        .flatMap(({ name }) => new URL(name).pathname.match(/\/mermaid-chunks\/(dagre|elk|grid|render|cose-bilkent)-/)?.[1] ?? []));
      assert.deepEqual(loadedLayouts, [chunk], path);
    }
    await page.goto(origin + '/layout-legacy-mixed');
    await page.locator(readyCard).nth(1).locator('svg').waitFor();
    assert.equal(await page.locator(readyCard).count(), 2);
    const loadedMixedLayouts = await page.evaluate(() => performance.getEntriesByType('resource')
      .flatMap(({ name }) => new URL(name).pathname.match(/\/mermaid-chunks\/(dagre|elk)-/)?.[1] ?? []));
    assert.deepEqual(loadedMixedLayouts.sort(), ['dagre', 'elk']);
    return true;
  });

  await run('flowchartSizingCompatibility', async (page) => {
    await page.goto(origin + '/flowchart-sizing');
    const cards = page.locator('.dsh-mmd');
    await cards.last().waitFor();
    assert.equal(await cards.count(), 6);
    const sizes = [];
    for (const card of await cards.all()) {
      await card.scrollIntoViewIfNeeded();
      sizes.push(await card.locator('.dsh-mmd-pane > svg').evaluate((svg) => ({
        height: svg.viewBox.baseVal.height,
        nodeWidths: [...svg.querySelectorAll('g.node > rect')].map((node) => node.getBBox().width),
        overflow: svg.parentElement.scrollWidth - svg.parentElement.clientWidth,
      })));
    }
    const [short, shortLegacy, shortOverride, long, longLegacy, longOverride] = sizes;
    assert.deepEqual(short, shortLegacy);
    assert.equal(short.overflow, 0);
    assert.ok(shortOverride.overflow > 0);
    assert.deepEqual(long, longLegacy);
    assert.ok(longOverride.height > long.height);
    return true;
  });

  await run('offCenterZoomKeepsSvgCoordinate', async (page) => {
    await page.goto(origin + '/anchored-zoom');
    const card = page.locator(readyCard);
    const pane = card.locator('.dsh-mmd-pane');
    const svg = pane.locator('svg');
    await svg.waitFor();
    for (const view of ['图形', '编辑']) {
      await card.getByRole('button', { name: view, exact: true }).click();
      const viewport = await pane.boundingBox();
      const before = await svg.boundingBox();
      const anchor = before.x + before.width * 0.28;
      assert.ok(anchor > viewport.x && anchor < viewport.x + viewport.width);
      await page.mouse.dblclick(anchor, before.y + before.height / 2);
      assert.equal(await pane.evaluate((element) => element.style.getPropertyValue('--dsh-mmd-inline-scale')), '2');
      const after = await svg.boundingBox();
      assert.ok(Math.abs(after.x + after.width * 0.28 - anchor) <= 1, view);
      assert.equal((await pane.boundingBox()).height, viewport.height);
      await card.getByRole('button', { name: '适应卡片', exact: true }).click();
    }
    return true;
  });

  await run('transientSettingsReadRecoversInPlace', async (page) => {
    let requests = 0;
    await page.route('**/dsh-mermaid/config.json', (route) => ++requests === 1
      ? route.fulfill({ status: 503 })
      : route.fulfill({ json: normalizeRenderConfig({ theme: 'dark' }) }));
    await page.goto(origin + '/retry');
    const card = page.locator('.dsh-mmd');
    await card.locator('.dsh-mmd-config-warning').waitFor();
    await card.locator('svg').waitFor();
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.dsh-mmd-pane')).backgroundColor === 'rgb(0, 0, 0)');
    assert.equal(await card.locator('.dsh-mmd-config-warning').isVisible(), false);
    assert.equal(requests, 2);
    return true;
  });

  await run('draftSurvivesRemountAndSettingsApply', async (page) => {
    let theme = 'default';
    await page.route('**/dsh-mermaid/config.json', (route) => route.fulfill({ json: normalizeRenderConfig({ theme }) }));
    await page.goto(origin + '/draft-navigation');
    const cards = page.locator('.dsh-mmd');
    const card = cards.first();
    await card.locator('svg').waitFor();
    await card.getByRole('button', { name: '编辑', exact: true }).click();
    const draft = 'flowchart LR\nA[Draft survives]-->B';
    await card.locator('textarea').fill(draft);
    await card.locator('svg').filter({ hasText: 'Draft survives' }).waitFor();
    theme = 'dark';
    await page.evaluate(() => window.dispatchEvent(new Event('dsh-mermaid:settings-saved')));
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.dsh-mmd-pane')).backgroundColor === 'rgb(0, 0, 0)');
    assert.equal(await card.locator('textarea').inputValue(), draft);
    assert.equal(await card.getAttribute('data-view'), 'edit');
    await page.locator('[data-chat-flow-key]').evaluate((flow) => {
      const replacement = flow.cloneNode(true);
      replacement.querySelectorAll('.dsh-mmd').forEach((card) => card.remove());
      flow.replaceWith(replacement);
    });
    await card.locator('svg').filter({ hasText: 'Draft survives' }).waitFor();
    assert.equal(await cards.nth(1).locator('textarea').inputValue(), basic);

    // Desktop keeps the same address on navigation. The other session uses
    // the same host message key, fence ordinal, and original diagram.
    await page.locator('[data-conversation-session]').evaluate((conversation) => {
      const replacement = conversation.cloneNode(true);
      replacement.dataset.conversationSession = 'session-two';
      replacement.querySelectorAll('.dsh-mmd').forEach((card) => card.remove());
      conversation.replaceWith(replacement);
    });
    await card.locator('svg').waitFor();
    assert.equal(await card.locator('textarea').inputValue(), basic, 'the other session inherited this session’s draft');
    await card.getByRole('button', { name: '编辑', exact: true }).click();
    const secondDraft = 'flowchart LR\nA[Second session]-->B';
    await card.locator('textarea').fill(secondDraft);
    await card.locator('svg').filter({ hasText: 'Second session' }).waitFor();

    // The host can also reuse the conversation container and the same fence.
    const originalBlock = await page.locator('article pre > code.language-mermaid').first().elementHandle();
    await page.locator('[data-conversation-session]').evaluate((conversation) => {
      conversation.dataset.conversationSession = 'session-one';
    });
    await card.locator('svg').filter({ hasText: 'Draft survives' }).waitFor({ timeout: 4000 });
    assert.equal(await originalBlock.evaluate((element) => element.isConnected), true);
    assert.equal(await originalBlock.textContent(), basic);
    await card.getByRole('button', { name: '恢复原文', exact: true }).click();
    assert.equal(await card.locator('textarea').inputValue(), basic);
    await page.locator('[data-conversation-session]').evaluate((conversation) => {
      conversation.dataset.conversationSession = 'session-two';
    });
    await card.locator('svg').filter({ hasText: 'Second session' }).waitFor({ timeout: 4000 });
    assert.equal(await card.locator('textarea').inputValue(), secondDraft);
    return true;
  });

  await run('draftRetentionAcrossSourceChanges', async (page) => {
    await page.goto(origin + '/draft-navigation');
    const card = page.locator('.dsh-mmd').first();
    const editor = card.locator('textarea');
    const openEditor = () => card.getByRole('button', { name: '编辑', exact: true }).click();
    const previous = 'flowchart LR\nA[Retained draft]-->B';
    const original = 'flowchart LR\nA[Updated message]-->B';
    await card.locator('svg').waitFor();
    await openEditor();
    await editor.fill(previous);
    await card.locator('svg').filter({ hasText: 'Retained draft' }).waitFor();
    await editor.fill(previous + ' '.repeat(120_000));
    await card.getByText('当前编辑内容太长', { exact: false }).waitFor();

    await page.locator('article pre > code.language-mermaid').first().evaluate((code, source) => {
      const replacement = code.cloneNode(false);
      replacement.textContent = source;
      code.replaceWith(replacement);
    }, original);
    await card.locator('svg').filter({ hasText: 'Updated message' }).waitFor();
    await openEditor();
    assert.equal(await editor.inputValue(), original);
    await card.getByText('消息原文已变化。你可以恢复', { exact: false }).waitFor();
    await card.getByRole('button', { name: '恢复之前的草稿' }).click();
    assert.equal(await editor.inputValue(), previous);
    await card.locator('svg').filter({ hasText: 'Retained draft' }).waitFor();
    await card.getByRole('button', { name: '恢复原文', exact: true }).click();
    assert.equal(await editor.inputValue(), original);
    assert.equal(await card.getByRole('button', { name: '恢复之前的草稿' }).count(), 0);
    return true;
  });

  await run('fullscreenRetainsZoomAndBoundsAtResize', async (page) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(origin + '/geometry');
    const card = page.locator(readyCard).first();
    await card.locator('svg').waitFor();
    await card.locator('.dsh-mmd-fullscreen').click();
    const viewer = page.locator('.dsh-mmd-viewer');
    const stage = viewer.locator('.dsh-mmd-viewer-stage');
    const zoom = viewer.getByRole('button', { name: '放大', exact: true });
    for (let i = 0; i < 4; i++) await zoom.click();
    const scale = await stage.evaluate((node) => new DOMMatrix(getComputedStyle(node).transform).a);
    await page.setViewportSize({ width: 370, height: 570 });
    assert.equal(await stage.evaluate((node) => new DOMMatrix(getComputedStyle(node).transform).a), scale);
    for (let i = 0; i < 50; i++) await zoom.press('ArrowRight');
    const viewport = await viewer.locator('.dsh-mmd-viewer-viewport').boundingBox();
    const svg = await stage.locator('svg').boundingBox();
    assert.ok(svg.x + svg.width >= viewport.x + viewport.width - 1);
    assert.ok(viewport.y + viewport.height <= 570);
    await page.keyboard.press('Escape');
    assert.equal(await card.locator('.dsh-mmd-fullscreen').evaluate((node) => node === document.activeElement), true);
    return true;
  });

  await run('keyboardExportAndOptionalDiagnosticSource', async (page) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { async writeText(text) { window.copied = text; } } });
    });
    await page.goto(origin + '/retry');
    const card = page.locator(readyCard);
    await card.locator('svg').waitFor();
    const exportButton = card.getByRole('button', { name: /^导出/ });
    await exportButton.press('Enter');
    const menu = card.locator('.dsh-mmd-export-list');
    await menu.waitFor();
    await page.keyboard.press('End');
    assert.equal(await menu.getByRole('button', { name: '下载 .mmd' }).evaluate((node) => node === document.activeElement), true);
    await page.keyboard.press('Escape');
    await menu.waitFor({ state: 'hidden' });
    assert.equal(await exportButton.evaluate((node) => node === document.activeElement), true);
    const source = 'flowchart LR\nA[Unfinished';
    await card.getByRole('button', { name: '编辑', exact: true }).click();
    await card.locator('textarea').fill(source);
    const failed = page.locator('.dsh-mmd[data-state="error"]');
    await failed.getByRole('button', { name: '复制诊断' }).click();
    assert.equal(await page.evaluate(() => JSON.parse(window.copied).source), undefined);
    await failed.getByRole('checkbox', { name: '包含源码' }).check();
    await failed.getByRole('button', { name: '复制诊断' }).click();
    assert.equal(await page.evaluate(() => JSON.parse(window.copied).source), source);
    assert.equal(await failed.getByRole('checkbox', { name: '包含源码' }).isChecked(), false);
    return true;
  });

  await run('zenUmlDarkPaletteAndExport', async (page) => {
    await page.addInitScript(() => {
      new MutationObserver((_changes, observer) => {
        if (document.body) {
          document.body.setAttribute('data-ds-dark-theme', '');
          observer.disconnect();
        }
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto(origin + '/dark-zenuml');
    const card = page.locator(readyCard);
    const label = card.locator('.participant-label').first();
    await label.waitFor();
    assert.equal(await label.evaluate((node) => getComputedStyle(node).fill), 'rgb(232, 237, 245)');
    const exported = await download(page, card, '下载 SVG');
    assert.match(exported.bytes.toString('utf8'), /fill:#e8edf5/);
    assert.ok((await download(page, card, '下载 PNG（主题背景）')).bytes.readUInt32BE(16) > 0);
    return true;
  });

  await run('edgeBudgetStopsDenseFlowchart', async (page) => {
    await page.goto(origin + '/edge-budget');
    const card = page.locator('.dsh-mmd[data-state="error"]');
    await card.waitFor({ timeout: 6000 });
    assert.equal(await card.locator('svg').count(), 0);
    assert.match(await card.locator('.dsh-mmd-error-details').textContent(), /edge.*limit/i);
    return true;
  });

  await run('embeddedImageExportsWithoutNetwork', async (page) => {
    await page.goto(origin + '/retry');
    const painted = await page.evaluate(async () => {
      const { rasterizeSvg, serializeSvg } = await import('/engine.js');
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 4;
      const context = canvas.getContext('2d');
      context.fillStyle = '#44aa22';
      context.fillRect(0, 0, 4, 4);
      const resource = canvas.toDataURL();
      const svg = new DOMParser().parseFromString(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><image width="4" height="4" href="' + resource + '"/></svg>',
        'image/svg+xml'
      ).documentElement;
      const owned = document.importNode(svg, true);
      const xml = serializeSvg(owned);
      const image = await createImageBitmap(await rasterizeSvg(owned));
      canvas.width = canvas.height = image.width;
      context.drawImage(image, 0, 0);
      image.close();
      return { embedded: xml.includes(resource), pixel: [...context.getImageData(4, 4, 1, 1).data] };
    });
    assert.deepEqual(painted, { embedded: true, pixel: [68, 170, 34, 255] });
    return true;
  });

  await run('compoundRepairCanvasAndExports', async (page) => {
    await page.goto(`${origin}/canvas`);
    const card = page.locator('.dsh-mmd').first();
    const pane = card.locator('.dsh-mmd-pane');
    await pane.locator('svg').waitFor();
    assert.match(await pane.locator('svg').textContent(), /选中"节点"/);
    await page.waitForFunction(() => document.querySelector('link[href^="/dsh-mermaid/card.css"]')?.sheet
      && getComputedStyle(document.querySelector('.dsh-mmd-pane')).overflow === 'auto');
    for (const view of ['图形', '编辑']) {
      await card.getByRole('button', { name: view, exact: true }).click();
      const before = (await card.boundingBox()).height;
      await pane.dblclick();
      assert.equal(await pane.evaluate((element) => element.style.getPropertyValue('--dsh-mmd-inline-scale')), '2');
      assert.equal((await card.boundingBox()).height, before);
      await pane.dblclick();
      assert.equal(await pane.evaluate((element) => element.style.getPropertyValue('--dsh-mmd-inline-scale')), '1');
    }
    const source = await download(page, card, '下载 .mmd');
    assert.equal(source.bytes.toString('utf8'), mixed);
    const svg = await download(page, card, '下载 SVG');
    assert.equal(svg.name, source.name.replace('.mmd', '.svg'));
    const png = await download(page, card, '下载 PNG');
    const light = await download(page, card, '下载 PNG（主题背景）');
    assert.equal((await pngCorner(page, png))[3], 0);
    assert.deepEqual(await pngCorner(page, light), [255, 255, 255, 255]);
    assert.equal(light.name, png.name.replace('.png', '-background.png'));
    const next = await download(page, page.locator('.dsh-mmd').nth(1), '下载 .mmd');
    assert.notEqual(next.name, source.name);
    await page.evaluate(() => document.body.setAttribute('data-ds-dark-theme', ''));
    await page.waitForFunction(() => document.querySelector('.dsh-mmd').dataset.state === 'ok');
    assert.deepEqual(await pngCorner(page, await download(page, card, '下载 PNG（主题背景）')), [0, 0, 0, 255]);
    return true;
  });

  await run('geometryAndVisibility', async (page) => {
    await page.route(moduleRoutes, (route) => route.fulfill({
      contentType: 'text/javascript',
      body: `import {renderMermaid as render} from '/engine.js';
        export { default } from '/engine.js';
        export * from '/engine.js';
        export async function renderMermaid(id, source, signal) {
          if (source.includes('Invisible')) return {svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g opacity="0"><rect width="90" height="90"/></g><rect width="0" height="0"/></svg>'};
          return render(id, source, signal);
        }`,
    }));
    await page.goto(`${origin}/geometry`);
    const cards = page.locator('.dsh-mmd');
    for (let index = 0; index < 5; index++) {
      await cards.nth(index).scrollIntoViewIfNeeded();
      await page.waitForFunction((index) => ['ok', 'empty'].includes(document.querySelectorAll('.dsh-mmd')[index]?.dataset.state), index);
    }
    assert.equal(await cards.nth(4).getAttribute('data-state'), 'empty');
    assert.equal(await cards.nth(5).getAttribute('data-state'), 'pending');
    await cards.nth(5).evaluate((card) => { card.parentElement.hidden = false; });
    await cards.nth(5).scrollIntoViewIfNeeded();
    await cards.nth(5).locator('svg').waitFor();
    assert.match(await cards.nth(2).locator('svg').textContent(), /Only a title/);
    assert.match(await cards.nth(3).locator('svg').textContent(), /a.*b.*c/);
    const canvas = cards.first().locator('.dsh-mmd-pane');
    const label = canvas.locator('.nodeLabel').first();
    const readable = (await label.boundingBox()).height;
    assert.ok(readable >= 10, `Initial label height was ${readable}`);
    const size = (await cards.first().boundingBox()).height;
    await cards.first().getByRole('button', { name: '适应卡片', exact: true }).click();
    assert.ok((await label.boundingBox()).height < readable);
    assert.equal((await cards.first().boundingBox()).height, size);
    const journeyDownload = await download(page, cards.nth(1), '下载 SVG');
    const fits = await page.evaluate((value) => {
      const svg = new DOMParser().parseFromString(value, 'image/svg+xml').documentElement;
      document.body.append(svg);
      const bounds = svg.getBBox();
      const view = svg.viewBox.baseVal;
      svg.remove();
      return bounds.x >= view.x - 0.1 && bounds.y >= view.y - 0.1 &&
        bounds.x + bounds.width <= view.x + view.width + 0.1 && bounds.y + bounds.height <= view.y + view.height + 0.1;
    }, journeyDownload.bytes.toString('utf8'));
    assert.equal(fits, true);
    return { initialWideLabelPx: Math.round(readable * 10) / 10, journeyExportFits: fits };
  });

  for (const [theme, darkHost, expected, common] of [
    ['default', true, '#fff'], ['neutral', true, '#fff'], ['forest', true, '#fff'], ['dark', false, '#000'],
    ['base', true, '#fff'], ['base', true, '#fff', { fontSize: '16px' }],
  ]) {
    await run(`palette-${theme}${common ? '-typography' : ''}`, async (page) => {
      const style = common ? { theme, themeVariables: { common } } : { theme };
      await page.route('**/dsh-mermaid/config.json', (route) => route.fulfill({ json: normalizeRenderConfig(style) }));
      if (darkHost) await page.addInitScript(() => {
        document.addEventListener('DOMContentLoaded', () => document.body.setAttribute('data-ds-dark-theme', ''), { once: true });
      });
      await page.goto(`${origin}/palette`);
      const card = page.locator('.dsh-mmd').first();
      const pane = card.locator('.dsh-mmd-pane');
      await pane.locator('svg').waitFor();
      const flow = page.locator('.dsh-mmd').nth(1);
      await flow.locator('svg').waitFor();
      const colors = await pane.evaluate((element) => {
        const label = element.querySelector('text.messageText');
        const link = element.querySelector('.messageLine0');
        const background = getComputedStyle(element).backgroundColor;
        const node = document.querySelector('.dsh-mmd-pane g.node');
        return [
          [getComputedStyle(label).fill, background],
          [getComputedStyle(link).stroke, background],
          [getComputedStyle(node.querySelector('.nodeLabel')).color, getComputedStyle(node.querySelector('rect')).fill],
        ];
      });
      const contrast = colors.map(([first, second]) => contrastRatio(first, second));
      assert.ok(contrast[0] >= 4.5 && contrast[1] >= 3 && contrast[2] >= 4.5,
        `${theme} message, link and node contrast was ${contrast}`);
      const background = await pane.evaluate((element) => element.style.getPropertyValue('--dsh-mmd-diagram-background'));
      assert.equal(background, expected);
      await card.getByRole('button', { name: '全屏', exact: true }).click();
      const viewport = page.locator('.dsh-mmd-viewer-viewport');
      assert.equal(await viewport.evaluate((element) => element.style.getPropertyValue('--dsh-mmd-diagram-background')), expected);
      await page.keyboard.press('Escape');
      const graphic = await download(page, card, '下载 SVG');
      assert.match(graphic.bytes.toString('utf8'), expected === '#fff' ? /background-color: white|background-color: rgb\(255/ : /background-color: black|background-color: rgb\(0/);
      return { messageContrast: Math.round(contrast[0] * 100) / 100, linkContrast: Math.round(contrast[1] * 100) / 100,
        nodeContrast: Math.round(contrast[2] * 100) / 100, background };
    });
  }

  await run('palette-base-node-fill', async (page) => {
    let variables;
    await page.route('**/dsh-mermaid/config.json', (route) =>
      route.fulfill({ json: normalizeRenderConfig({ theme: 'base', themeVariables: { common: variables } }) }));
    await page.addInitScript(() => {
      const dark = new URLSearchParams(location.search).get('hostTheme') === 'dark';
      document.addEventListener('DOMContentLoaded', () => document.body.toggleAttribute('data-ds-dark-theme', dark), { once: true });
    });
    const cases = [
      { name: 'lightFillOnDarkHost', dark: true, variables: { mainBkg: '#e0e7ff' }, fill: 'rgb(224, 231, 255)', background: '#000' },
      { name: 'darkFillOnLightHost', dark: false, variables: { mainBkg: '#1e293b' }, fill: 'rgb(30, 41, 59)', background: '#fff' },
      { name: 'middleTone', dark: true, variables: { primaryColor: '#777' }, fill: 'rgb(119, 119, 119)', background: '#000' },
      { name: 'explicitTextAndDarkMode', dark: false, variables: { mainBkg: '#e0e7ff', primaryTextColor: '#0055aa', darkMode: true },
        fill: 'rgb(224, 231, 255)', text: 'rgb(0, 85, 170)', background: '#000' },
    ];
    const nodePaint = (pane) => pane.locator('svg').evaluate((element) => {
      const node = element.querySelector('g.node');
      return {
        fill: getComputedStyle(node.querySelector('rect')).fill,
        text: getComputedStyle(node.querySelector('.nodeLabel')).color,
        background: element.parentElement.style.getPropertyValue('--dsh-mmd-diagram-background'),
      };
    });
    const measurements = {};
    for (const sample of cases) {
      variables = sample.variables;
      await page.goto(`${origin}/retry?hostTheme=${sample.dark ? 'dark' : 'light'}`);
      const pane = page.locator(readyCard).locator('.dsh-mmd-pane');
      const paint = await nodePaint(pane);
      assert.equal(paint.fill, sample.fill);
      assert.equal(paint.background, sample.background);
      const contrast = contrastRatio(paint.fill, paint.text);
      if (sample.text) assert.equal(paint.text, sample.text);
      else assert.ok(contrast >= 4.5, `${sample.name} node contrast was ${contrast}`);
      measurements[sample.name] = Math.round(contrast * 100) / 100;
    }
    variables = { mainBkg: '#e0e7ff' };
    await page.goto(`${origin}/palette-node-text-override?hostTheme=dark`);
    const cards = page.locator(readyCard);
    await cards.nth(1).waitFor();
    assert.equal((await nodePaint(cards.first().locator('.dsh-mmd-pane'))).text, 'rgb(0, 85, 170)');
    assert.equal((await nodePaint(cards.nth(1).locator('.dsh-mmd-pane'))).text, 'rgb(51, 51, 51)');
    measurements.perDiagramOverridePreserved = true;
    return measurements;
  });

  await run('scopedThemeBackgrounds', async (page) => {
    await page.addInitScript(() => {
      const dark = new URL(location.href).pathname.endsWith('-dark');
      document.addEventListener('DOMContentLoaded', () => document.body.toggleAttribute('data-ds-dark-theme', dark), { once: true });
    });
    const backgroundOf = (locator) => locator.evaluate((node) => node.style.getPropertyValue('--dsh-mmd-diagram-background'));
    for (const [host, samples] of Object.entries(scopedThemeSamples)) {
      await page.goto(`${origin}/scoped-theme-${host}`);
      const cards = page.locator('.dsh-mmd');
      for (const [index, [, expected]] of samples.entries()) {
        const card = cards.nth(index);
        await card.scrollIntoViewIfNeeded();
        const pane = card.locator('.dsh-mmd-pane');
        await pane.locator('svg').waitFor();
        assert.equal(await backgroundOf(pane), expected, `${host} diagram ${index}`);
      }

      const card = cards.first();
      const background = samples[0][1];
      await card.getByRole('button', { name: '全屏', exact: true }).click();
      assert.equal(await backgroundOf(page.locator('.dsh-mmd-viewer-viewport')), background);
      await page.keyboard.press('Escape');

      const channel = background === '#000' ? 0 : 255;
      const svg = await download(page, card, '下载 SVG');
      const exportedBackground = await page.evaluate((markup) => {
        const root = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement;
        return root.style.backgroundColor;
      }, svg.bytes.toString('utf8'));
      assert.equal(exportedBackground, `rgb(${channel}, ${channel}, ${channel})`);
      const png = await download(page, card, '下载 PNG（主题背景）');
      assert.deepEqual(await pngCorner(page, png), [channel, channel, channel, 255]);
    }
    return true;
  });

  await run('pngLimitsAndFailure', async (page) => {
    await page.goto(`${origin}/retry`);
    const card = page.locator(readyCard);
    await card.waitFor();
    const sizes = await page.evaluate(async () => {
      const { rasterizeSvg } = await import('/engine.js');
      const result = [];
      for (const [w, h] of [[20000, 10000], [30000, 1], [100, 50]]) {
        const svg = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}"/></svg>`, 'image/svg+xml').documentElement;
        const image = await createImageBitmap(await rasterizeSvg(document.importNode(svg, true)));
        result.push([image.width, image.height]);
        image.close();
      }
      return result;
    });
    assert.ok(sizes[0][0] * sizes[0][1] <= 16_000_000 && sizes[0][0] * sizes[0][1] > 15_900_000);
    assert.deepEqual(sizes[1], [8192, 1]);
    assert.deepEqual(sizes[2], [300, 150]);
    await page.evaluate(() => {
      const encode = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback) {
        HTMLCanvasElement.prototype.toBlob = encode;
        callback(null);
      };
    });
    await card.getByRole('button', { name: /^导出/ }).click();
    await card.getByRole('button', { name: '下载 PNG', exact: true }).click();
    await card.locator('.dsh-mmd-export-error').waitFor();
    await download(page, card, '下载 PNG');
    const recovery = await page.evaluate(async () => {
      const { rasterizeSvg } = await import('/engine.js');
      const svg = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2000 1000"><rect width="2000" height="1000"/></svg>', 'image/svg+xml').documentElement;
      const original = HTMLCanvasElement.prototype.toBlob;
      const originalTimer = window.setTimeout;
      const samples = [];
      HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
        samples.push(this.width);
        if (samples.length === 1) callback(null);
        else original.call(this, callback, ...args);
      };
      try {
        await rasterizeSvg(document.importNode(svg, true));
        HTMLCanvasElement.prototype.toBlob = () => {};
        window.setTimeout = (callback, delay, ...args) => originalTimer(callback, delay === 8000 ? 80 : delay, ...args);
        let timedOut = false;
        try { await rasterizeSvg(document.importNode(svg, true)); }
        catch (error) { timedOut = /timed out/.test(error.message); }
        return { samples, timedOut };
      } finally {
        HTMLCanvasElement.prototype.toBlob = original;
        window.setTimeout = originalTimer;
      }
    });
    assert.deepEqual(recovery.samples, [5656, 2828]);
    assert.equal(recovery.timedOut, true);
    return { sizes, recovery };
  });

  if (smokeCases) assert.deepEqual(new Set(Object.keys(report)), smokeCases);
  console.log(JSON.stringify(report));
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
  for (const cleanup of cleanups.reverse()) cleanup?.();
}
