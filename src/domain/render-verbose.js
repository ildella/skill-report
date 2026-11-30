import {NODE_KIND} from './graph-model.js'
import {isProjectDoc} from './render-format.js'
import {
  fileLines, findingsBlockLines, headerLines, section, skillLines, summaryLine,
} from './render-shared.js'

export const renderVerbose = (graph, {
  setPath = '', setStatus = 'ok',
} = {}) => {
  const byId = new Map(graph.nodes.map(node => [node.id, node]))
  const docs = graph.nodes.filter(isProjectDoc)
  const others = graph.nodes.filter(node =>
    node.kind === NODE_KIND.FILE && !isProjectDoc(node))
  return `${[
    ...headerLines(graph, {setPath, setStatus}),
    '',
    ...findingsBlockLines(graph),
    '',
    ...section('project skills', fileLines(docs, graph.reachedBy)),
    '',
    ...section('other files', fileLines(others, graph.reachedBy)),
    '',
    ...section('skills in set', skillLines(graph, byId)),
    '',
    summaryLine(graph.findings),
  ].join('\n')}\n`
}
