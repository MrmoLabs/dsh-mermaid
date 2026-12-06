import test from 'node:test';
import assert from 'node:assert/strict';
import {
  diagramBodyOffset,
  diagramType,
  hasExplicitLanguage,
  hasMermaidLanguage,
  isMermaidSource,
} from '../src/detection.js';

test('recognizes supported language classes', () => {
  assert.equal(hasMermaidLanguage(['language-mermaid']), true);
  assert.equal(hasMermaidLanguage(['language-MMD']), true);
  assert.equal(hasMermaidLanguage(['language-javascript']), false);
  assert.equal(hasExplicitLanguage(['language-javascript']), true);
  assert.equal(hasExplicitLanguage(['shiki']), false);
});

test('shared body scanner retains exact prefix offsets and rejects incomplete or oversized input', () => {
  for (const newline of ['\n', '\r\n', '\r']) {
    const prefix = ['\uFEFF  ', '  ---', '  title: A[Keep(test)]', '  ---', '%% note', '%%{init: {', '"theme":"base"', '}}%%', '  '].join(newline);
    const source = prefix + 'flowchart LR' + newline + 'A-->B';
    assert.equal(diagramBodyOffset(source), prefix.length);
    assert.equal(source.slice(diagramBodyOffset(source)), 'flowchart LR' + newline + 'A-->B');
  }
  for (const source of ['', '---\nflowchart LR', '%%{init: {\nflowchart LR', '%%{init: {}}%% trailing\nflowchart LR', ' '.repeat(50_001)]) {
    assert.equal(diagramBodyOffset(source), -1);
  }
});

test('recognizes supported diagram sources', () => {
  assert.equal(diagramType('  flowchart TD\nA-->B'), 'flowchart');
  assert.equal(diagramType('graph LR\nA-->B'), 'graph');
  assert.equal(diagramType('%% note\nflowchart LR\nA-->B'), 'flowchart');
  assert.equal(diagramType('---\ntitle: demo\n---\nflowchart LR\nA-->B'), 'flowchart');
  assert.equal(isMermaidSource('%% note\nflowchart LR\nA-->B'), true);
  assert.equal(isMermaidSource('graph LR\nA-->B'), true);
  assert.equal(isMermaidSource('sequenceDiagram\nA->>B: hello'), true);
  assert.equal(isMermaidSource('console.log("flowchart")'), false);
});

test('source classification is independent from the DOM block guard', () => {
  assert.equal(isMermaidSource('flowchart'), true);
  assert.equal(hasMermaidLanguage([]), false);
});

test('leaves ordinary code alone when it starts with a Mermaid keyword', () => {
  for (const header of ['flowchart', 'flowchart-elk', 'graph', 'treemap', 'sankey', 'xychart', 'gantt', 'C4Context', 'Ishikawa']) {
    for (const suffix of [' = build()', '(items)', ' (items)', '.width = 700', '[0]', ': value', ' --help']) {
      const source = header + suffix;
      assert.equal(isMermaidSource(source), false, source);
      assert.equal(isMermaidSource('%%{init: {}}%% ' + source), false, source);
    }
  }
  for (const source of [
    'flowchart LR; A --> B', 'flowchart-elk LR\nA --> B', 'sequenceDiagram; A->>B: Hi', 'pie "A": 1',
    'treemap"Only": 1', 'xychart bar [1,2]', 'packet 0-3: "A"', 'stateDiagram-v2 [ * ] --> Ready',
    'cynefin-beta: clear "Task"', 'classDiagram-v2\n Animal <|-- Dog', 'Ishikawa\n  Effect\n    Cause',
  ]) {
    assert.equal(isMermaidSource(source), true, source);
    assert.equal(isMermaidSource('%%{init: {}}%% ' + source), true, source);
  }
});

test('recognizes additional diagram headers without treating ambiguous info as a diagram', () => {
  for (const type of ['C4Context', 'C4Container', 'C4Component', 'C4Dynamic', 'C4Deployment',
    'flowchart-elk', 'xychart', 'xychart-beta', 'sankey', 'sankey-beta', 'treemap', 'treemap-beta',
    'block-beta', 'packet-beta', 'kanban', 'radar-beta', 'swimlane-beta', 'eventmodeling',
    'treeView-beta', 'ishikawa-beta', 'venn-beta', 'wardley-beta', 'cynefin-beta',
    'usecase-beta', 'agentflow', 'agentflow-beta',
    'railroad-beta', 'railroad-ebnf-beta', 'railroad-abnf-beta', 'railroad-peg-beta']) {
    assert.equal(isMermaidSource('%% note\n' + type + '\n  content'), true, type);
  }
  for (const type of ['c4Context', 'c4Container', 'c4Component', 'c4Dynamic', 'c4Deployment']) {
    assert.equal(isMermaidSource(type + '\nPerson(reader, "Reader")'), false, type);
  }
  assert.equal(isMermaidSource('info'), false);
  assert.equal(isMermaidSource('const info = getInfo()'), false);
  assert.equal(isMermaidSource('treemap-beta-example'), false);
});

test('scans closed indented configuration and multiline directives across line endings', () => {
  for (const newline of ['\n', '\r\n', '\r']) {
    const prefix = ['\uFEFF  ', '  ---', '  config:', '    themeVariables:', '      title: flowchart', '  ---', '%% comment', '  %%{init: {', '    "theme": "dark"', '  }}%%', '%% more', ''].join(newline);
    assert.equal(diagramType(`${prefix}sequenceDiagram${newline}A->>B: hello`), 'sequenceDiagram');
  }
  for (const source of ['---\nconfig:\n theme: flowchart', '%%{init: {\nflowchart LR\nA-->B', 'title: flowchart\nA-->B', '---\nvalue: flowchart\n---\n', '%%{init: {"x": "flowchart"}}%%']) {
    assert.equal(isMermaidSource(source), false, source);
  }
});

test('recognizes a known diagram type on the same line as a closed directive', () => {
  for (const newline of ['\n', '\r\n', '\r']) {
    const prefix = ['%%{init: {', '  "theme": "neutral"', '}}%%  '].join(newline);
    const source = prefix + 'flowchart LR' + newline + 'A-->B';
    assert.equal(diagramBodyOffset(source), prefix.length);
    assert.equal(isMermaidSource(source), true);
  }
  assert.equal(isMermaidSource('%%{init: {}}%% unrelated code\nflowchart LR'), false);
});
