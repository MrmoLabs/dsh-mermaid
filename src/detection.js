const LANG_RE = /^language-(?:mermaid|mermaidjs|mmd)$/i;
const DIAGRAM_TYPE_RE = /^\s*([A-Za-z][\w-]*)/;
// Keep inline Mermaid statements, including treemap quotes and state markers.
const NON_DIAGRAM_SUFFIX_RE = /^(?:[^\s;"]|[ \t]+(?:[.(:={}/+*!&|<>?]|--|\[(?![ \t]*\*[ \t]*\])))/;

const MERMAID_TYPES = new Set([
  'flowchart', 'flowchart-elk', 'graph', 'sequenceDiagram', 'classDiagram', 'classDiagram-v2', 'stateDiagram',
  'stateDiagram-v2', 'erDiagram', 'gantt', 'pie', 'journey', 'timeline',
  'mindmap', 'gitGraph', 'quadrantChart', 'requirementDiagram',
  'C4Context', 'C4Container', 'C4Component', 'C4Dynamic', 'C4Deployment',
  'block', 'block-beta', 'packet', 'packet-beta', 'architecture-beta', 'zenuml',
  'sankey', 'sankey-beta', 'xychart', 'xychart-beta', 'treemap', 'treemap-beta',
  'kanban', 'radar-beta', 'swimlane-beta', 'eventmodeling', 'treeView-beta',
  'venn-beta', 'wardley-beta', 'cynefin-beta',
  'usecase-beta', 'agentflow', 'agentflow-beta',
  'railroad-beta', 'railroad-ebnf-beta', 'railroad-abnf-beta', 'railroad-peg-beta',
]);

function isKnownDiagramType(type) {
  return MERMAID_TYPES.has(type) || /^ishikawa(?:-beta)?$/i.test(type ?? '');
}

function diagramBodyOffset(source) {
  // Bounded lexical scan only: never inspect YAML values for diagram keywords.
  const text = String(source || '');
  if (text.length > 50_000) return -1;
  const lines = [...text.matchAll(/[^\r\n]*(?:\r\n|\r|\n|$)/g)];
  let index = 0;
  while (index < lines.length && !lines[index][0].trim()) index++;
  if (lines[index]?.[0].trim() === '---') {
    index++;
    while (index < lines.length && lines[index][0].trim() !== '---') index++;
    if (index === lines.length) return -1;
    index++;
  }
  for (; index < lines.length; index++) {
    const line = lines[index][0].trim();
    if (!line) continue;
    if (line.startsWith('%%{')) {
      while (!lines[index][0].includes('}%%') && ++index < lines.length) { /* Skip the complete directive. */ }
      if (index === lines.length) return -1;
      const closing = lines[index][0];
      const suffix = closing.slice(closing.indexOf('}%%') + 3).trimStart();
      if (suffix) return isKnownDiagramType(DIAGRAM_TYPE_RE.exec(suffix)?.[1])
        ? lines[index].index + closing.length - suffix.length : -1;
      continue;
    }
    if (line.startsWith('%%')) continue;
    return lines[index].index + lines[index][0].search(/\S/);
  }
  return -1;
}

function diagramType(source) {
  const text = String(source || '');
  const offset = diagramBodyOffset(text);
  const match = offset < 0 ? null : DIAGRAM_TYPE_RE.exec(text.slice(offset));
  return match ? match[1] : '';
}

function hasMermaidLanguage(classNames) {
  return Array.from(classNames || []).some((name) => LANG_RE.test(name));
}

function hasExplicitLanguage(classNames) {
  return Array.from(classNames || []).some((name) => /^language-/i.test(name));
}

function isMermaidSource(source) {
  const text = String(source || '');
  const offset = diagramBodyOffset(text);
  if (offset < 0) return false;
  const match = DIAGRAM_TYPE_RE.exec(text.slice(offset));
  if (!isKnownDiagramType(match?.[1])) return false;
  const suffix = text.slice(offset + match[0].length);
  // Cynefin accepts the colon as part of its header token.
  return (match[1] === 'cynefin-beta' && suffix.startsWith(':')) || !NON_DIAGRAM_SUFFIX_RE.test(suffix);
}

export { diagramBodyOffset, diagramType, hasExplicitLanguage, hasMermaidLanguage, isMermaidSource };
